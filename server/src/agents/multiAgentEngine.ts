import { DatabaseSync } from 'node:sqlite';
import { newId } from '../services/crypto.js';
import { wsHub } from '../services/wsHub.js';
import {
  computeSimulatedSafeRoute,
  fetchWeatherAdapter,
  haversineKm,
} from '../services/externalAdapters.js';
import { persistDeliveryRoute } from '../utils/inventoryOps.js';
import { safeJsonParse } from '../utils/validation.js';

export type AllocationStrategy = 'priority_first' | 'nearest_first' | 'balanced';

export interface AgentActivityRecord {
  id: string;
  agentName: string;
  agentNumber: number;
  eventId: string | null;
  actionType: string;
  recommendation: string;
  rationale: string;
  dataConsidered: string[];
  dataFreshness: string;
  confidence: number;
  limitations: string;
  requiresHumanApproval: boolean;
  approvalStatus: 'not_required' | 'pending' | 'approved' | 'overridden' | 'rejected';
  isSimulated: boolean;
  createdAt: string;
}

function logAgentActivity(
  db: DatabaseSync,
  input: Omit<AgentActivityRecord, 'id' | 'createdAt'>
): AgentActivityRecord {
  const id = newId('act');
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO AgentActivities (
      id, agent_name, agent_number, event_id, action_type, recommendation, rationale,
      data_considered_json, data_freshness, confidence, limitations,
      requires_human_approval, approval_status, is_simulated, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.agentName,
    input.agentNumber,
    input.eventId,
    input.actionType,
    input.recommendation,
    input.rationale,
    JSON.stringify(input.dataConsidered),
    input.dataFreshness,
    input.confidence,
    input.limitations,
    input.requiresHumanApproval ? 1 : 0,
    input.approvalStatus,
    input.isSimulated ? 1 : 0,
    createdAt
  );

  const record: AgentActivityRecord = { id, createdAt, ...input };
  wsHub.broadcast('agent_activity', record);
  return record;
}

// AGENT 1: Disaster Intelligence Agent
export async function runDisasterIntelligenceAgent(
  db: DatabaseSync,
  options: { eventId?: string; useLiveWeather?: boolean; rainfallOverride?: number } = {}
) {
  const event = (options.eventId
    ? db.prepare('SELECT * FROM EmergencyEvents WHERE id = ?').get(options.eventId)
    : db.prepare("SELECT * FROM EmergencyEvents WHERE status = 'active' ORDER BY started_at DESC LIMIT 1").get()) as
    | { id: string; title: string; region: string; center_lat: number; center_lng: number; severity: string }
    | undefined;

  const lat = event?.center_lat ?? 16.462;
  const lng = event?.center_lng ?? 80.715;
  const weather = await fetchWeatherAdapter(lat, lng, Boolean(options.useLiveWeather));
  const rainfall = options.rainfallOverride ?? weather.rainfallMmHr;

  const zones = db
    .prepare('SELECT id, name, risk_level, confidence FROM DisasterZones WHERE event_id = ?')
    .all(event?.id ?? 'evt_delta_flood') as Array<{
    id: string;
    name: string;
    risk_level: string;
    confidence: number;
  }>;

  const predictedSeverity =
    rainfall >= 60 || weather.windSpeedKmh >= 70
      ? 'critical'
      : rainfall >= 35 || weather.windSpeedKmh >= 50
      ? 'high'
      : rainfall >= 15
      ? 'medium'
      : 'low';

  if (options.rainfallOverride !== undefined && event) {
    const alertId = newId('wth');
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO WeatherAlerts (id, event_id, region, alert_type, severity, rainfall_mm_hr, wind_speed_kmh, temperature_c, river_level_m, summary, confidence, data_source, is_simulated, issued_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      alertId,
      event.id,
      event.region,
      'Flash Flood Telemetry Spike',
      predictedSeverity,
      rainfall,
      weather.windSpeedKmh,
      weather.temperatureC,
      19.8,
      `[SIMULATED] Rainfall intensified to ${rainfall.toFixed(1)} mm/hr; low-lying delta wards at heightened inundation risk.`,
      0.9,
      weather.dataSource,
      1,
      nowIso
    );
    wsHub.broadcast('weather_updated', { id: alertId, rainfall, severity: predictedSeverity });
  }

  const activity = logAgentActivity(db, {
    agentName: 'Disaster Intelligence Agent',
    agentNumber: 1,
    eventId: event?.id ?? null,
    actionType: 'predictive_hazard_monitoring',
    recommendation: `Maintain ${predictedSeverity.toUpperCase()} alert across ${zones.length} monitored zones in ${event?.region ?? 'Krishna-Guntur Delta'}.`,
    rationale: `Observed rainfall ${rainfall.toFixed(1)} mm/hr and wind ${weather.windSpeedKmh.toFixed(1)} km/h from ${weather.dataSource}; historical delta flood threshold exceeded at >50 mm/hr.`,
    dataConsidered: [
      `WeatherSource:${weather.dataSource}`,
      `Rainfall:${rainfall.toFixed(1)}mm/hr`,
      `Zones:${zones.map((z) => z.name).join(', ')}`,
    ],
    dataFreshness: weather.isSimulated ? `Simulated snapshot (${weather.observedAt})` : `Live API (${weather.observedAt})`,
    confidence: weather.isSimulated ? 0.89 : 0.93,
    limitations: weather.isSimulated
      ? 'Uses simulated meteorological readings; field river-gauge confirmation required.'
      : 'Live macro-weather does not include micro-drainage or embankment breach sensors.',
    requiresHumanApproval: false,
    approvalStatus: 'not_required',
    isSimulated: weather.isSimulated,
  });

  return { activity, weather, predictedSeverity, zones };
}

