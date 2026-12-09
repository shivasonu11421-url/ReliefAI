import { Router, Request, Response } from 'express';
import { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { newId } from '../services/crypto.js';
import { AuthedRequest, optionalAuth, recordAuditLog, requireAuth, requireRole } from '../middleware/auth.js';
import { wsHub } from '../services/wsHub.js';
import { deductDeliveredInventory, OrderItemAllocation, releaseReservedInventory } from '../utils/inventoryOps.js';
import { latSchema, lngSchema, parseBody, safeJsonParse } from '../utils/validation.js';

/**
 * Registers Inventory, Suppliers/NGOs/Warehouses, and Relief Orders (HITL + Fulfillment) endpoints.
 */
export function createSupplyRouter(db: DatabaseSync): Router {
  const router = Router();

  // Inventory
  router.get('/inventory', (_req: Request, res: Response) => {
    const items = db
      .prepare(
        `SELECT i.*, w.name as warehouse_name, w.region as warehouse_region, w.lat, w.lng, w.operational_status, s.id as supplier_id, s.name as supplier_name
         FROM Inventory i
         JOIN Warehouses w ON i.warehouse_id = w.id
         JOIN Suppliers s ON w.supplier_id = s.id
         ORDER BY (i.quantity_available - i.quantity_reserved) ASC`
      )
      .all();
    res.json({ inventory: items });
  });

  router.post('/inventory', requireAuth, requireRole('admin', 'supplier', 'ngo'), (req: AuthedRequest, res: Response) => {
    const schema = z.object({
      warehouseId: z.string().min(1),
      itemName: z.string().trim().min(2).max(120),
      category: z.enum(['water', 'food', 'medicine', 'first_aid', 'blankets', 'rescue_gear', 'power_comms']),
      unit: z.string().trim().min(1).max(32),
      quantityAvailable: z.number().int().min(0),
      reorderThreshold: z.number().int().min(0).default(100),
    });
    const body = parseBody(schema, req.body, res, 'Invalid inventory payload.');
    if (!body) return;

    const whExists = db.prepare('SELECT id FROM Warehouses WHERE id = ?').get(body.warehouseId);
    if (!whExists) {
      res.status(404).json({ error: 'Target warehouse not found.' });
      return;
    }

    const id = newId('inv');
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO Inventory (id, warehouse_id, item_name, category, unit, quantity_available, quantity_reserved, reorder_threshold, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(id, body.warehouseId, body.itemName, body.category, body.unit, body.quantityAvailable, body.reorderThreshold, nowIso);

    recordAuditLog(db, req.user!.sub, req.user!.role, 'ADD_INVENTORY', 'Inventory', id, body);
    wsHub.broadcast('inventory_updated', { id });
    res.status(201).json({ id, ...body });
  });

  router.patch('/inventory/:id', requireAuth, requireRole('admin', 'supplier', 'ngo'), (req: AuthedRequest, res: Response) => {
    const schema = z.object({
      quantityAvailable: z.number().int().min(0),
    });
    const body = parseBody(schema, req.body, res, 'quantityAvailable must be a non-negative integer.');
    if (!body) return;

    const id = String(req.params.id);
    const nowIso = new Date().toISOString();
    const info = db
      .prepare('UPDATE Inventory SET quantity_available = ?, updated_at = ? WHERE id = ?')
      .run(body.quantityAvailable, nowIso, id);

    if (info.changes === 0) {
      res.status(404).json({ error: 'Inventory item not found.' });
      return;
    }

    recordAuditLog(db, req.user!.sub, req.user!.role, 'UPDATE_INVENTORY', 'Inventory', id, body);
    wsHub.broadcast('inventory_updated', { id, quantityAvailable: body.quantityAvailable });
    res.json({ ok: true, id, quantityAvailable: body.quantityAvailable });
  });

  // Suppliers & NGOs
  router.get('/suppliers', (_req: Request, res: Response) => {
    const suppliers = db
      .prepare(
        `SELECT s.*, o.name as organization_name, o.type as organization_type, o.contact_email, o.region, o.verified
         FROM Suppliers s JOIN Organizations o ON s.organization_id = o.id`
      )
      .all();
    const warehouses = db.prepare('SELECT * FROM Warehouses').all();
    res.json({ suppliers, warehouses });
  });

  router.post('/suppliers/register', requireAuth, requireRole('admin', 'supplier', 'ngo'), (req: AuthedRequest, res: Response) => {
    const schema = z.object({
      organizationName: z.string().trim().min(2).max(120),
      orgType: z.enum(['ngo', 'supplier', 'hospital', 'transport']),
      supplierType: z.enum(['commercial_supplier', 'ngo_hub', 'medical_depot', 'government_reserve']),
      warehouseName: z.string().trim().min(2).max(120),
      region: z.string().trim().min(2).max(120),
      lat: latSchema,
      lng: lngSchema,
    });
    const body = parseBody(schema, req.body, res, 'Invalid organization/warehouse registration data.');
    if (!body) return;

    const nowIso = new Date().toISOString();
    const orgId = newId('org');
    const supId = newId('sup');
    const whId = newId('wh');

    db.prepare(
      `INSERT INTO Organizations (id, name, type, contact_email, region, verified, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    ).run(orgId, body.organizationName, body.orgType, req.user!.email, body.region, nowIso);

    db.prepare(
      `INSERT INTO Suppliers (id, organization_id, name, supplier_type, reliability_score, active, created_at)
       VALUES (?, ?, ?, ?, 0.92, 1, ?)`
    ).run(supId, orgId, body.organizationName, body.supplierType, nowIso);

    db.prepare(
      `INSERT INTO Warehouses (id, supplier_id, name, region, lat, lng, capacity_units, operational_status, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 12000, 'operational', ?)`
    ).run(whId, supId, body.warehouseName, body.region, body.lat, body.lng, nowIso);

    recordAuditLog(db, req.user!.sub, req.user!.role, 'REGISTER_SUPPLIER_WAREHOUSE', 'Warehouse', whId, body);
    res.status(201).json({ orgId, supplierId: supId, warehouseId: whId });
  });

  // Relief Orders & HITL Gate
  router.get('/orders', optionalAuth, (_req: Request, res: Response) => {
    const orders = db
      .prepare(
        `SELECT ro.*,
          er.tracking_code, er.region as destination_region, er.people_count, er.ai_severity, er.verified_severity,
          w.name as warehouse_name, s.name as supplier_name,
          v.call_sign as vehicle_call_sign, v.vehicle_type,
          dr.distance_km, dr.verification_status as route_verification_status, dr.waypoints_json
         FROM ReliefOrders ro
         JOIN EmergencyRequests er ON ro.request_id = er.id
         JOIN Warehouses w ON ro.warehouse_id = w.id
         JOIN Suppliers s ON ro.supplier_id = s.id
         LEFT JOIN Vehicles v ON ro.vehicle_id = v.id
         LEFT JOIN DeliveryRoutes dr ON ro.route_id = dr.id
         ORDER BY ro.created_at DESC`
      )
      .all() as Array<Record<string, unknown>>;

    res.json({
      orders: orders.map((o) => ({
        ...o,
        items: safeJsonParse<OrderItemAllocation[]>(o.items_json as string, []),
        waypoints: safeJsonParse<[number, number][]>(o.waypoints_json as string | undefined, []),
      })),
    });
  });

  router.post('/orders/:id/approve', requireAuth, requireRole('admin', 'responder'), (req: AuthedRequest, res: Response) => {
    const order = db.prepare('SELECT id, request_id, vehicle_id, status FROM ReliefOrders WHERE id = ?').get(String(req.params.id)) as
      | { id: string; request_id: string; vehicle_id: string | null; status: string }
      | undefined;
    if (!order) {
      res.status(404).json({ error: 'Relief order not found.' });
      return;
    }
    if (!['proposed', 'approved', 'supplier_accepted'].includes(order.status)) {
      res.status(409).json({ error: `Cannot approve order in '${order.status}' status.` });
      return;
    }

    const nowIso = new Date().toISOString();
    db.prepare(`UPDATE ReliefOrders SET status = 'dispatched', approved_by = ?, approved_at = ?, updated_at = ? WHERE id = ?`).run(
      req.user!.sub,
      nowIso,
      nowIso,
      order.id
    );

    if (order.vehicle_id) {
      db.prepare(`UPDATE Vehicles SET status = 'en_route', updated_at = ? WHERE id = ?`).run(nowIso, order.vehicle_id);
      wsHub.broadcast('vehicle_updated', { id: order.vehicle_id, status: 'en_route' });
    }

    db.prepare(`UPDATE EmergencyRequests SET status = 'dispatched', updated_at = ? WHERE id = ?`).run(nowIso, order.request_id);
    recordAuditLog(db, req.user!.sub, req.user!.role, 'APPROVE_AND_DISPATCH_ORDER', 'ReliefOrder', order.id, {
      vehicleId: order.vehicle_id,
    });

    wsHub.broadcast('order_updated', { id: order.id, status: 'dispatched' });
    res.json({ ok: true, id: order.id, status: 'dispatched', approvedBy: req.user!.name });
  });

  router.post('/orders/:id/reject', requireAuth, requireRole('admin', 'responder'), (req: AuthedRequest, res: Response) => {
    const order = db.prepare('SELECT id, request_id, items_json, status FROM ReliefOrders WHERE id = ?').get(String(req.params.id)) as
      | { id: string; request_id: string; items_json: string; status: string }
      | undefined;
    if (!order) {
      res.status(404).json({ error: 'Relief order not found.' });
      return;
    }
    if (['rejected', 'supplier_rejected', 'delivered'].includes(order.status)) {
      res.status(409).json({ error: `Cannot reject order already in '${order.status}' status.` });
      return;
    }

    const nowIso = new Date().toISOString();
    releaseReservedInventory(db, order.items_json, nowIso);
    db.prepare(`UPDATE ReliefOrders SET status = 'rejected', updated_at = ? WHERE id = ?`).run(nowIso, order.id);
    db.prepare(`UPDATE EmergencyRequests SET status = 'triaged', updated_at = ? WHERE id = ?`).run(nowIso, order.request_id);

    recordAuditLog(db, req.user!.sub, req.user!.role, 'REJECT_RELIEF_ORDER', 'ReliefOrder', order.id, {
      reason: (req.body as { reason?: string })?.reason || 'Commander rejected proposed order',
    });

    wsHub.broadcast('order_updated', { id: order.id, status: 'rejected' });
    res.json({ ok: true, id: order.id, status: 'rejected' });
  });

  router.post('/orders/:id/supplier-action', requireAuth, requireRole('admin', 'supplier', 'ngo'), (req: AuthedRequest, res: Response) => {
    const schema = z.object({ action: z.enum(['accept', 'reject', 'in_transit', 'delivered']) });
    const body = parseBody(schema, req.body, res, 'Invalid supplier action.');
    if (!body) return;

    const order = db
      .prepare('SELECT id, request_id, vehicle_id, items_json, status FROM ReliefOrders WHERE id = ?')
      .get(String(req.params.id)) as
      | { id: string; request_id: string; vehicle_id: string | null; items_json: string; status: string }
      | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (['delivered', 'rejected', 'supplier_rejected'].includes(order.status)) {
      res.status(409).json({ error: `Order is already finalized with status '${order.status}'.` });
      return;
    }

    const nowIso = new Date().toISOString();
    const statusMap: Record<typeof body.action, string> = {
      accept: 'supplier_accepted',
      reject: 'supplier_rejected',
      in_transit: 'in_transit',
      delivered: 'delivered',
    };
    const newStatus = statusMap[body.action];

    db.prepare('UPDATE ReliefOrders SET status = ?, updated_at = ? WHERE id = ?').run(newStatus, nowIso, order.id);

    if (body.action === 'reject') {
      releaseReservedInventory(db, order.items_json, nowIso);
    } else if (body.action === 'delivered') {
      deductDeliveredInventory(db, order.items_json, nowIso);
      db.prepare(`UPDATE EmergencyRequests SET status = 'fulfilled', updated_at = ? WHERE id = ?`).run(nowIso, order.request_id);
      if (order.vehicle_id) {
        db.prepare(`UPDATE Vehicles SET status = 'available', updated_at = ? WHERE id = ?`).run(nowIso, order.vehicle_id);
      }
    }

    recordAuditLog(db, req.user!.sub, req.user!.role, `SUPPLIER_ORDER_${body.action.toUpperCase()}`, 'ReliefOrder', order.id, {
      newStatus,
    });
    wsHub.broadcast('order_updated', { id: order.id, status: newStatus });
    res.json({ ok: true, id: order.id, status: newStatus });
  });

  return router;
}
