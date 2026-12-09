import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';

let dbInstance: DatabaseSync | null = null;

export function getDb(customPath?: string): DatabaseSync {
  if (dbInstance && !customPath) return dbInstance;

  const dbPath = customPath || process.env.SQLITE_PATH || path.resolve(process.cwd(), 'reliefai.db');
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function resetDbForTest(customPath: string): DatabaseSync {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore
    }
    dbInstance = null;
  }
  if (customPath !== ':memory:' && fs.existsSync(customPath)) {
    fs.unlinkSync(customPath);
  }
  const db = new DatabaseSync(customPath);
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  dbInstance = db;
  return db;
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS Organizations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('government', 'ngo', 'hospital', 'supplier', 'transport', 'volunteer')),
      contact_email TEXT NOT NULL,
      contact_phone TEXT,
      region TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'responder', 'supplier', 'ngo', 'citizen')),
      organization_id TEXT REFERENCES Organizations(id) ON DELETE SET NULL,
      language_pref TEXT NOT NULL DEFAULT 'en',
      phone_masked TEXT,
      created_at TEXT NOT NULL,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS EmergencyEvents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      disaster_type TEXT NOT NULL CHECK (disaster_type IN ('flood', 'cyclone', 'earthquake', 'landslide', 'wildfire', 'storm', 'transport_disruption', 'supply_shortage')),
      severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
      status TEXT NOT NULL CHECK (status IN ('monitoring', 'active', 'contained', 'resolved')),
      region TEXT NOT NULL,
      center_lat REAL NOT NULL,
      center_lng REAL NOT NULL,
      estimated_affected_population INTEGER NOT NULL DEFAULT 0,
      is_simulated INTEGER NOT NULL DEFAULT 1,
      data_source TEXT NOT NULL DEFAULT 'simulated',
      started_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS DisasterZones (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES EmergencyEvents(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      zone_type TEXT NOT NULL CHECK (zone_type IN ('flood_risk', 'inaccessible', 'evacuation', 'storm_surge', 'landslide_risk')),
      risk_level TEXT NOT NULL CHECK (risk_level IN ('critical', 'high', 'medium', 'low')),
      center_lat REAL NOT NULL,
      center_lng REAL NOT NULL,
      radius_km REAL NOT NULL DEFAULT 3.0,
      polygon_geojson TEXT,
      confidence REAL NOT NULL,
      is_simulated INTEGER NOT NULL DEFAULT 1,
      observed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS WeatherAlerts (
      id TEXT PRIMARY KEY,
      event_id TEXT REFERENCES EmergencyEvents(id) ON DELETE SET NULL,
      region TEXT NOT NULL,
      alert_type TEXT NOT NULL,
      severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
      rainfall_mm_hr REAL NOT NULL DEFAULT 0,
      wind_speed_kmh REAL NOT NULL DEFAULT 0,
      temperature_c REAL NOT NULL DEFAULT 28,
      river_level_m REAL,
      summary TEXT NOT NULL,
      confidence REAL NOT NULL DEFAULT 0.85,
      data_source TEXT NOT NULL DEFAULT 'simulated',
      is_simulated INTEGER NOT NULL DEFAULT 1,
      issued_at TEXT NOT NULL,
      expires_at TEXT
    );

    CREATE TABLE IF NOT EXISTS Shelters (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      region TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      capacity INTEGER NOT NULL,
      current_occupancy INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK (status IN ('open', 'near_full', 'full', 'unsafe', 'closed')),
      amenities_json TEXT NOT NULL DEFAULT '[]',
      verified_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Suppliers (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES Organizations(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      supplier_type TEXT NOT NULL CHECK (supplier_type IN ('commercial_supplier', 'ngo_hub', 'medical_depot', 'government_reserve')),
      reliability_score REAL NOT NULL DEFAULT 0.9,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Warehouses (
      id TEXT PRIMARY KEY,
      supplier_id TEXT NOT NULL REFERENCES Suppliers(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      region TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      capacity_units INTEGER NOT NULL DEFAULT 10000,
      operational_status TEXT NOT NULL CHECK (operational_status IN ('operational', 'limited', 'cut_off', 'offline')),
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Inventory (
      id TEXT PRIMARY KEY,
      warehouse_id TEXT NOT NULL REFERENCES Warehouses(id) ON DELETE CASCADE,
      item_name TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('water', 'food', 'medicine', 'first_aid', 'blankets', 'rescue_gear', 'power_comms')),
      unit TEXT NOT NULL,
      quantity_available INTEGER NOT NULL CHECK (quantity_available >= 0),
      quantity_reserved INTEGER NOT NULL DEFAULT 0 CHECK (quantity_reserved >= 0),
      reorder_threshold INTEGER NOT NULL DEFAULT 100,
      expiry_date TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS EmergencyRequests (
      id TEXT PRIMARY KEY,
      event_id TEXT REFERENCES EmergencyEvents(id) ON DELETE SET NULL,
      citizen_user_id TEXT REFERENCES Users(id) ON DELETE SET NULL,
      tracking_code TEXT UNIQUE NOT NULL,
      requester_alias TEXT NOT NULL,
      contact_encrypted TEXT,
      region TEXT NOT NULL,
      approx_lat REAL NOT NULL,
      approx_lng REAL NOT NULL,
      exact_lat_encrypted TEXT,
      exact_lng_encrypted TEXT,
      location_permission INTEGER NOT NULL DEFAULT 0,
      people_count INTEGER NOT NULL DEFAULT 1,
      vulnerable_count INTEGER NOT NULL DEFAULT 0,
      description TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      requested_supplies_json TEXT NOT NULL DEFAULT '[]',
      photo_url TEXT,
      voice_url TEXT,
      voice_transcript TEXT,
      ai_severity TEXT NOT NULL CHECK (ai_severity IN ('critical', 'high', 'medium', 'low')),
      ai_confidence REAL NOT NULL DEFAULT 0.8,
      verified_severity TEXT CHECK (verified_severity IN ('critical', 'high', 'medium', 'low')),
      verified_by TEXT REFERENCES Users(id) ON DELETE SET NULL,
      duplicate_of_id TEXT REFERENCES EmergencyRequests(id) ON DELETE SET NULL,
      priority_score REAL NOT NULL DEFAULT 50,
      status TEXT NOT NULL CHECK (status IN ('submitted', 'triaged', 'allocated', 'dispatched', 'fulfilled', 'duplicate', 'cancelled')),
      offline_queued INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Vehicles (
      id TEXT PRIMARY KEY,
      organization_id TEXT REFERENCES Organizations(id) ON DELETE SET NULL,
      call_sign TEXT UNIQUE NOT NULL,
      vehicle_type TEXT NOT NULL CHECK (vehicle_type IN ('rescue_truck', 'ambulance', 'boat', 'helicopter', 'cargo_van')),
      capacity_kg INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('available', 'assigned', 'en_route', 'delayed', 'breakdown', 'maintenance')),
      driver_alias TEXT NOT NULL,
      current_lat REAL NOT NULL,
      current_lng REAL NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS VehicleLocations (
      id TEXT PRIMARY KEY,
      vehicle_id TEXT NOT NULL REFERENCES Vehicles(id) ON DELETE CASCADE,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      speed_kmh REAL NOT NULL DEFAULT 0,
      heading_deg REAL NOT NULL DEFAULT 0,
      is_simulated INTEGER NOT NULL DEFAULT 1,
      recorded_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS DeliveryRoutes (
      id TEXT PRIMARY KEY,
      origin_warehouse_id TEXT REFERENCES Warehouses(id) ON DELETE SET NULL,
      destination_region TEXT NOT NULL,
      origin_lat REAL NOT NULL,
      origin_lng REAL NOT NULL,
      dest_lat REAL NOT NULL,
      dest_lng REAL NOT NULL,
      waypoints_json TEXT NOT NULL,
      distance_km REAL NOT NULL,
      estimated_minutes INTEGER NOT NULL,
      risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'moderate', 'high', 'blocked')),
      verification_status TEXT NOT NULL CHECK (verification_status IN ('verified_safe', 'caution_unverified', 'blocked')),
      blocked_segments_json TEXT NOT NULL DEFAULT '[]',
      is_alternative INTEGER NOT NULL DEFAULT 0,
      is_simulated INTEGER NOT NULL DEFAULT 1,
      calculated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ReliefOrders (
      id TEXT PRIMARY KEY,
      event_id TEXT REFERENCES EmergencyEvents(id) ON DELETE SET NULL,
      request_id TEXT NOT NULL REFERENCES EmergencyRequests(id) ON DELETE CASCADE,
      warehouse_id TEXT NOT NULL REFERENCES Warehouses(id) ON DELETE RESTRICT,
      supplier_id TEXT NOT NULL REFERENCES Suppliers(id) ON DELETE RESTRICT,
      vehicle_id TEXT REFERENCES Vehicles(id) ON DELETE SET NULL,
      route_id TEXT REFERENCES DeliveryRoutes(id) ON DELETE SET NULL,
      items_json TEXT NOT NULL,
      estimated_people_served INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL CHECK (status IN ('proposed', 'approved', 'rejected', 'supplier_accepted', 'supplier_rejected', 'dispatched', 'in_transit', 'delivered', 'delayed')),
      ai_recommendation_id TEXT,
      requires_human_approval INTEGER NOT NULL DEFAULT 1,
      approved_by TEXT REFERENCES Users(id) ON DELETE SET NULL,
      approved_at TEXT,
      eta_minutes INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS AgentActivities (
      id TEXT PRIMARY KEY,
      agent_name TEXT NOT NULL,
      agent_number INTEGER NOT NULL CHECK (agent_number BETWEEN 1 AND 8),
      event_id TEXT REFERENCES EmergencyEvents(id) ON DELETE SET NULL,
      action_type TEXT NOT NULL,
      recommendation TEXT NOT NULL,
      rationale TEXT NOT NULL,
      data_considered_json TEXT NOT NULL,
      data_freshness TEXT NOT NULL,
      confidence REAL NOT NULL,
      limitations TEXT NOT NULL,
      requires_human_approval INTEGER NOT NULL DEFAULT 0,
      approval_status TEXT NOT NULL DEFAULT 'not_required' CHECK (approval_status IN ('not_required', 'pending', 'approved', 'overridden', 'rejected')),
      is_simulated INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Notifications (
      id TEXT PRIMARY KEY,
      recipient_role TEXT NOT NULL,
      recipient_user_id TEXT REFERENCES Users(id) ON DELETE SET NULL,
      channel TEXT NOT NULL CHECK (channel IN ('in_app', 'sms_preview', 'email_preview', 'broadcast')),
      language TEXT NOT NULL DEFAULT 'en',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      sms_payload TEXT,
      status TEXT NOT NULL CHECK (status IN ('queued', 'sent_simulated', 'sent_live', 'read')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS AuditLogs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT REFERENCES Users(id) ON DELETE SET NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS SimulationScenarios (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      scenario_type TEXT NOT NULL,
      parameters_json TEXT NOT NULL,
      strategy TEXT NOT NULL CHECK (strategy IN ('priority_first', 'nearest_first', 'balanced')),
      result_summary_json TEXT,
      created_by TEXT REFERENCES Users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_req_status ON EmergencyRequests(status, priority_score DESC);
    CREATE INDEX IF NOT EXISTS idx_inv_wh ON Inventory(warehouse_id, category);
    CREATE INDEX IF NOT EXISTS idx_agent_time ON AgentActivities(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_time ON AuditLogs(created_at DESC);
  `);
}