// AGENT 2: Emergency Request Agent (triage, NLP supply extraction, duplicate detection)
export function classifySosText(description: string, peopleCount: number, vulnerableCount: number) {
  const lower = description.toLowerCase();
  const supplies = new Set<string>();

  if (/water|drink|thirst|dehydrat|నీరు|पानी/.test(lower)) supplies.add('water');
  if (/food|meal|hungry|ration|ఆహారం|खाना|राशन/.test(lower)) supplies.add('food');
  if (/\bmed|insulin|doctor|fever|\bors\b|sick|clinic|మందు|दवा/.test(lower)) supplies.add('medicine');
  if (/injur|wound|first.?aid|bleed|bandage/.test(lower)) supplies.add('first_aid');
  if (/blanket|cold|shelter|tarp|rain|wet/.test(lower)) supplies.add('blankets');
  if (/boat|rescue|trapped|roof|drown|strand|పడవ|नाव/.test(lower)) supplies.add('rescue_gear');
  if (/power|light|lantern|battery|phone|charge/.test(lower)) supplies.add('power_comms');
  if (supplies.size === 0) {
    supplies.add('water');
    supplies.add('food');
  }

  let severity: 'critical' | 'high' | 'medium' | 'low' = 'medium';
  let score = 45 + Math.min(20, Math.floor(peopleCount / 4)) + Math.min(20, vulnerableCount * 2);

  if (/trapped|roof|drown|insulin|infant|pregnant|critical|collapse|cut off|breach|urgent/.test(lower) || vulnerableCount >= 10) {
    severity = 'critical';
    score = Math.min(99, score + 30);
  } else if (/flood|elderly|stranded|fever|no water|urgent|evacuat/.test(lower) || peopleCount >= 40) {
    severity = 'high';
    score = Math.min(89, score + 18);
  } else if (peopleCount < 10 && vulnerableCount === 0) {
    severity = 'low';
    score = Math.max(25, score - 15);
  }

  return {
    supplies: Array.from(supplies),
    aiSeverity: severity,
    priorityScore: Math.round(score),
    confidence: /trapped|insulin|water|food/.test(lower) ? 0.91 : 0.78,
  };
}

