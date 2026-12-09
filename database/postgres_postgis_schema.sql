-- RELIEFAI Production PostgreSQL + PostGIS Schema
-- Covers all 18 core entities with spatial indexes, RBAC support, and auditability.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS Organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('government', 'ngo', 'hospital', 'supplier', 'transport', 'volunteer')),
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  region TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS EmergencyEvents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  disaster_type TEXT NOT NULL CHECK (disaster_type IN ('flood', 'cyclone', 'earthquake', 'landslide', 'wildfire', 'storm', 'transport_disruption', 'supply_shortage')),
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  status TEXT NOT NULL CHECK (status IN ('monitoring', 'active', 'contained', 'resolved')),
  region TEXT NOT NULL,
  center_lat DOUBLE PRECISION NOT NULL,
  center_lng DOUBLE PRECISION NOT NULL,
  center_geog GEOGRAPHY(POINT, 4326),
  estimated_affected_population INTEGER NOT NULL DEFAULT 0,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  data_source TEXT NOT NULL DEFAULT 'simulated',
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS DisasterZones (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES EmergencyEvents(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  zone_type TEXT NOT NULL CHECK (zone_type IN ('flood_risk', 'inaccessible', 'evacuation', 'storm_surge', 'landslide_risk')),
  risk_level TEXT NOT NULL CHECK (risk_level IN ('critical', 'high', 'medium', 'low')),
  center_lat DOUBLE PRECISION NOT NULL,
  center_lng DOUBLE PRECISION NOT NULL,
  radius_km DOUBLE PRECISION NOT NULL DEFAULT 3.0,
  polygon_geojson JSONB,
  area_geog GEOGRAPHY(POLYGON, 4326),
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS WeatherAlerts (
  id TEXT PRIMARY KEY,
  event_id TEXT REFERENCES EmergencyEvents(id) ON DELETE SET NULL,
  region TEXT NOT NULL,
  alert_type TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  rainfall_mm_hr DOUBLE PRECISION NOT NULL DEFAULT 0,
  wind_speed_kmh DOUBLE PRECISION NOT NULL DEFAULT 0,
  temperature_c DOUBLE PRECISION NOT NULL DEFAULT 28,
  river_level_m DOUBLE PRECISION,
  summary TEXT NOT NULL,
  confidence DOUBLE PRECISION NOT NULL DEFAULT 0.85,
  data_source TEXT NOT NULL DEFAULT 'simulated',
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS Shelters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  region TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  location_geog GEOGRAPHY(POINT, 4326),
  capacity INTEGER NOT NULL,
  current_occupancy INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('open', 'near_full', 'full', 'unsafe', 'closed')),
  amenities_json JSONB NOT NULL DEFAULT '[]',
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS Suppliers (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES Organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  supplier_type TEXT NOT NULL CHECK (supplier_type IN ('commercial_supplier', 'ngo_hub', 'medical_depot', 'government_reserve')),
  reliability_score DOUBLE PRECISION NOT NULL DEFAULT 0.9,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS Warehouses (
  id TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL REFERENCES Suppliers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  region TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  location_geog GEOGRAPHY(POINT, 4326),
  capacity_units INTEGER NOT NULL DEFAULT 10000,
  operational_status TEXT NOT NULL CHECK (operational_status IN ('operational', 'limited', 'cut_off', 'offline')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  expiry_date DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS EmergencyRequests (
  id TEXT PRIMARY KEY,
  event_id TEXT REFERENCES EmergencyEvents(id) ON DELETE SET NULL,
  citizen_user_id TEXT REFERENCES Users(id) ON DELETE SET NULL,
  tracking_code TEXT UNIQUE NOT NULL,
  requester_alias TEXT NOT NULL,
  contact_encrypted TEXT,
  region TEXT NOT NULL,
  approx_lat DOUBLE PRECISION NOT NULL,
  approx_lng DOUBLE PRECISION NOT NULL,
  exact_lat_encrypted TEXT,
  exact_lng_encrypted TEXT,
  location_permission BOOLEAN NOT NULL DEFAULT FALSE,
  location_geog GEOGRAPHY(POINT, 4326),
  people_count INTEGER NOT NULL DEFAULT 1,
  vulnerable_count INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  requested_supplies_json JSONB NOT NULL DEFAULT '[]',
  photo_url TEXT,
  voice_url TEXT,
  voice_transcript TEXT,
  ai_severity TEXT NOT NULL CHECK (ai_severity IN ('critical', 'high', 'medium', 'low')),
  ai_confidence DOUBLE PRECISION NOT NULL DEFAULT 0.8,
  verified_severity TEXT CHECK (verified_severity IN ('critical', 'high', 'medium', 'low')),
  verified_by TEXT REFERENCES Users(id) ON DELETE SET NULL,
  duplicate_of_id TEXT REFERENCES EmergencyRequests(id) ON DELETE SET NULL,
  priority_score DOUBLE PRECISION NOT NULL DEFAULT 50,
  status TEXT NOT NULL CHECK (status IN ('submitted', 'triaged', 'allocated', 'dispatched', 'fulfilled', 'duplicate', 'cancelled')),
  offline_queued BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS Vehicles (
  id TEXT PRIMARY KEY,
  organization_id TEXT REFERENCES Organizations(id) ON DELETE SET NULL,
  call_sign TEXT UNIQUE NOT NULL,
  vehicle_type TEXT NOT NULL CHECK (vehicle_type IN ('rescue_truck', 'ambulance', 'boat', 'helicopter', 'cargo_van')),
  capacity_kg INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('available', 'assigned', 'en_route', 'delayed', 'breakdown', 'maintenance')),
  driver_alias TEXT NOT NULL,
  current_lat DOUBLE PRECISION NOT NULL,
  current_lng DOUBLE PRECISION NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS VehicleLocations (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES Vehicles(id) ON DELETE CASCADE,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  speed_kmh DOUBLE PRECISION NOT NULL DEFAULT 0,
  heading_deg DOUBLE PRECISION NOT NULL DEFAULT 0,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS DeliveryRoutes (
  id TEXT PRIMARY KEY,
  origin_warehouse_id TEXT REFERENCES Warehouses(id) ON DELETE SET NULL,
  destination_region TEXT NOT NULL,
  origin_lat DOUBLE PRECISION NOT NULL,
  origin_lng DOUBLE PRECISION NOT NULL,
  dest_lat DOUBLE PRECISION NOT NULL,
  dest_lng DOUBLE PRECISION NOT NULL,
  waypoints_json JSONB NOT NULL,
  distance_km DOUBLE PRECISION NOT NULL,
  estimated_minutes INTEGER NOT NULL,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'moderate', 'high', 'blocked')),
  verification_status TEXT NOT NULL CHECK (verification_status IN ('verified_safe', 'caution_unverified', 'blocked')),
  blocked_segments_json JSONB NOT NULL DEFAULT '[]',
  is_alternative BOOLEAN NOT NULL DEFAULT FALSE,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ReliefOrders (
  id TEXT PRIMARY KEY,
  event_id TEXT REFERENCES EmergencyEvents(id) ON DELETE SET NULL,
  request_id TEXT NOT NULL REFERENCES EmergencyRequests(id) ON DELETE CASCADE,
  warehouse_id TEXT NOT NULL REFERENCES Warehouses(id) ON DELETE RESTRICT,
  supplier_id TEXT NOT NULL REFERENCES Suppliers(id) ON DELETE RESTRICT,
  vehicle_id TEXT REFERENCES Vehicles(id) ON DELETE SET NULL,
  route_id TEXT REFERENCES DeliveryRoutes(id) ON DELETE SET NULL,
  items_json JSONB NOT NULL,
  estimated_people_served INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK (status IN ('proposed', 'approved', 'rejected', 'supplier_accepted', 'supplier_rejected', 'dispatched', 'in_transit', 'delivered', 'delayed')),
  ai_recommendation_id TEXT,
  requires_human_approval BOOLEAN NOT NULL DEFAULT TRUE,
  approved_by TEXT REFERENCES Users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  eta_minutes INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS AgentActivities (
  id TEXT PRIMARY KEY,
  agent_name TEXT NOT NULL,
  agent_number INTEGER NOT NULL CHECK (agent_number BETWEEN 1 AND 8),
  event_id TEXT REFERENCES EmergencyEvents(id) ON DELETE SET NULL,
  action_type TEXT NOT NULL,
  recommendation TEXT NOT NULL,
  rationale TEXT NOT NULL,
  data_considered_json JSONB NOT NULL,
  data_freshness TEXT NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  limitations TEXT NOT NULL,
  requires_human_approval BOOLEAN NOT NULL DEFAULT FALSE,
  approval_status TEXT NOT NULL DEFAULT 'not_required' CHECK (approval_status IN ('not_required', 'pending', 'approved', 'overridden', 'rejected')),
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS AuditLogs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES Users(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  details_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS SimulationScenarios (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  scenario_type TEXT NOT NULL,
  parameters_json JSONB NOT NULL,
  strategy TEXT NOT NULL CHECK (strategy IN ('priority_first', 'nearest_first', 'balanced')),
  result_summary_json JSONB,
  created_by TEXT REFERENCES Users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Spatial & Performance Indexes
CREATE INDEX IF NOT EXISTS idx_emergency_requests_status ON EmergencyRequests(status, priority_score DESC);
CREATE INDEX IF NOT EXISTS idx_disaster_zones_geog ON DisasterZones USING GIST(area_geog);
CREATE INDEX IF NOT EXISTS idx_warehouses_geog ON Warehouses USING GIST(location_geog);
CREATE INDEX IF NOT EXISTS idx_shelters_geog ON Shelters USING GIST(location_geog);
CREATE INDEX IF NOT EXISTS idx_agent_activities_created ON AgentActivities(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON AuditLogs(created_at DESC);
