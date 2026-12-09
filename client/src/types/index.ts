export type UserRole = 'admin' | 'responder' | 'supplier' | 'ngo' | 'citizen';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  organizationId: string | null;
  languagePref: string;
}

export interface OverviewMetrics {
  activeEmergencies: number;
  criticalSosRequests: number;
  availableSupplies: number;
  activeReliefVehicles: number;
  pendingDeliveries: number;
  completedDeliveries: number;
  affectedRegions: number;
  estimatedPeopleRequiringAssistance: number;
}

export interface EmergencyEvent {
  id: string;
  title: string;
  disaster_type: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  status: string;
  region: string;
  center_lat: number;
  center_lng: number;
  estimated_affected_population: number;
  is_simulated: number;
  data_source: string;
  started_at: string;
  updated_at: string;
}

export interface DisasterZone {
  id: string;
  event_id: string;
  name: string;
  zone_type: string;
  risk_level: 'critical' | 'high' | 'medium' | 'low';
  center_lat: number;
  center_lng: number;
  radius_km: number;
  confidence: number;
  is_simulated: number;
  observed_at: string;
}

export interface WeatherAlert {
  id: string;
  region: string;
  alert_type: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  rainfall_mm_hr: number;
  wind_speed_kmh: number;
  temperature_c: number;
  river_level_m: number | null;
  summary: string;
  confidence: number;
  data_source: string;
  is_simulated: number;
  issued_at: string;
}

export interface Shelter {
  id: string;
  name: string;
  region: string;
  lat: number;
  lng: number;
  capacity: number;
  current_occupancy: number;
  status: string;
  amenities_json: string;
  amenities?: string[];
  distanceKm?: number;
  verified_at: string;
}

export interface EmergencyRequest {
  id: string;
  tracking_code: string;
  requester_alias: string;
  region: string;
  approx_lat: number;
  approx_lng: number;
  location_permission: boolean;
  people_count: number;
  vulnerable_count: number;
  description: string;
  language: string;
  requested_supplies: string[];
  photo_url: string | null;
  voice_url: string | null;
  voice_transcript: string | null;
  ai_severity: 'critical' | 'high' | 'medium' | 'low';
  ai_confidence: number;
  verified_severity: 'critical' | 'high' | 'medium' | 'low' | null;
  duplicate_of_id: string | null;
  priority_score: number;
  status: string;
  offline_queued: boolean;
  created_at: string;
}

export interface InventoryItem {
  id: string;
  warehouse_id: string;
  warehouse_name: string;
  warehouse_region: string;
  supplier_id: string;
  supplier_name: string;
  operational_status: string;
  item_name: string;
  category: string;
  unit: string;
  quantity_available: number;
  quantity_reserved: number;
  reorder_threshold: number;
  updated_at: string;
}

export interface Supplier {
  id: string;
  organization_id: string;
  name: string;
  supplier_type: string;
  reliability_score: number;
  active: number;
  organization_name: string;
  organization_type: string;
  contact_email: string;
  region: string;
  verified: number;
}

export interface Warehouse {
  id: string;
  supplier_id: string;
  name: string;
  region: string;
  lat: number;
  lng: number;
  capacity_units: number;
  operational_status: string;
}

export interface Vehicle {
  id: string;
  call_sign: string;
  vehicle_type: string;
  capacity_kg: number;
  status: string;
  driver_alias: string;
  current_lat: number;
  current_lng: number;
  updated_at: string;
}

export interface DeliveryRoute {
  id: string;
  origin_warehouse_id: string | null;
  destination_region: string;
  origin_lat: number;
  origin_lng: number;
  dest_lat: number;
  dest_lng: number;
  waypoints_json: string;
  distance_km: number;
  estimated_minutes: number;
  risk_level: string;
  verification_status: 'verified_safe' | 'caution_unverified' | 'blocked';
  blocked_segments_json: string;
  is_alternative: number;
  is_simulated: number;
  calculated_at: string;
}

export interface ReliefOrder {
  id: string;
  request_id: string;
  tracking_code: string;
  destination_region: string;
  people_count: number;
  warehouse_id: string;
  warehouse_name: string;
  supplier_id: string;
  supplier_name: string;
  vehicle_id: string | null;
  vehicle_call_sign: string | null;
  vehicle_type: string | null;
  items: Array<{ inventoryId?: string; category: string; itemName: string; quantity: number; unit: string }>;
  estimated_people_served: number;
  status: string;
  requires_human_approval: number;
  approved_by: string | null;
  eta_minutes: number | null;
  distance_km: number | null;
  route_verification_status: string | null;
  waypoints: [number, number][];
  created_at: string;
}

export interface AgentActivity {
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

export interface NotificationRecord {
  id: string;
  recipient_role: string;
  channel: string;
  language: string;
  title: string;
  message: string;
  sms_payload: string | null;
  status: string;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_user_id: string | null;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string;
  details: Record<string, unknown>;
  created_at: string;
}