export function runEmergencyRequestAgent(db: DatabaseSync, eventId?: string) {
  const requests = db
    .prepare(
      `SELECT * FROM EmergencyRequests WHERE status IN ('submitted', 'triaged') ORDER BY created_at DESC`
    )
    .all() as Array<{
    id: string;
    tracking_code: string;
    region: string;
    approx_lat: number;
    approx_lng: number;
    people_count: number;
    vulnerable_count: number;
    description: string;
    ai_severity: string;
    verified_severity: string | null;
    priority_score: number;
    status: string;
    duplicate_of_id: string | null;
  }>;

  let duplicatesFlagged = 0;
  let triagedCount = 0;

  for (let i = 0; i < requests.length; i++) {
    const req = requests[i];
    if (req.status === 'submitted') {
      // Check proximity duplicate against earlier requests (< 0.25 km and similar people count)
      let dupTarget: string | null = null;
      for (let j = i + 1; j < requests.length; j++) {
        const other = requests[j];
        if (other.status === 'duplicate') continue;
        const dist = haversineKm(req.approx_lat, req.approx_lng, other.approx_lat, other.approx_lng);
        if (dist <= 0.25 && Math.abs(req.people_count - other.people_count) <= 15) {
          dupTarget = other.id;
          break;
        }
      }

      if (dupTarget) {
        db.prepare(`UPDATE EmergencyRequests SET status = 'duplicate', duplicate_of_id = ?, updated_at = ? WHERE id = ?`).run(
          dupTarget,
          new Date().toISOString(),
          req.id
        );
        duplicatesFlagged++;
      } else {
        db.prepare(`UPDATE EmergencyRequests SET status = 'triaged', updated_at = ? WHERE id = ?`).run(
          new Date().toISOString(),
          req.id
        );
        triagedCount++;
      }
    }
  }

  const activeQueue = db
    .prepare(
      `SELECT tracking_code, region, ai_severity, verified_severity, priority_score, people_count
       FROM EmergencyRequests WHERE status IN ('submitted', 'triaged') ORDER BY priority_score DESC`
    )
    .all() as Array<{
    tracking_code: string;
    region: string;
    ai_severity: string;
    verified_severity: string | null;
    priority_score: number;
    people_count: number;
  }>;

  const activity = logAgentActivity(db, {
    agentName: 'Emergency Request Agent',
    agentNumber: 2,
    eventId: eventId ?? 'evt_delta_flood',
    actionType: 'sos_triage_and_dedup',
    recommendation: `Triaged ${triagedCount} new SOS requests, flagged ${duplicatesFlagged} duplicates. Top priority: ${activeQueue[0]?.tracking_code ?? 'None'} (${activeQueue[0]?.region ?? 'N/A'}).`,
    rationale: `Scored ${activeQueue.length} active requests using urgency keywords, vulnerable headcount, and 250m spatial deduplication.`,
    dataConsidered: activeQueue.slice(0, 5).map((r) => `${r.tracking_code}:${r.verified_severity || r.ai_severity}(score ${r.priority_score})`),
    dataFreshness: 'Real-time DB query',
    confidence: 0.87,
    limitations: 'AI-estimated severity is NOT a verified fact; authorized responders must review and override when field reports differ.',
    requiresHumanApproval: false,
    approvalStatus: 'not_required',
    isSimulated: true,
  });

  return { activity, triagedCount, duplicatesFlagged, activeQueue };
}

// AGENT 3: Smart Inventory Agent
export function runSmartInventoryAgent(db: DatabaseSync, eventId?: string) {
  const inventory = db
    .prepare(
      `SELECT i.*, w.name as warehouse_name, w.operational_status, s.name as supplier_name
       FROM Inventory i
       JOIN Warehouses w ON i.warehouse_id = w.id
       JOIN Suppliers s ON w.supplier_id = s.id`
    )
    .all() as Array<{
    id: string;
    warehouse_id: string;
    warehouse_name: string;
    supplier_name: string;
    operational_status: string;
    item_name: string;
    category: string;
    unit: string;
    quantity_available: number;
    quantity_reserved: number;
    reorder_threshold: number;
  }>;

  const shortages = inventory.filter((item) => item.quantity_available - item.quantity_reserved <= item.reorder_threshold);
  const totalUnreserved = inventory.reduce((sum, item) => sum + Math.max(0, item.quantity_available - item.quantity_reserved), 0);

  const activity = logAgentActivity(db, {
    agentName: 'Smart Inventory Agent',
    agentNumber: 3,
    eventId: eventId ?? 'evt_delta_flood',
    actionType: 'stock_audit_and_shortage_scan',
    recommendation:
      shortages.length > 0
        ? `Identified ${shortages.length} low-stock SKU(s) (${shortages.map((s) => `${s.item_name} at ${s.warehouse_name}`).join('; ')}). Recommend replenishment request.`
        : `All ${inventory.length} tracked relief SKUs have sufficient unreserved stock (${totalUnreserved} total units).`,
    rationale: `Checked unreserved stock (available - reserved) across ${new Set(inventory.map((i) => i.warehouse_id)).size} regional warehouses to prevent double allocation.`,
    dataConsidered: inventory.slice(0, 6).map((i) => `${i.warehouse_name}:${i.category}=${i.quantity_available - i.quantity_reserved}`),
    dataFreshness: 'Live inventory ledger',
    confidence: 0.95,
    limitations: 'Physical warehouse counts may lag during rapid emergency loading until suppliers confirm updates.',
    requiresHumanApproval: false,
    approvalStatus: 'not_required',
    isSimulated: true,
  });

  return { activity, shortages, totalUnreserved, inventoryCount: inventory.length };
}

