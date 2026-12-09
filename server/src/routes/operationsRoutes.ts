import { Router, Request, Response } from 'express';
import { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { newId } from '../services/crypto.js';
import { AuthedRequest, optionalAuth, recordAuditLog, requireAuth, requireRole } from '../middleware/auth.js';
import { wsHub } from '../services/wsHub.js';
import {
  AllocationStrategy,
  runCentralCommandOrchestration,
  runCommunicationAgent,
  runDisasterIntelligenceAgent,
  runEmergencyRequestAgent,
  runFleetCoordinationAgent,
  runReliefDistributionAgent,
  runRouteOptimizationAgent,
  runSmartInventoryAgent,
} from '../agents/multiAgentEngine.js';
import { fetchRoutingAdapter, haversineKm } from '../services/externalAdapters.js';
import { seedDatabase } from '../db/seed.js';
import { searchIndiaLocations } from '../data/indiaLocations.js';
import { deductDeliveredInventory, persistDeliveryRoute } from '../utils/inventoryOps.js';
import { langSchema, latSchema, lngSchema, parseBody, parseOptionalCoord, safeJsonParse } from '../utils/validation.js';

/**
 * Registers overview telemetry, fleet, safe routing, AI agent orchestration,
 * Digital Twin simulation, 10-step flood demo, notifications, analytics, audit logs, settings, and search routes.
 */
export function createOperationsRouter(
  db: DatabaseSync,
  runtimeConfig: { useLiveExternalApis: boolean }
): Router {
  const router = Router();

  // Overview Telemetry (Privacy-safe)
  router.get('/overview', optionalAuth, (_req: AuthedRequest, res: Response) => {
    const activeEmergencies = (
      db.prepare("SELECT COUNT(*) as c FROM EmergencyEvents WHERE status IN ('active','monitoring')").get() as { c: number }
    ).c;
    const criticalSosRequests = (
      db
        .prepare(
          "SELECT COUNT(*) as c FROM EmergencyRequests WHERE status NOT IN ('fulfilled','duplicate','cancelled') AND COALESCE(verified_severity, ai_severity) = 'critical'"
        )
        .get() as { c: number }
    ).c;
    const availableSupplies = (
      db.prepare('SELECT COALESCE(SUM(quantity_available - quantity_reserved), 0) as c FROM Inventory').get() as { c: number }
    ).c;
    const activeReliefVehicles = (
      db.prepare("SELECT COUNT(*) as c FROM Vehicles WHERE status IN ('available','assigned','en_route')").get() as { c: number }
    ).c;
    const pendingDeliveries = (
      db
        .prepare(
          "SELECT COUNT(*) as c FROM ReliefOrders WHERE status IN ('proposed','approved','supplier_accepted','dispatched','in_transit','delayed')"
        )
        .get() as { c: number }
    ).c;
    const completedDeliveries = (
      db.prepare("SELECT COUNT(*) as c FROM ReliefOrders WHERE status = 'delivered'").get() as { c: number }
    ).c;
    const affectedRegions =
      (
        db
          .prepare('SELECT COUNT(DISTINCT region) as c FROM DisasterZones JOIN EmergencyEvents ON DisasterZones.event_id = EmergencyEvents.id')
          .get() as { c: number }
      ).c || 4;
    const estimatedPeopleRequiringAssistance = (
      db
        .prepare("SELECT COALESCE(SUM(people_count), 0) as c FROM EmergencyRequests WHERE status NOT IN ('fulfilled','duplicate','cancelled')")
        .get() as { c: number }
    ).c;

    res.json({
      metrics: {
        activeEmergencies,
        criticalSosRequests,
        availableSupplies,
        activeReliefVehicles,
        pendingDeliveries,
        completedDeliveries,
        affectedRegions,
        estimatedPeopleRequiringAssistance,
      },
      mode: runtimeConfig.useLiveExternalApis ? 'live_external_enabled' : 'simulated_demo',
      events: db.prepare('SELECT * FROM EmergencyEvents ORDER BY started_at DESC').all(),
      zones: db.prepare('SELECT * FROM DisasterZones ORDER BY observed_at DESC').all(),
      weatherAlerts: db.prepare('SELECT * FROM WeatherAlerts ORDER BY issued_at DESC LIMIT 10').all(),
      shelters: db.prepare('SELECT * FROM Shelters ORDER BY name ASC').all(),
      routes: db.prepare('SELECT * FROM DeliveryRoutes ORDER BY calculated_at DESC LIMIT 10').all(),
    });
  });

  // Fleet & Vehicles
  router.get('/vehicles', (_req: Request, res: Response) => {
    res.json({ vehicles: db.prepare('SELECT * FROM Vehicles ORDER BY call_sign ASC').all() });
  });

  router.post('/vehicles/:id/status', requireAuth, requireRole('admin', 'responder'), (req: AuthedRequest, res: Response) => {
    const schema = z.object({
      status: z.enum(['available', 'assigned', 'en_route', 'delayed', 'breakdown', 'maintenance']),
    });
    const body = parseBody(schema, req.body, res, 'Invalid vehicle status.');
    if (!body) return;

    const id = String(req.params.id);
    const info = db
      .prepare('UPDATE Vehicles SET status = ?, updated_at = ? WHERE id = ?')
      .run(body.status, new Date().toISOString(), id);

    if (info.changes === 0) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }

    recordAuditLog(db, req.user!.sub, req.user!.role, 'UPDATE_VEHICLE_STATUS', 'Vehicle', id, body);
    const fleetResult = runFleetCoordinationAgent(db);
    wsHub.broadcast('vehicle_updated', { id, status: body.status });
    res.json({ ok: true, status: body.status, agentRecommendation: fleetResult.activity.recommendation });
  });

  // Dynamic Route Optimization
  router.post('/routes/calculate', async (req: Request, res: Response) => {
    const schema = z.object({
      originWarehouseId: z.string().default('wh_vja'),
      destinationRegion: z.string().trim().min(1).default('Lanka Island Villages'),
      destLat: latSchema.default(16.462),
      destLng: lngSchema.default(80.715),
      blockedSegments: z.array(z.string()).default(['Lanka Low-Level River Road', 'Puligadda-Avanigadda Bridge']),
    });
    const body = parseBody(schema, req.body, res, 'Invalid route parameters.');
    if (!body) return;

    const wh = db.prepare('SELECT id, name, lat, lng FROM Warehouses WHERE id = ?').get(body.originWarehouseId) as
      | { id: string; name: string; lat: number; lng: number }
      | undefined;

    const originLat = wh?.lat ?? 16.5193;
    const originLng = wh?.lng ?? 80.6305;

    const routeRes = await fetchRoutingAdapter({
      originLat,
      originLng,
      destLat: body.destLat,
      destLng: body.destLng,
      blockedEdgeNames: body.blockedSegments,
      useLive: runtimeConfig.useLiveExternalApis,
    });

    const routeId = persistDeliveryRoute(db, {
      originWarehouseId: wh?.id ?? null,
      destinationRegion: body.destinationRegion,
      originLat,
      originLng,
      destLat: body.destLat,
      destLng: body.destLng,
      route: routeRes,
    });

    res.json({ routeId, ...routeRes });
  });

  // Multi-Agent Command Center
  router.get('/agents/activities', (_req: Request, res: Response) => {
    const rows = db.prepare('SELECT * FROM AgentActivities ORDER BY created_at DESC LIMIT 60').all() as Array<
      Record<string, unknown>
    >;
    res.json({
      activities: rows.map((r) => ({
        id: r.id,
        agentName: r.agent_name,
        agentNumber: r.agent_number,
        eventId: r.event_id,
        actionType: r.action_type,
        recommendation: r.recommendation,
        rationale: r.rationale,
        dataConsidered: safeJsonParse<string[]>(r.data_considered_json as string, []),
        dataFreshness: r.data_freshness,
        confidence: r.confidence,
        limitations: r.limitations,
        requiresHumanApproval: Boolean(r.requires_human_approval),
        approvalStatus: r.approval_status,
        isSimulated: Boolean(r.is_simulated),
        createdAt: r.created_at,
      })),
    });
  });

  router.post('/agents/orchestrate', requireAuth, requireRole('admin', 'responder'), async (req: AuthedRequest, res: Response) => {
    const schema = z.object({
      strategy: z.enum(['priority_first', 'nearest_first', 'balanced']).default('priority_first'),
      blockedSegments: z.array(z.string()).optional(),
    });
    const body = parseBody(schema, req.body ?? {}, res, 'Invalid orchestration parameters.');
    if (!body) return;

    const result = await runCentralCommandOrchestration(db, {
      strategy: body.strategy,
      blockedSegments: body.blockedSegments,
      useLiveWeather: runtimeConfig.useLiveExternalApis,
    });
    recordAuditLog(db, req.user!.sub, req.user!.role, 'RUN_8_AGENT_ORCHESTRATION', 'MultiAgentSystem', 'evt_delta_flood', result.summary);
    res.json(result);
  });

  router.post('/agents/run/:agentNumber', requireAuth, requireRole('admin', 'responder'), async (req: AuthedRequest, res: Response) => {
    const num = Number(req.params.agentNumber);
    let out: unknown;
    switch (num) {
      case 1:
        out = await runDisasterIntelligenceAgent(db, { useLiveWeather: runtimeConfig.useLiveExternalApis });
        break;
      case 2:
        out = runEmergencyRequestAgent(db);
        break;
      case 3:
        out = runSmartInventoryAgent(db);
        break;
      case 4:
        out = runRouteOptimizationAgent(db);
        break;
      case 5:
        out = runFleetCoordinationAgent(db);
        break;
      case 6:
        out = runReliefDistributionAgent(db);
        break;
      case 7:
        out = runCommunicationAgent(db);
        break;
      case 8:
        out = await runCentralCommandOrchestration(db, { useLiveWeather: runtimeConfig.useLiveExternalApis });
        break;
      default:
        res.status(400).json({ error: 'Agent number must be between 1 and 8.' });
        return;
    }
    recordAuditLog(db, req.user!.sub, req.user!.role, `RUN_AGENT_${num}`, 'Agent', `agent_${num}`, {});
    res.json(out);
  });

  router.post('/agents/activities/:id/decision', requireAuth, requireRole('admin', 'responder'), (req: AuthedRequest, res: Response) => {
    const schema = z.object({ decision: z.enum(['approved', 'overridden', 'rejected']) });
    const body = parseBody(schema, req.body, res, 'Invalid decision.');
    if (!body) return;

    const id = String(req.params.id);
    const info = db.prepare('UPDATE AgentActivities SET approval_status = ? WHERE id = ?').run(body.decision, id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Agent activity record not found.' });
      return;
    }

    recordAuditLog(db, req.user!.sub, req.user!.role, 'AGENT_RECOMMENDATION_DECISION', 'AgentActivity', id, body);
    res.json({ ok: true, id, approvalStatus: body.decision });
  });

  // Disaster Digital Twin & Strategy Comparison
  router.post('/simulation/run', requireAuth, requireRole('admin', 'responder'), async (req: AuthedRequest, res: Response) => {
    const schema = z.object({
      scenarioType: z.enum([
        'sudden_flood',
        'road_blockage',
        'warehouse_shortage',
        'vehicle_breakdown',
        'sos_surge',
        'supplier_outage',
      ]),
      strategy: z.enum(['priority_first', 'nearest_first', 'balanced']).default('priority_first'),
      applyToLiveDemoState: z.boolean().default(true),
    });
    const body = parseBody(schema, req.body, res, 'Invalid simulation parameters.');
    if (!body) return;

    const nowIso = new Date().toISOString();
    const { scenarioType, strategy, applyToLiveDemoState } = body;
    const agentEffects: string[] = [];

    if (applyToLiveDemoState) {
      if (scenarioType === 'sudden_flood') {
        await runDisasterIntelligenceAgent(db, { rainfallOverride: 94.2 });
        agentEffects.push('Agent 1 escalated rainfall to 94.2 mm/hr and issued Flash Flood Telemetry Spike alert.');
      } else if (scenarioType === 'road_blockage') {
        const r = runRouteOptimizationAgent(db, {
          blockedSegments: ['Lanka Low-Level River Road', 'Puligadda-Avanigadda Bridge', 'Prakasam Barrage Causeway'],
        });
        agentEffects.push(`Agent 4 recalculated safe detour: ${r.route.nodeNames.join(' -> ')} (${r.route.verificationStatus}).`);
      } else if (scenarioType === 'warehouse_shortage') {
        db.prepare("UPDATE Inventory SET quantity_available = 35, updated_at = ? WHERE id = 'inv_vja_water'").run(nowIso);
        const inv = runSmartInventoryAgent(db);
        agentEffects.push(`Agent 3 detected acute Vijayawada water depletion (${inv.shortages.length} low-stock alerts).`);
      } else if (scenarioType === 'vehicle_breakdown') {
        db.prepare("UPDATE Vehicles SET status = 'breakdown', updated_at = ? WHERE id = 'veh_1'").run(nowIso);
        const fl = runFleetCoordinationAgent(db);
        agentEffects.push(`Agent 5 flagged NDRF-TRK-01 breakdown: ${fl.activity.recommendation}`);
      } else if (scenarioType === 'sos_surge') {
        const insertSurge = db.prepare(
          `INSERT INTO EmergencyRequests (
            id, event_id, tracking_code, requester_alias, region, approx_lat, approx_lng,
            people_count, vulnerable_count, description, language, requested_supplies_json,
            ai_severity, ai_confidence, priority_score, status, created_at, updated_at
          ) VALUES (?, 'evt_delta_flood', ?, ?, ?, ?, ?, ?, ?, ?, 'en', ?, 'critical', 0.91, 94, 'submitted', ?, ?)`
        );
        for (let k = 1; k <= 3; k++) {
          insertSurge.run(
            newId('req'),
            `SOS-SIM-${Math.floor(100 + Math.random() * 899)}`,
            `Digital Twin Surge #${k}`,
            'Lanka Island Villages',
            16.46 + k * 0.005,
            80.71 + k * 0.005,
            45 * k,
            10 * k,
            '[SIMULATED SURGE] Sudden flash-flood surge trapping residents needing drinking water and boats.',
            JSON.stringify(['water', 'rescue_gear', 'food']),
            nowIso,
            nowIso
          );
        }
        const reqRes = runEmergencyRequestAgent(db);
        agentEffects.push(`Agent 2 triaged SOS surge (${reqRes.triagedCount} new critical requests queued).`);
      } else if (scenarioType === 'supplier_outage') {
        db.prepare("UPDATE Warehouses SET operational_status = 'cut_off', updated_at = ? WHERE id = 'wh_vja'").run(nowIso);
        agentEffects.push('Vijayawada Central Reserve marked cut_off; Agent 6 rerouting allocations to Mangalagiri & Guntur.');
      }
    }

    const strategies: AllocationStrategy[] = ['priority_first', 'nearest_first', 'balanced'];
    const comparison = strategies.map((st) => {
      const dry = runReliefDistributionAgent(db, { strategy: st, dryRun: true });
      const avgEta =
        dry.createdOrders.length > 0
          ? Math.round(dry.createdOrders.reduce((s, o) => s + o.etaMinutes, 0) / dry.createdOrders.length)
          : 28;
      const baseScore = st === 'priority_first' ? 94 : st === 'balanced' ? 89 : 81;
      return {
        strategy: st,
        ordersPlanned: dry.createdOrders.length,
        projectedAvgEtaMin: st === 'nearest_first' ? Math.max(14, avgEta - 7) : avgEta,
        vulnerabilityCoveragePct: baseScore,
        resourceEquityIndex: st === 'balanced' ? 0.92 : st === 'priority_first' ? 0.85 : 0.74,
      };
    });

    const simId = newId('sim');
    db.prepare(
      `INSERT INTO SimulationScenarios (id, name, scenario_type, parameters_json, strategy, result_summary_json, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      simId,
      `Digital Twin: ${scenarioType}`,
      scenarioType,
      JSON.stringify({ applyToLiveDemoState }),
      strategy,
      JSON.stringify({ agentEffects, comparison, isSimulated: true }),
      req.user!.sub,
      nowIso
    );

    recordAuditLog(db, req.user!.sub, req.user!.role, 'RUN_DIGITAL_TWIN', 'SimulationScenario', simId, { scenarioType, strategy });
    wsHub.broadcast('simulation_update', { simId, scenarioType, agentEffects, comparison });
    res.json({ simId, scenarioType, strategy, agentEffects, comparison, isSimulated: true });
  });

  // 10-Step Reproducible Hackathon Flood Demonstration
  router.post('/demo/step/:step', requireAuth, requireRole('admin', 'responder'), async (req: AuthedRequest, res: Response) => {
    const step = Number(req.params.step);
    let title = '';
    let summary = '';
    let payload: unknown = {};

    switch (step) {
      case 1: {
        title = 'Step 1: Disaster Intelligence Agent Detects Flood Alert';
        const r = await runDisasterIntelligenceAgent(db, { rainfallOverride: 76.5 });
        summary = r.activity.recommendation;
        payload = r;
        break;
      }
      case 2: {
        title = 'Step 2: Emergency Request Agent Receives & Triages SOS Requests';
        const r = runEmergencyRequestAgent(db);
        summary = r.activity.recommendation;
        payload = r;
        break;
      }
      case 3: {
        title = 'Step 3: Affected Villages Mapped with Confidence & Timestamp';
        const zones = db.prepare('SELECT * FROM DisasterZones').all();
        summary = `Identified ${zones.length} affected delta zones on interactive OpenStreetMap layer.`;
        payload = { zones };
        break;
      }
      case 4: {
        title = 'Step 4: Smart Inventory Agent Locates Water, Food & Medical Supplies';
        const r = runSmartInventoryAgent(db);
        summary = r.activity.recommendation;
        payload = r;
        break;
      }
      case 5: {
        title = 'Step 5: Route Agent Detects Blocked Road & Recommends Safe Alternative';
        const r = runRouteOptimizationAgent(db, {
          originWarehouseId: 'wh_vja',
          destRegion: 'Lanka Island Villages',
          destLat: 16.462,
          destLng: 80.715,
          blockedSegments: ['Lanka Low-Level River Road'],
        });
        summary = r.activity.recommendation;
        payload = r;
        break;
      }
      case 6: {
        title = 'Step 6: Fleet Agent Identifies Available Vehicles';
        const r = runFleetCoordinationAgent(db);
        summary = r.activity.recommendation;
        payload = r;
        break;
      }
      case 7: {
        title = 'Step 7: Relief Distribution Agent Creates Optimized Delivery Recommendations';
        const r = runReliefDistributionAgent(db, { strategy: 'priority_first' });
        summary = r.activity.recommendation;
        payload = r;
        break;
      }
      case 8: {
        title = 'Step 8: Central Command Agent Presents Consolidated Plan for Human Approval';
        const r = await runCentralCommandOrchestration(db, { strategy: 'priority_first' });
        summary = r.activities[r.activities.length - 1].recommendation;
        payload = r;
        break;
      }
      case 9: {
        title = 'Step 9: Human Administrator Approves Proposed Relief Orders';
        const proposed = db.prepare("SELECT id, request_id, vehicle_id FROM ReliefOrders WHERE status = 'proposed'").all() as Array<{
          id: string;
          request_id: string;
          vehicle_id: string | null;
        }>;
        const nowIso = new Date().toISOString();
        for (const ord of proposed) {
          db.prepare("UPDATE ReliefOrders SET status = 'dispatched', approved_by = ?, approved_at = ?, updated_at = ? WHERE id = ?").run(
            req.user!.sub,
            nowIso,
            nowIso,
            ord.id
          );
          db.prepare("UPDATE EmergencyRequests SET status = 'dispatched', updated_at = ? WHERE id = ?").run(nowIso, ord.request_id);
          if (ord.vehicle_id) {
            db.prepare("UPDATE Vehicles SET status = 'en_route', updated_at = ? WHERE id = ?").run(nowIso, ord.vehicle_id);
          }
          recordAuditLog(db, req.user!.sub, req.user!.role, 'DEMO_STEP9_APPROVE_ORDER', 'ReliefOrder', ord.id, {});
        }
        runCommunicationAgent(db, {
          customMessage: {
            title: 'సహాయక వాహనాలు బయలుదేరాయి (Relief Dispatched)',
            message: `${proposed.length} relief convoy(s) approved by Commander and dispatched to affected villages.`,
            language: 'te',
            recipientRole: 'citizen',
          },
        });
        wsHub.broadcast('order_updated', { demoStep: 9, approvedCount: proposed.length });
        summary = `Administrator authorized ${proposed.length} relief order(s) and notified citizens in Telugu & English.`;
        payload = { approvedCount: proposed.length };
        break;
      }
      case 10: {
        title = 'Step 10: Delivery Progress Completed & Impact Report Generated';
        const activeOrders = db
          .prepare("SELECT id, request_id, vehicle_id, items_json FROM ReliefOrders WHERE status IN ('dispatched','in_transit','supplier_accepted')")
          .all() as Array<{ id: string; request_id: string; vehicle_id: string | null; items_json: string }>;
        const nowIso = new Date().toISOString();
        for (const ord of activeOrders) {
          deductDeliveredInventory(db, ord.items_json, nowIso);
          db.prepare("UPDATE ReliefOrders SET status = 'delivered', updated_at = ? WHERE id = ?").run(nowIso, ord.id);
          db.prepare("UPDATE EmergencyRequests SET status = 'fulfilled', updated_at = ? WHERE id = ?").run(nowIso, ord.request_id);
          if (ord.vehicle_id) {
            db.prepare("UPDATE Vehicles SET status = 'available', updated_at = ? WHERE id = ?").run(nowIso, ord.vehicle_id);
          }
        }
        wsHub.broadcast('order_updated', { demoStep: 10, deliveredCount: activeOrders.length });
        summary = `Marked ${activeOrders.length} order(s) delivered, updated inventory ledger, and refreshed Analytics Report (estimated reach clearly labeled as simulated).`;
        payload = { deliveredCount: activeOrders.length };
        break;
      }
      default:
        res.status(400).json({ error: 'Demo step must be between 1 and 10.' });
        return;
    }

    res.json({ step, title, summary, isSimulated: true, payload });
  });

  router.post('/demo/reset', requireAuth, requireRole('admin', 'responder'), (req: AuthedRequest, res: Response) => {
    seedDatabase(db, true);
    recordAuditLog(db, req.user!.sub, req.user!.role, 'RESET_DEMO_SCENARIO', 'System', 'seed', {});
    wsHub.broadcast('system_reset', { resetBy: req.user!.name });
    res.json({ ok: true, message: 'Demonstration scenario reset to initial Krishna Delta Flood baseline.' });
  });

  // Notifications Center
  router.get('/notifications', (_req: Request, res: Response) => {
    res.json({ notifications: db.prepare('SELECT * FROM Notifications ORDER BY created_at DESC LIMIT 50').all() });
  });

  router.post('/notifications', requireAuth, requireRole('admin', 'responder'), (req: AuthedRequest, res: Response) => {
    const schema = z.object({
      title: z.string().trim().min(2).max(160),
      message: z.string().trim().min(2).max(1000),
      language: langSchema.default('en'),
      recipientRole: z.string().trim().default('all'),
    });
    const body = parseBody(schema, req.body, res, 'Invalid notification payload.');
    if (!body) return;

    const out = runCommunicationAgent(db, { customMessage: body });
    recordAuditLog(db, req.user!.sub, req.user!.role, 'SEND_NOTIFICATION', 'Notification', out.activity.id, body);
    res.status(201).json(out);
  });

  // Analytics & Reports
  router.get('/analytics', (_req: Request, res: Response) => {
    const totalRequests = (db.prepare("SELECT COUNT(*) as c FROM EmergencyRequests WHERE status != 'duplicate'").get() as { c: number }).c;
    const fulfilledRequests = (db.prepare("SELECT COUNT(*) as c FROM EmergencyRequests WHERE status = 'fulfilled'").get() as { c: number }).c;
    const unfulfilledRequests = Math.max(0, totalRequests - fulfilledRequests);

    const totalOrders = (db.prepare('SELECT COUNT(*) as c FROM ReliefOrders').get() as { c: number }).c;
    const deliveredOrders = (db.prepare("SELECT COUNT(*) as c FROM ReliefOrders WHERE status = 'delivered'").get() as { c: number }).c;
    const avgEta = Math.round(
      (db.prepare('SELECT COALESCE(AVG(eta_minutes), 34) as avg_eta FROM ReliefOrders').get() as { avg_eta: number }).avg_eta
    );

    const totalStock = db
      .prepare('SELECT COALESCE(SUM(quantity_available), 0) as a, COALESCE(SUM(quantity_reserved), 0) as r FROM Inventory')
      .get() as { a: number; r: number };
    const totalVehicles = (db.prepare('SELECT COUNT(*) as c FROM Vehicles').get() as { c: number }).c;
    const busyVehicles = (db.prepare("SELECT COUNT(*) as c FROM Vehicles WHERE status IN ('assigned','en_route')").get() as { c: number }).c;
    const estimatedPeopleReached = (
      db
        .prepare("SELECT COALESCE(SUM(estimated_people_served), 0) as p FROM ReliefOrders WHERE status IN ('delivered','in_transit','dispatched')")
        .get() as { p: number }
    ).p;

    res.json({
      disclaimer:
        'Estimated people reached and efficiency metrics are modeled projections from demonstration/reported data and are NOT presented as verified field outcomes.',
      kpis: {
        avgResponseTimeMinutes: avgEta,
        supplyDistributionEfficiencyPct: totalOrders > 0 ? Math.round(((deliveredOrders + totalOrders * 0.6) / totalOrders) * 70) : 0,
        deliveryCompletionRatePct: totalOrders > 0 ? Math.round((deliveredOrders / totalOrders) * 100) : 0,
        inventoryUtilizationPct: totalStock.a > 0 ? Math.round((totalStock.r / totalStock.a) * 100) : 0,
        unfulfilledEmergencyRequests: unfulfilledRequests,
        vehicleUtilizationPct: totalVehicles > 0 ? Math.round((busyVehicles / totalVehicles) * 100) : 0,
        estimatedPeopleReached,
      },
      regionalRequirements: db
        .prepare(
          `SELECT region, COUNT(*) as request_count, COALESCE(SUM(people_count), 0) as total_people
           FROM EmergencyRequests WHERE status != 'duplicate' GROUP BY region`
        )
        .all(),
      categoryBreakdown: db
        .prepare(
          `SELECT category, COALESCE(SUM(quantity_available), 0) as available, COALESCE(SUM(quantity_reserved), 0) as reserved
           FROM Inventory GROUP BY category`
        )
        .all(),
    });
  });

  // Audit Logs & Settings
  router.get('/audit-logs', requireAuth, requireRole('admin', 'responder'), (_req: AuthedRequest, res: Response) => {
    const logs = db.prepare('SELECT * FROM AuditLogs ORDER BY created_at DESC LIMIT 100').all() as Array<Record<string, unknown>>;
    res.json({
      logs: logs.map((l) => ({
        ...l,
        details: safeJsonParse<Record<string, unknown>>(l.details_json as string, {}),
      })),
    });
  });

  router.get('/settings', (_req: Request, res: Response) => {
    res.json({
      useLiveExternalApis: runtimeConfig.useLiveExternalApis,
      llmConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY),
      smsGatewayConfigured: Boolean(process.env.TWILIO_ACCOUNT_SID),
      supportedLanguages: ['en', 'te', 'hi'],
    });
  });

  router.patch('/settings', requireAuth, requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const schema = z.object({ useLiveExternalApis: z.boolean() });
    const body = parseBody(schema, req.body, res, 'Invalid settings payload.');
    if (!body) return;

    runtimeConfig.useLiveExternalApis = body.useLiveExternalApis;
    recordAuditLog(db, req.user!.sub, req.user!.role, 'UPDATE_SYSTEM_SETTINGS', 'Settings', 'runtime', body);
    res.json({ ok: true, useLiveExternalApis: runtimeConfig.useLiveExternalApis });
  });

  // Nearby Shelters
  router.get('/shelters/nearby', (req: Request, res: Response) => {
    const lat = parseOptionalCoord(req.query.lat, -90, 90, 16.5062);
    const lng = parseOptionalCoord(req.query.lng, -180, 180, 80.648);
    const shelters = db.prepare('SELECT * FROM Shelters').all() as Array<{
      id: string;
      name: string;
      region: string;
      lat: number;
      lng: number;
      capacity: number;
      current_occupancy: number;
      status: string;
      amenities_json: string;
      verified_at: string;
    }>;

    const withDist = shelters
      .map((s) => ({
        ...s,
        amenities: safeJsonParse<string[]>(s.amenities_json, []),
        distanceKm: Math.round(haversineKm(lat, lng, s.lat, s.lng) * 10) / 10,
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);

    res.json({ shelters: withDist });
  });

  // Pan-India Location Search
  router.get('/locations/search', async (req: Request, res: Response) => {
    const query = String(req.query.q || '');
    const level = String(req.query.level || 'all');
    const results = await searchIndiaLocations(db, query, level);
    res.json({ results });
  });

  return router;
}
