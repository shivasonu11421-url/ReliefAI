import { DatabaseSync } from 'node:sqlite';
import { newId } from '../services/crypto.js';
import { RouteCalculationResult } from '../services/externalAdapters.js';
import { safeJsonParse } from './validation.js';

export interface OrderItemAllocation {
  inventoryId?: string;
  category?: string;
  itemName?: string;
  quantity: number;
  unit?: string;
}

/**
 * Releases previously reserved inventory quantities when an order is rejected.
 */
export function releaseReservedInventory(db: DatabaseSync, itemsJson: string, nowIso: string): void {
  const items = safeJsonParse<OrderItemAllocation[]>(itemsJson, []);
  const stmt = db.prepare(
    `UPDATE Inventory SET quantity_reserved = MAX(0, quantity_reserved - ?), updated_at = ? WHERE id = ?`
  );
  for (const item of items) {
    if (item.inventoryId && item.quantity > 0) {
      stmt.run(item.quantity, nowIso, item.inventoryId);
    }
  }
}

/**
 * Deducts both available and reserved stock when a relief order is delivered.
 */
export function deductDeliveredInventory(db: DatabaseSync, itemsJson: string, nowIso: string): void {
  const items = safeJsonParse<OrderItemAllocation[]>(itemsJson, []);
  const stmt = db.prepare(
    `UPDATE Inventory
     SET quantity_available = MAX(0, quantity_available - ?),
         quantity_reserved = MAX(0, quantity_reserved - ?),
         updated_at = ?
     WHERE id = ?`
  );
  for (const item of items) {
    if (item.inventoryId && item.quantity > 0) {
      stmt.run(item.quantity, item.quantity, nowIso, item.inventoryId);
    }
  }
}

/**
 * Persists a calculated DeliveryRoutes record and returns its generated route ID.
 */
export function persistDeliveryRoute(
  db: DatabaseSync,
  params: {
    originWarehouseId: string | null;
    destinationRegion: string;
    originLat: number;
    originLng: number;
    destLat: number;
    destLng: number;
    route: RouteCalculationResult;
    nowIso?: string;
  }
): string {
  const routeId = newId('rte');
  const timestamp = params.nowIso || new Date().toISOString();
  db.prepare(
    `INSERT INTO DeliveryRoutes (
      id, origin_warehouse_id, destination_region, origin_lat, origin_lng, dest_lat, dest_lng,
      waypoints_json, distance_km, estimated_minutes, risk_level, verification_status,
      blocked_segments_json, is_alternative, is_simulated, calculated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    routeId,
    params.originWarehouseId,
    params.destinationRegion,
    params.originLat,
    params.originLng,
    params.destLat,
    params.destLng,
    JSON.stringify(params.route.waypoints),
    params.route.distanceKm,
    params.route.estimatedMinutes,
    params.route.riskLevel,
    params.route.verificationStatus,
    JSON.stringify(params.route.blockedSegments),
    params.route.isAlternative ? 1 : 0,
    params.route.isSimulated ? 1 : 0,
    timestamp
  );
  return routeId;
}