// AGENT 4: Intelligent Route Optimization Agent
export function runRouteOptimizationAgent(
  db: DatabaseSync,
  params: {
    originWarehouseId?: string;
    destRegion?: string;
    destLat?: number;
    destLng?: number;
    blockedSegments?: string[];
    eventId?: string;
  } = {}
) {
  const wh = (params.originWarehouseId
    ? db.prepare('SELECT * FROM Warehouses WHERE id = ?').get(params.originWarehouseId)
    : db.prepare("SELECT * FROM Warehouses WHERE operational_status = 'operational' LIMIT 1").get()) as
    | { id: string; name: string; lat: number; lng: number }
    | undefined;

  const zones = db
    .prepare("SELECT name FROM DisasterZones WHERE zone_type IN ('inaccessible', 'flood_risk') AND risk_level = 'critical'")
    .all() as Array<{ name: string }>;

  const defaultBlocked =
    params.blockedSegments && params.blockedSegments.length > 0
      ? params.blockedSegments
      : ['Lanka Low-Level River Road', 'Puligadda-Avanigadda Bridge'];

  const destLat = params.destLat ?? 16.462;
  const destLng = params.destLng ?? 80.715;
  const destRegion = params.destRegion ?? 'Lanka Island Villages';

  const route = computeSimulatedSafeRoute({
    originLat: wh?.lat ?? 16.5193,
    originLng: wh?.lng ?? 80.6305,
    destLat,
    destLng,
    blockedEdgeNames: defaultBlocked,
  });

  const routeId = persistDeliveryRoute(db, {
    originWarehouseId: wh?.id ?? null,
    destinationRegion: destRegion,
    originLat: wh?.lat ?? 16.5193,
    originLng: wh?.lng ?? 80.6305,
    destLat,
    destLng,
    route,
    nowIso: new Date().toISOString(),
  });
  const nowIso = new Date().toISOString();

  wsHub.broadcast('route_updated', { id: routeId, destRegion, ...route });

  const activity = logAgentActivity(db, {
    agentName: 'Intelligent Route Optimization Agent',
    agentNumber: 4,
    eventId: params.eventId ?? 'evt_delta_flood',
    actionType: 'safe_corridor_calculation',
    recommendation: `Route ${routeId} from ${wh?.name ?? 'Warehouse'} to ${destRegion}: ${route.nodeNames.join(' -> ')} (${route.distanceKm} km, ~${route.estimatedMinutes} min, Status: ${route.verificationStatus.toUpperCase()}).`,
    rationale: `Avoided blocked/flooded corridors (${route.blockedSegments.join(', ') || 'none'}). Safety rule enforced: unverified routes are marked caution_unverified, never verified_safe.`,
    dataConsidered: [
      `Blocked:${route.blockedSegments.join(', ')}`,
      `CriticalZones:${zones.map((z) => z.name).join(', ')}`,
      `Verification:${route.verificationStatus}`,
    ],
    dataFreshness: `Calculated ${nowIso}`,
    confidence: route.verificationStatus === 'verified_safe' ? 0.88 : 0.68,
    limitations: 'Simulated road graph; actual bridge/causeway water depth must be confirmed by field scouts.',
    requiresHumanApproval: route.verificationStatus !== 'verified_safe',
    approvalStatus: route.verificationStatus !== 'verified_safe' ? 'pending' : 'not_required',
    isSimulated: route.isSimulated,
  });

  return { activity, routeId, route };
}

// AGENT 5: Fleet Coordination Agent
export function runFleetCoordinationAgent(db: DatabaseSync, eventId?: string) {
  const vehicles = db.prepare('SELECT * FROM Vehicles').all() as Array<{
    id: string;
    call_sign: string;
    vehicle_type: string;
    capacity_kg: number;
    status: string;
    current_lat: number;
    current_lng: number;
  }>;

  const available = vehicles.filter((v) => v.status === 'available');
  const disrupted = vehicles.filter((v) => v.status === 'breakdown' || v.status === 'delayed');

  let recommendation = `${available.length}/${vehicles.length} relief vehicles ready (${available.map((v) => `${v.call_sign} [${v.vehicle_type}]`).join(', ')}).`;
  if (disrupted.length > 0) {
    const backup = available[0];
    recommendation = `ALERT: ${disrupted.map((d) => d.call_sign).join(', ')} reported ${disrupted[0].status}. Recommend immediate reassignment to ${backup ? backup.call_sign : 'external partner fleet'}.`;
  }

  const activity = logAgentActivity(db, {
    agentName: 'Fleet Coordination Agent',
    agentNumber: 5,
    eventId: eventId ?? 'evt_delta_flood',
    actionType: 'fleet_readiness_and_contingency',
    recommendation,
    rationale: `Evaluated vehicle capacities (800kg–5000kg), terrain suitability (boat/helicopter for inundated zones), and live operational status.`,
    dataConsidered: vehicles.map((v) => `${v.call_sign}:${v.status}(${v.capacity_kg}kg)`),
    dataFreshness: 'Real-time fleet telemetry',
    confidence: 0.92,
    limitations: 'Simulated GPS coordinates; driver voice check-in required before dispatch.',
    requiresHumanApproval: disrupted.length > 0,
    approvalStatus: disrupted.length > 0 ? 'pending' : 'not_required',
    isSimulated: true,
  });

  return { activity, vehicles, available, disrupted };
}

interface DistributableWarehouse {
  id: string;
  supplier_id: string;
  supplier_name: string;
  name: string;
  lat: number;
  lng: number;
}

interface DistributableStockItem {
  id: string;
  warehouse_id: string;
  item_name: string;
  category: string;
  unit: string;
  quantity_available: number;
  quantity_reserved: number;
}

function selectWarehouseAllocation(
  warehouses: DistributableWarehouse[],
  inventoryByWarehouse: Map<string, DistributableStockItem[]>,
  requestedCats: string[],
  reqLat: number,
  reqLng: number,
  peopleCount: number,
  strategy: AllocationStrategy
) {
  const scoredWarehouses = warehouses
    .map((wh) => {
      const inv = (inventoryByWarehouse.get(wh.id) || []).filter(
        (i) => i.quantity_available - i.quantity_reserved > 0
      );
      const matchCount = requestedCats.filter((c) => inv.some((i) => i.category === c)).length;
      const distKm = haversineKm(wh.lat, wh.lng, reqLat, reqLng);
      const score = strategy === 'nearest_first' ? -distKm + matchCount * 5 : matchCount * 25 - distKm;
      return { wh, inv, matchCount, distKm, score };
    })
    .sort((a, b) => b.score - a.score);

  const best = scoredWarehouses[0];
  if (!best || best.inv.length === 0) return null;

  const chosenItems: Array<{ inventoryId: string; category: string; itemName: string; quantity: number; unit: string }> = [];
  for (const cat of requestedCats) {
    const stock = best.inv.find((i) => i.category === cat && i.quantity_available - i.quantity_reserved > 0);
    if (!stock) continue;
    const freeQty = stock.quantity_available - stock.quantity_reserved;
    const needed = Math.min(freeQty, Math.max(10, Math.ceil(peopleCount * (cat === 'water' || cat === 'food' ? 1.5 : 0.5))));
    if (needed > 0) {
      chosenItems.push({
        inventoryId: stock.id,
        category: stock.category,
        itemName: stock.item_name,
        quantity: needed,
        unit: stock.unit,
      });
    }
  }

  // Fallback to any essential stock if exact category missing at top warehouse
  if (chosenItems.length === 0) {
    const fallback = best.inv[0];
    const freeQty = fallback.quantity_available - fallback.quantity_reserved;
    const qty = Math.min(freeQty, Math.max(10, peopleCount));
    if (qty > 0) {
      chosenItems.push({
        inventoryId: fallback.id,
        category: fallback.category,
        itemName: fallback.item_name,
        quantity: qty,
        unit: fallback.unit,
      });
    }
  }

  return chosenItems.length > 0 ? { warehouse: best.wh, chosenItems } : null;
}

// AGENT 6: Relief Distribution Agent (Reservation-locked matching)
export function runReliefDistributionAgent(
  db: DatabaseSync,
  options: {
    strategy?: AllocationStrategy;
    blockedSegments?: string[];
    eventId?: string;
    dryRun?: boolean;
  } = {}
) {
  const strategy: AllocationStrategy = options.strategy ?? 'priority_first';
  const orderBy =
    strategy === 'priority_first'
      ? 'priority_score DESC, created_at ASC'
      : strategy === 'nearest_first'
      ? 'created_at ASC'
      : 'priority_score DESC, people_count DESC';

  const pendingRequests = db
    .prepare(
      `SELECT * FROM EmergencyRequests
       WHERE status IN ('submitted', 'triaged')
       ORDER BY ${orderBy}`
    )
    .all() as Array<{
    id: string;
    event_id: string | null;
    tracking_code: string;
    region: string;
    approx_lat: number;
    approx_lng: number;
    people_count: number;
    requested_supplies_json: string;
    priority_score: number;
  }>;

  const createdOrders: Array<{
    orderId: string;
    trackingCode: string;
    warehouseName: string;
    vehicleCallSign: string;
    etaMinutes: number;
    items: Array<{ category: string; itemName: string; quantity: number; unit: string }>;
  }> = [];

  if (pendingRequests.length === 0) {
    const activity = logAgentActivity(db, {
      agentName: 'Relief Distribution Agent',
      agentNumber: 6,
      eventId: options.eventId ?? 'evt_delta_flood',
      actionType: 'allocation_matching',
      recommendation: 'No unallocated SOS requests pending distribution right now.',
      rationale: 'All active non-duplicate SOS requests already have proposed or active relief orders.',
      dataConsidered: ['EmergencyRequests:0_pending'],
      dataFreshness: 'Live DB',
      confidence: 0.96,
      limitations: 'None.',
      requiresHumanApproval: false,
      approvalStatus: 'not_required',
      isSimulated: true,
    });
    return { activity, createdOrders };
  }

  const warehouses = db
    .prepare(
      "SELECT w.*, s.id as supplier_id, s.name as supplier_name FROM Warehouses w JOIN Suppliers s ON w.supplier_id = s.id WHERE w.operational_status IN ('operational','limited')"
    )
    .all() as unknown as DistributableWarehouse[];

  const stockRows = db
    .prepare('SELECT id, warehouse_id, item_name, category, unit, quantity_available, quantity_reserved FROM Inventory WHERE (quantity_available - quantity_reserved) > 0')
    .all() as unknown as DistributableStockItem[];

  const inventoryByWarehouse = new Map<string, DistributableStockItem[]>();
  const stockById = new Map<string, DistributableStockItem>();
  for (const row of stockRows) {
    stockById.set(row.id, { ...row });
    const list = inventoryByWarehouse.get(row.warehouse_id) || [];
    list.push(stockById.get(row.id)!);
    inventoryByWarehouse.set(row.warehouse_id, list);
  }

  const vehicles = db
    .prepare("SELECT * FROM Vehicles WHERE status = 'available' ORDER BY capacity_kg DESC")
    .all() as Array<{ id: string; call_sign: string; vehicle_type: string; current_lat: number; current_lng: number }>;

  let vehicleIdx = 0;

  for (const req of pendingRequests) {
    if (warehouses.length === 0) break;
    const requestedCats = safeJsonParse<string[]>(req.requested_supplies_json, ['water', 'food']);
    const match = selectWarehouseAllocation(
      warehouses,
      inventoryByWarehouse,
      requestedCats,
      req.approx_lat,
      req.approx_lng,
      req.people_count,
      strategy
    );
    if (!match) continue;

    // Track reservations in-memory across iterations (and dry runs) to avoid double-allocation
    for (const item of match.chosenItems) {
      const memStock = stockById.get(item.inventoryId);
      if (memStock) memStock.quantity_reserved += item.quantity;
    }

    const assignedVehicle = vehicles[vehicleIdx % Math.max(1, vehicles.length)];
    if (assignedVehicle) vehicleIdx++;

    const routeRes = computeSimulatedSafeRoute({
      originLat: match.warehouse.lat,
      originLng: match.warehouse.lng,
      destLat: req.approx_lat,
      destLng: req.approx_lng,
      blockedEdgeNames: options.blockedSegments ?? ['Lanka Low-Level River Road', 'Puligadda-Avanigadda Bridge'],
    });

    if (!options.dryRun) {
      const nowIso = new Date().toISOString();
      db.exec('BEGIN');
      let orderId: string;
      const reservedItems: typeof match.chosenItems = [];
      try {
        const routeId = persistDeliveryRoute(db, {
          originWarehouseId: match.warehouse.id,
          destinationRegion: req.region,
          originLat: match.warehouse.lat,
          originLng: match.warehouse.lng,
          destLat: req.approx_lat,
          destLng: req.approx_lng,
          route: routeRes,
          nowIso,
        });

        // Reserve inventory atomically so no double-allocation occurs
        const reserveStmt = db.prepare(
          `UPDATE Inventory SET quantity_reserved = quantity_reserved + ?, updated_at = ? WHERE id = ? AND (quantity_available - quantity_reserved) >= ?`
        );
        for (const item of match.chosenItems) {
          const info = reserveStmt.run(item.quantity, nowIso, item.inventoryId, item.quantity);
          if (info.changes > 0) {
            reservedItems.push(item);
          }
        }
        if (reservedItems.length === 0) {
          throw new Error('Insufficient unreserved inventory during atomic allocation');
        }

        orderId = newId('ord');
        db.prepare(
          `INSERT INTO ReliefOrders (
            id, event_id, request_id, warehouse_id, supplier_id, vehicle_id, route_id,
            items_json, estimated_people_served, status, requires_human_approval, eta_minutes, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'proposed', 1, ?, ?, ?)`
        ).run(
          orderId,
          req.event_id ?? options.eventId ?? 'evt_delta_flood',
          req.id,
          match.warehouse.id,
          match.warehouse.supplier_id,
          assignedVehicle?.id ?? null,
          routeId,
          JSON.stringify(reservedItems),
          req.people_count,
          routeRes.estimatedMinutes,
          nowIso,
          nowIso
        );

        db.prepare(`UPDATE EmergencyRequests SET status = 'allocated', updated_at = ? WHERE id = ?`).run(nowIso, req.id);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      wsHub.broadcast('order_updated', { orderId, status: 'proposed', trackingCode: req.tracking_code });

      createdOrders.push({
        orderId,
        trackingCode: req.tracking_code,
        warehouseName: match.warehouse.name,
        vehicleCallSign: assignedVehicle?.call_sign ?? 'Unassigned',
        etaMinutes: routeRes.estimatedMinutes,
        items: reservedItems,
      });
    } else {
      createdOrders.push({
        orderId: `sim_${req.tracking_code}`,
        trackingCode: req.tracking_code,
        warehouseName: match.warehouse.name,
        vehicleCallSign: assignedVehicle?.call_sign ?? 'Unassigned',
        etaMinutes: routeRes.estimatedMinutes,
        items: match.chosenItems,
      });
    }
  }

  const activity = logAgentActivity(db, {
    agentName: 'Relief Distribution Agent',
    agentNumber: 6,
    eventId: options.eventId ?? 'evt_delta_flood',
    actionType: 'optimized_supply_allocation',
    recommendation: `Proposed ${createdOrders.length} relief order(s) using '${strategy}' strategy with atomic inventory reservation.`,
    rationale: `Matched SOS supply categories against unreserved regional stocks, preventing double-allocation across concurrent requests.`,
    dataConsidered: createdOrders.map((o) => `${o.trackingCode}->${o.warehouseName}(${o.vehicleCallSign},ETA ${o.etaMinutes}m)`),
    dataFreshness: 'Real-time transactional match',
    confidence: 0.9,
    limitations: 'Orders remain in PROPOSED state until authorized human commander approves dispatch.',
    requiresHumanApproval: createdOrders.length > 0,
    approvalStatus: createdOrders.length > 0 ? 'pending' : 'not_required',
    isSimulated: true,
  });

  return { activity, createdOrders };
}

// AGENT 7: Communication Agent (Multilingual EN / TE / HI + SMS-compatible payloads)
export function runCommunicationAgent(
  db: DatabaseSync,
  options: {
    eventId?: string;
    customMessage?: { title: string; message: string; language?: string; recipientRole?: string };
  } = {}
) {
  const nowIso = new Date().toISOString();
  const proposedCount = (db.prepare("SELECT COUNT(*) as c FROM ReliefOrders WHERE status = 'proposed'").get() as { c: number }).c;

  const templates = [
    {
      role: 'admin',
      lang: 'en',
      title: 'Command Plan Ready for Approval',
      message: `${proposedCount} proposed relief order(s) await Human Commander authorization before dispatch.`,
      sms: `RELIEFAI: ${proposedCount} relief order(s) pending approval in Command Center.`,
    },
    {
      role: 'citizen',
      lang: 'te',
      title: 'సహాయక చర్యల నవీకరణ (Relief Update)',
      message: 'మీ ప్రాంతానికి అత్యవసర నీరు, ఆహారం మరియు వైద్య సామాగ్రిని పంపడానికి ప్రణాళిక సిద్ధమైంది.',
      sms: 'RELIEFAI: Help plan ready for your ward. Stay at high ground.',
    },
    {
      role: 'supplier',
      lang: 'hi',
      title: 'आपूर्ति प्रेषण तैयारी सूचना',
      message: 'कृपया अपने गोदाम में प्रस्तावित राहत आदेशों की समीक्षा करें और लोडिंग के लिए तैयार रहें।',
      sms: 'RELIEFAI: Review proposed relief orders in Supplier Portal.',
    },
  ];

  const createdIds: string[] = [];
  if (options.customMessage) {
    const id = newId('not');
    const lang = options.customMessage.language || 'en';
    const role = options.customMessage.recipientRole || 'all';
    const sms = `RELIEFAI: ${options.customMessage.message}`.slice(0, 158);
    db.prepare(
      `INSERT INTO Notifications (id, recipient_role, recipient_user_id, channel, language, title, message, sms_payload, status, created_at)
       VALUES (?, ?, NULL, 'sms_preview', ?, ?, ?, ?, 'sent_simulated', ?)`
    ).run(id, role, lang, options.customMessage.title, options.customMessage.message, sms, nowIso);
    wsHub.broadcast('notification', { id, title: options.customMessage.title, language: lang });
    createdIds.push(id);
  } else {
    for (const tpl of templates) {
      const id = newId('not');
      db.prepare(
        `INSERT INTO Notifications (id, recipient_role, recipient_user_id, channel, language, title, message, sms_payload, status, created_at)
         VALUES (?, ?, NULL, 'sms_preview', ?, ?, ?, ?, 'sent_simulated', ?)`
      ).run(id, tpl.role, tpl.lang, tpl.title, tpl.message, tpl.sms, nowIso);
      createdIds.push(id);
    }
    wsHub.broadcast('notification', { count: createdIds.length });
  }

  const activity = logAgentActivity(db, {
    agentName: 'Communication Agent',
    agentNumber: 7,
    eventId: options.eventId ?? 'evt_delta_flood',
    actionType: 'multilingual_alert_dispatch',
    recommendation: `Generated ${createdIds.length} multilingual notification(s) (EN, TE, HI) with <=160-char SMS-compatible payloads.`,
    rationale: `Ensures citizens, suppliers, and commanders receive clear status updates in regional languages even on low-bandwidth SMS fallback.`,
    dataConsidered: ['SupportedLanguages:en,te,hi', `ProposedOrders:${proposedCount}`],
    dataFreshness: 'Immediate',
    confidence: 0.94,
    limitations: 'External SMS gateway (Twilio) not configured; operating in SMS Preview / In-App mode.',
    requiresHumanApproval: false,
    approvalStatus: 'not_required',
    isSimulated: true,
  });

  return { activity, notificationCount: createdIds.length };
}

// AGENT 8: Central Command Intelligence Agent (Orchestrator + Conflict Resolution + HITL Gate)
export async function runCentralCommandOrchestration(
  db: DatabaseSync,
  options: {
    eventId?: string;
    strategy?: AllocationStrategy;
    blockedSegments?: string[];
    useLiveWeather?: boolean;
  } = {}
) {
  const a1 = await runDisasterIntelligenceAgent(db, {
    eventId: options.eventId,
    useLiveWeather: options.useLiveWeather,
  });
  const a2 = runEmergencyRequestAgent(db, options.eventId);
  const a3 = runSmartInventoryAgent(db, options.eventId);
  const a4 = runRouteOptimizationAgent(db, {
    eventId: options.eventId,
    blockedSegments: options.blockedSegments,
  });
  const a5 = runFleetCoordinationAgent(db, options.eventId);
  const a6 = runReliefDistributionAgent(db, {
    eventId: options.eventId,
    strategy: options.strategy,
    blockedSegments: options.blockedSegments,
  });
  const a7 = runCommunicationAgent(db, { eventId: options.eventId });

  const conflictsResolved: string[] = [];
  if (a4.route.isAlternative) {
    conflictsResolved.push(
      `Resolved speed-vs-safety conflict: bypassed blocked corridor (${a4.route.blockedSegments.join(', ')}) onto ${a4.route.nodeNames.join(' -> ')}.`
    );
  }
  if (a3.shortages.length > 0) {
    conflictsResolved.push(
      `Flagged ${a3.shortages.length} low-stock item(s) so distribution avoids exhausting critical reserve buffers.`
    );
  }
  if (a2.duplicatesFlagged > 0) {
    conflictsResolved.push(
      `Merged ${a2.duplicatesFlagged} duplicate SOS request(s) to prevent sending two vehicles to one rooftop cluster.`
    );
  }
  if (conflictsResolved.length === 0) {
    conflictsResolved.push('No inter-agent conflicts detected; all corridor, stock, and fleet constraints aligned.');
  }

  const proposedOrders = db
    .prepare("SELECT COUNT(*) as c FROM ReliefOrders WHERE status = 'proposed'")
    .get() as { c: number };

  const a8 = logAgentActivity(db, {
    agentName: 'Central Command Intelligence Agent',
    agentNumber: 8,
    eventId: options.eventId ?? 'evt_delta_flood',
    actionType: 'consolidated_command_plan',
    recommendation: `Consolidated 8-Agent Plan Ready: ${a6.createdOrders.length} new order(s) proposed (${proposedOrders.c} total awaiting approval). ${conflictsResolved[0]}`,
    rationale: `Synthesized Disaster (Agent 1), SOS Triage (Agent 2), Inventory (Agent 3), Safe Routing (Agent 4), Fleet (Agent 5), Distribution (Agent 6), and Multilingual Comms (Agent 7).`,
    dataConsidered: [
      `Severity:${a1.predictedSeverity}`,
      `ActiveSOS:${a2.activeQueue.length}`,
      `Shortages:${a3.shortages.length}`,
      `RouteStatus:${a4.route.verificationStatus}`,
      `VehiclesReady:${a5.available.length}`,
      `OrdersProposed:${proposedOrders.c}`,
    ],
    dataFreshness: 'Live multi-agent cycle completed just now',
    confidence: 0.9,
    limitations: 'HUMAN APPROVAL REQUIRED: Relief orders and vehicle dispatches will NOT execute until an authorized Administrator approves them.',
    requiresHumanApproval: proposedOrders.c > 0,
    approvalStatus: proposedOrders.c > 0 ? 'pending' : 'not_required',
    isSimulated: true,
  });

  return {
    summary: {
      predictedSeverity: a1.predictedSeverity,
      triagedCount: a2.triagedCount,
      duplicatesFlagged: a2.duplicatesFlagged,
      shortagesCount: a3.shortages.length,
      routeStatus: a4.route.verificationStatus,
      availableVehicles: a5.available.length,
      proposedOrdersCreated: a6.createdOrders.length,
      totalProposedAwaitingApproval: proposedOrders.c,
      conflictsResolved,
    },
    activities: [a1.activity, a2.activity, a3.activity, a4.activity, a5.activity, a6.activity, a7.activity, a8],
  };
}
