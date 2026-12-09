import { DatabaseSync } from 'node:sqlite';
import { hashPassword, encryptSensitive } from '../services/crypto.js';

export function seedDatabase(db: DatabaseSync, forceReset = false): void {
  const existingUsers = db.prepare('SELECT COUNT(*) as count FROM Users').get() as { count: number };
  if (existingUsers.count > 0 && !forceReset) {
    return;
  }

  if (forceReset) {
    const tables = [
      'SimulationScenarios',
      'AuditLogs',
      'Notifications',
      'AgentActivities',
      'ReliefOrders',
      'DeliveryRoutes',
      'VehicleLocations',
      'Vehicles',
      'EmergencyRequests',
      'Inventory',
      'Warehouses',
      'Suppliers',
      'Shelters',
      'WeatherAlerts',
      'DisasterZones',
      'EmergencyEvents',
      'Users',
      'Organizations',
    ];
    for (const t of tables) {
      db.exec(`DELETE FROM ${t}`);
    }
  }

  const now = new Date();
  const iso = (minsAgo = 0) => new Date(now.getTime() - minsAgo * 60000).toISOString();

  // 1. Organizations
  const insertOrg = db.prepare(
    `INSERT INTO Organizations (id, name, type, contact_email, contact_phone, region, verified, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertOrg.run('org_ndma', 'AP State Disaster Command', 'government', 'command@ap-sdma.demo', '+91-866-000-1001', 'Krishna-Godavari Delta', 1, iso(1440));
  insertOrg.run('org_seva', 'Seva & RedCross Relief NGO', 'ngo', 'ops@sevarelief.demo', '+91-863-000-2002', 'Guntur', 1, iso(1440));
  insertOrg.run('org_medcare', 'MedCare Emergency Supply Corp', 'supplier', 'dispatch@medcare.demo', '+91-8645-000-3003', 'Mangalagiri', 1, iso(1440));
  insertOrg.run('org_kaveri', 'Kaveri Aqua & Ration Network', 'supplier', 'logistics@kaveri.demo', '+91-8812-000-4004', 'Eluru', 1, iso(1440));

  // 2. Users (password: reliefai123 for all demo accounts)
  const demoPassHash = hashPassword('reliefai123');
  const insertUser = db.prepare(
    `INSERT INTO Users (id, name, email, password_hash, role, organization_id, language_pref, phone_masked, created_at, last_login_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertUser.run('usr_admin', 'Commander Ananya Rao', 'admin@reliefai.demo', demoPassHash, 'admin', 'org_ndma', 'en', '+91-XXXX-9011', iso(1440), iso(10));
  insertUser.run('usr_responder', 'Responder Karthik Reddy', 'responder@reliefai.demo', demoPassHash, 'responder', 'org_ndma', 'te', '+91-XXXX-4422', iso(1440), iso(25));
  insertUser.run('usr_supplier', 'Priya Sharma (MedCare)', 'supplier@reliefai.demo', demoPassHash, 'supplier', 'org_medcare', 'hi', '+91-XXXX-7788', iso(1440), iso(40));
  insertUser.run('usr_ngo', 'Vikram Nair (Seva NGO)', 'ngo@reliefai.demo', demoPassHash, 'ngo', 'org_seva', 'en', '+91-XXXX-6633', iso(1440), iso(35));
  insertUser.run('usr_citizen', 'Lakshmi Devi (Citizen)', 'citizen@reliefai.demo', demoPassHash, 'citizen', null, 'te', '+91-XXXX-1199', iso(720), iso(15));

  // 3. Emergency Events
  const insertEvent = db.prepare(
    `INSERT INTO EmergencyEvents (id, title, disaster_type, severity, status, region, center_lat, center_lng, estimated_affected_population, is_simulated, data_source, started_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertEvent.run(
    'evt_delta_flood',
    '[SIMULATED] Krishna-Godavari Delta Flash Flood',
    'flood',
    'critical',
    'active',
    'Krishna-Guntur Delta',
    16.462,
    80.715,
    42500,
    1,
    'simulated',
    iso(180),
    iso(2)
  );
  insertEvent.run(
    'evt_coastal_storm',
    '[SIMULATED] Bay Coast Severe Squall & Surge Watch',
    'storm',
    'high',
    'monitoring',
    'Avanigadda Coast',
    16.0215,
    80.9182,
    14800,
    1,
    'simulated',
    iso(240),
    iso(12)
  );
  insertEvent.run(
    'evt_assam_flood',
    '[SIMULATED] Brahmaputra Basin Riverine Flood Watch',
    'flood',
    'high',
    'active',
    'Guwahati & Majuli (Assam)',
    26.1445,
    91.7362,
    29500,
    1,
    'simulated',
    iso(160),
    iso(8)
  );
  insertEvent.run(
    'evt_odisha_cyclone',
    '[SIMULATED] Odisha Coast Cyclone Readiness Alert',
    'cyclone',
    'high',
    'monitoring',
    'Puri - Bhubaneswar Coast (Odisha)',
    19.8135,
    85.8312,
    19200,
    1,
    'simulated',
    iso(210),
    iso(15)
  );
  insertEvent.run(
    'evt_uttarakhand_slide',
    '[SIMULATED] Himalayan Landslide & Road Disruption Watch',
    'landslide',
    'medium',
    'monitoring',
    'Dehradun - Rishikesh Corridor (Uttarakhand)',
    30.3165,
    78.0322,
    6400,
    1,
    'simulated',
    iso(300),
    iso(25)
  );

  // 4. Disaster Zones
  const insertZone = db.prepare(
    `INSERT INTO DisasterZones (id, event_id, name, zone_type, risk_level, center_lat, center_lng, radius_km, polygon_geojson, confidence, is_simulated, observed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertZone.run('zone_lanka', 'evt_delta_flood', 'Lanka Island Villages (Ward 1-4)', 'flood_risk', 'critical', 16.462, 80.715, 4.2, null, 0.91, 1, iso(5));
  insertZone.run('zone_avanigadda', 'evt_delta_flood', 'Avanigadda Embankment Breach Zone', 'inaccessible', 'critical', 16.095, 80.865, 3.5, null, 0.88, 1, iso(8));
  insertZone.run('zone_kondapalli', 'evt_delta_flood', 'Kondapalli Riverbank Evacuation Sector', 'evacuation', 'high', 16.6188, 80.531, 3.0, null, 0.84, 1, iso(14));
  insertZone.run('zone_tenali', 'evt_delta_flood', 'Tenali Canal Lowlands', 'flood_risk', 'medium', 16.2428, 80.64, 2.8, null, 0.79, 1, iso(20));
  insertZone.run('zone_assam_brahma', 'evt_assam_flood', 'Guwahati Low-Lying Brahmaputra Floodplain', 'flood_risk', 'high', 26.185, 91.746, 18.0, null, 0.87, 1, iso(10));
  insertZone.run('zone_odisha_puri', 'evt_odisha_cyclone', 'Puri-Konark Storm Surge Belt', 'storm_surge', 'high', 19.8135, 85.8312, 22.0, null, 0.85, 1, iso(15));
  insertZone.run('zone_uk_dehradun', 'evt_uttarakhand_slide', 'Rishikesh-Devprayag Landslide Corridor', 'landslide_risk', 'medium', 30.15, 78.32, 14.0, null, 0.82, 1, iso(22));
  insertZone.run('zone_mumbai_konkan', 'evt_coastal_storm', 'Mumbai Mithi-Konkan Waterlogging Sector', 'flood_risk', 'medium', 19.076, 72.8777, 12.0, null, 0.8, 1, iso(25));

  // 5. Weather Alerts
  const insertWeather = db.prepare(
    `INSERT INTO WeatherAlerts (id, event_id, region, alert_type, severity, rainfall_mm_hr, wind_speed_kmh, temperature_c, river_level_m, summary, confidence, data_source, is_simulated, issued_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertWeather.run('wth_1', 'evt_delta_flood', 'Vijayawada-Lanka Basin', 'Red Flood & Rainfall Warning', 'critical', 68.4, 54.0, 26.2, 19.4, '[SIMULATED] Heavy upstream discharge + 68mm/hr rainfall raising Krishna river gauge above danger mark.', 0.92, 'simulated', 1, iso(15), iso(-360));
  insertWeather.run('wth_2', 'evt_coastal_storm', 'Avanigadda Delta Coast', 'High Wind & Tidal Surge Alert', 'high', 41.2, 72.5, 25.8, 16.8, '[SIMULATED] Coastal gale 72 km/h delaying small boat crossings until tide recedes.', 0.86, 'simulated', 1, iso(30), iso(-240));
  insertWeather.run('wth_3', 'evt_delta_flood', 'Guntur-Tenali Canal Belt', 'Moderate Urban Waterlogging', 'medium', 24.5, 31.0, 27.1, 12.1, '[SIMULATED] Localized canal overflow affecting low-lying feeder roads.', 0.81, 'simulated', 1, iso(45), iso(-180));

  // 6. Shelters
  const insertShelter = db.prepare(
    `INSERT INTO Shelters (id, name, region, lat, lng, capacity, current_occupancy, status, amenities_json, verified_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertShelter.run('shl_vja_stadium', 'Indira Gandhi Municipal Relief Shelter', 'Vijayawada Central', 16.5025, 80.6422, 1200, 640, 'open', JSON.stringify(['Drinking Water', 'Medical Post', 'Solar Power', 'Hot Meals']), iso(10));
  insertShelter.run('shl_mangalagiri', 'Mangalagiri Hill High School Camp', 'Mangalagiri', 16.436, 80.558, 600, 495, 'near_full', JSON.stringify(['First Aid', 'Clean Water', 'Baby Care']), iso(18));
  insertShelter.run('shl_tenali', 'Tenali Polytechnic Elevated Camp', 'Tenali', 16.249, 80.652, 450, 180, 'open', JSON.stringify(['Drinking Water', 'Blankets', 'Charging Station']), iso(12));
  insertShelter.run('shl_nuzvid', 'Nuzvid Elevated Community Hall', 'Nuzvid', 16.788, 80.846, 500, 120, 'open', JSON.stringify(['Drinking Water', 'Food Kitchen', 'Generator']), iso(22));
  insertShelter.run('shl_hyd_gachibowli', 'Hyderabad Indoor Stadium Relief Staging', 'Hyderabad (Telangana)', 17.4401, 78.3489, 2500, 310, 'open', JSON.stringify(['Medical Post', 'Helipad', 'Drinking Water', 'Solar Power']), iso(15));
  insertShelter.run('shl_chennai_tn', 'Chennai Marina NDRF Cyclone Shelter', 'Chennai (Tamil Nadu)', 13.0827, 80.2707, 1800, 420, 'open', JSON.stringify(['Drinking Water', 'Food Kitchen', 'Medical Post']), iso(18));
  insertShelter.run('shl_mumbai_mh', 'Mumbai BKC Elevated Monsoon Relief Center', 'Mumbai (Maharashtra)', 19.0653, 72.868, 2200, 610, 'open', JSON.stringify(['Pumping Gear', 'First Aid', 'Drinking Water']), iso(20));
  insertShelter.run('shl_guwahati_as', 'Guwahati Sarusajai Flood Relief Camp', 'Guwahati (Assam)', 26.1158, 91.7615, 1600, 780, 'open', JSON.stringify(['Rescue Boats', 'Medical Post', 'Hot Meals']), iso(12));
  insertShelter.run('shl_bhubaneswar_od', 'Bhubaneswar Kalinga Cyclone Hub', 'Bhubaneswar (Odisha)', 20.2961, 85.8245, 2000, 350, 'open', JSON.stringify(['Satellite Comms', 'Drinking Water', 'Blankets']), iso(16));

  // 7. Suppliers & 8. Warehouses
  const insertSupplier = db.prepare(
    `INSERT INTO Suppliers (id, organization_id, name, supplier_type, reliability_score, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  insertSupplier.run('sup_sdma', 'org_ndma', 'AP State Disaster Reserve', 'government_reserve', 0.97, 1, iso(1440));
  insertSupplier.run('sup_seva', 'org_seva', 'Seva & RedCross NGO Hub', 'ngo_hub', 0.94, 1, iso(1440));
  insertSupplier.run('sup_medcare', 'org_medcare', 'MedCare Emergency Pharma', 'medical_depot', 0.95, 1, iso(1440));
  insertSupplier.run('sup_kaveri', 'org_kaveri', 'Kaveri Aqua & Ration Suppliers', 'commercial_supplier', 0.91, 1, iso(1440));

  const insertWarehouse = db.prepare(
    `INSERT INTO Warehouses (id, supplier_id, name, region, lat, lng, capacity_units, operational_status, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertWarehouse.run('wh_vja', 'sup_sdma', 'Vijayawada Central Reserve Depot', 'Vijayawada', 16.5193, 80.6305, 25000, 'operational', iso(5));
  insertWarehouse.run('wh_gnt', 'sup_seva', 'Guntur Seva NGO Logistics Hub', 'Guntur', 16.3067, 80.4365, 15000, 'operational', iso(8));
  insertWarehouse.run('wh_mgl', 'sup_medcare', 'Mangalagiri MedCare Depot', 'Mangalagiri', 16.4307, 80.568, 10000, 'operational', iso(6));
  insertWarehouse.run('wh_elr', 'sup_kaveri', 'Eluru Regional Ration Warehouse', 'Eluru', 16.7107, 81.0952, 18000, 'operational', iso(15));
  insertWarehouse.run('wh_del', 'sup_sdma', 'Delhi NCR National NDRF Reserve Depot', 'New Delhi', 28.6139, 77.209, 50000, 'operational', iso(10));
  insertWarehouse.run('wh_bom', 'sup_seva', 'Mumbai Western Coastal Relief Hub', 'Mumbai', 19.076, 72.8777, 32000, 'operational', iso(12));
  insertWarehouse.run('wh_maa', 'sup_medcare', 'Chennai Southern Cyclone Medical Depot', 'Chennai', 13.0827, 80.2707, 28000, 'operational', iso(9));
  insertWarehouse.run('wh_blr', 'sup_medcare', 'Bengaluru Tech & Cold-Chain Logistics Hub', 'Bengaluru', 12.9716, 77.5946, 26000, 'operational', iso(14));
  insertWarehouse.run('wh_gau', 'sup_sdma', 'Guwahati Northeast Flood Reserve', 'Guwahati', 26.1445, 91.7362, 24000, 'operational', iso(11));

  // 9. Inventory
  const insertInv = db.prepare(
    `INSERT INTO Inventory (id, warehouse_id, item_name, category, unit, quantity_available, quantity_reserved, reorder_threshold, expiry_date, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  // Vijayawada Reserve
  insertInv.run('inv_vja_water', 'wh_vja', 'Drinking Water Cans (20L)', 'water', 'cans', 1400, 120, 300, '2027-06-01', iso(5));
  insertInv.run('inv_vja_food', 'wh_vja', 'Ready-to-Eat Meal Kits', 'food', 'kits', 2200, 150, 400, '2027-03-01', iso(5));
  insertInv.run('inv_vja_blankets', 'wh_vja', 'Thermal Emergency Blankets', 'blankets', 'units', 950, 60, 200, null, iso(5));
  insertInv.run('inv_vja_rescue', 'wh_vja', 'Inflatable Life Jackets & Ropes', 'rescue_gear', 'sets', 320, 20, 80, null, iso(5));
  // Guntur Seva NGO
  insertInv.run('inv_gnt_water', 'wh_gnt', 'Purified Water Bottles (Case 24)', 'water', 'cases', 880, 0, 200, '2027-08-01', iso(8));
  insertInv.run('inv_gnt_food', 'wh_gnt', 'Dry Ration Family Packs (5 Day)', 'food', 'packs', 640, 0, 150, '2027-05-01', iso(8));
  insertInv.run('inv_gnt_blankets', 'wh_gnt', 'Tarpaulins & Wool Blankets', 'blankets', 'units', 520, 0, 120, null, iso(8));
  insertInv.run('inv_gnt_power', 'wh_gnt', 'Solar Lanterns & Power Banks', 'power_comms', 'units', 190, 0, 60, null, iso(8));
  // Mangalagiri MedCare
  insertInv.run('inv_mgl_med', 'wh_mgl', 'Essential Trauma & ORS Medicine Packs', 'medicine', 'packs', 750, 40, 180, '2027-04-01', iso(6));
  insertInv.run('inv_mgl_aid', 'wh_mgl', 'Waterproof First-Aid Kits', 'first_aid', 'kits', 460, 30, 120, '2027-09-01', iso(6));
  insertInv.run('inv_mgl_insulin', 'wh_mgl', 'Cold-Chain Insulin & Pediatric Meds', 'medicine', 'kits', 75, 10, 90, '2027-01-15', iso(6)); // Low stock alert!
  // Eluru Kaveri
  insertInv.run('inv_elr_water', 'wh_elr', 'Drinking Water Cans (20L)', 'water', 'cans', 1100, 0, 250, '2027-07-01', iso(15));
  insertInv.run('inv_elr_food', 'wh_elr', 'Ready-to-Eat Meal Kits', 'food', 'kits', 1500, 0, 300, '2027-04-01', iso(15));

  // 10. Emergency Requests
  const insertReq = db.prepare(
    `INSERT INTO EmergencyRequests (
      id, event_id, citizen_user_id, tracking_code, requester_alias, contact_encrypted, region,
      approx_lat, approx_lng, exact_lat_encrypted, exact_lng_encrypted, location_permission,
      people_count, vulnerable_count, description, language, requested_supplies_json,
      photo_url, voice_url, voice_transcript, ai_severity, ai_confidence, verified_severity,
      verified_by, duplicate_of_id, priority_score, status, offline_queued, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertReq.run(
    'req_lanka_1',
    'evt_delta_flood',
    'usr_citizen',
    'SOS-LK-901',
    'Village Elder - Lanka Ward 2',
    encryptSensitive('+91-90000-11101'),
    'Lanka Island Villages',
    16.4625,
    80.7145,
    encryptSensitive('16.46281'),
    encryptSensitive('80.71492'),
    1,
    85,
    18,
    'River water entered 35 homes. Elderly and infants stranded on school roof without clean drinking water or ORS.',
    'te',
    JSON.stringify(['water', 'food', 'medicine', 'rescue_gear']),
    null,
    null,
    'మా ఊరిలో నీరు పెరుగుతోంది, 85 మంది స్కూల్ పైకప్పుపై ఉన్నాము. తాగునీరు, మందులు కావాలి.',
    'critical',
    0.94,
    'critical',
    'usr_responder',
    null,
    96,
    'triaged',
    0,
    iso(42),
    iso(12)
  );

  insertReq.run(
    'req_lanka_dup',
    'evt_delta_flood',
    null,
    'SOS-LK-902',
    'Resident Cluster - Lanka School',
    encryptSensitive('+91-90000-11102'),
    'Lanka Island Villages',
    16.4631,
    80.7152,
    encryptSensitive('16.4631'),
    encryptSensitive('80.7152'),
    1,
    80,
    15,
    'Same school rooftop cluster in Lanka Ward 2 requesting water and rescue boat immediately.',
    'en',
    JSON.stringify(['water', 'rescue_gear']),
    null,
    null,
    null,
    'critical',
    0.89,
    null,
    null,
    'req_lanka_1',
    91,
    'duplicate',
    0,
    iso(38),
    iso(35)
  );

  insertReq.run(
    'req_avanigadda_1',
    'evt_delta_flood',
    null,
    'SOS-AV-903',
    'PHC Nurse - Avanigadda',
    encryptSensitive('+91-90000-22203'),
    'Avanigadda Delta Sector',
    16.096,
    80.864,
    encryptSensitive('16.0962'),
    encryptSensitive('80.8644'),
    1,
    42,
    12,
    'Primary health center cut off by embankment breach. Running out of insulin, first aid kits, and clean water.',
    'en',
    JSON.stringify(['medicine', 'first_aid', 'water']),
    null,
    null,
    null,
    'critical',
    0.92,
    null,
    null,
    null,
    93,
    'submitted',
    0,
    iso(26),
    iso(26)
  );

  insertReq.run(
    'req_kondapalli_1',
    'evt_delta_flood',
    null,
    'SOS-KP-904',
    'Ward Volunteer - Kondapalli',
    encryptSensitive('+91-90000-33304'),
    'Kondapalli Riverbank',
    16.618,
    80.532,
    encryptSensitive('16.6182'),
    encryptSensitive('80.5318'),
    1,
    110,
    22,
    '110 displaced residents evacuated to higher temple grounds; need food packs, blankets, and solar lanterns before nightfall.',
    'hi',
    JSON.stringify(['food', 'blankets', 'power_comms']),
    null,
    null,
    null,
    'high',
    0.87,
    null,
    null,
    null,
    78,
    'triaged',
    0,
    iso(55),
    iso(20)
  );

  insertReq.run(
    'req_tenali_1',
    'evt_delta_flood',
    null,
    'SOS-TN-905',
    'Farmer Coop - Tenali Canal',
    encryptSensitive('+91-90000-44405'),
    'Tenali Canal Lowlands',
    16.244,
    80.641,
    null,
    null,
    0,
    30,
    4,
    'Approach road flooded knee-deep; need drinking water and dry rations for 30 people.',
    'te',
    JSON.stringify(['water', 'food']),
    null,
    null,
    null,
    'medium',
    0.81,
    null,
    null,
    null,
    56,
    'submitted',
    0,
    iso(68),
    iso(68)
  );

  // 11. Vehicles & 12. VehicleLocations
  const insertVehicle = db.prepare(
    `INSERT INTO Vehicles (id, organization_id, call_sign, vehicle_type, capacity_kg, status, driver_alias, current_lat, current_lng, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertVehicle.run('veh_1', 'org_ndma', 'NDRF-TRK-01', 'rescue_truck', 5000, 'available', 'Unit Alpha-1', 16.5193, 80.6305, iso(3));
  insertVehicle.run('veh_2', 'org_ndma', 'RELIEF-BOAT-02', 'boat', 1500, 'available', 'River Team-2', 16.489, 80.662, iso(4));
  insertVehicle.run('veh_3', 'org_medcare', 'MED-AMB-03', 'ambulance', 800, 'available', 'MedEvac-3', 16.4307, 80.568, iso(5));
  insertVehicle.run('veh_4', 'org_seva', 'NGO-VAN-04', 'cargo_van', 2200, 'en_route', 'Seva Driver-4', 16.382, 80.511, iso(2));
  insertVehicle.run('veh_5', 'org_ndma', 'AIR-HELI-05', 'helicopter', 1800, 'available', 'Chopper Garuda', 16.531, 80.796, iso(6));

  const insertVLoc = db.prepare(
    `INSERT INTO VehicleLocations (id, vehicle_id, lat, lng, speed_kmh, heading_deg, is_simulated, recorded_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertVLoc.run('vloc_1', 'veh_1', 16.5193, 80.6305, 0, 90, 1, iso(3));
  insertVLoc.run('vloc_2', 'veh_2', 16.489, 80.662, 18, 120, 1, iso(4));
  insertVLoc.run('vloc_3', 'veh_3', 16.4307, 80.568, 0, 45, 1, iso(5));
  insertVLoc.run('vloc_4', 'veh_4', 16.382, 80.511, 42, 35, 1, iso(2));
  insertVLoc.run('vloc_5', 'veh_5', 16.531, 80.796, 0, 180, 1, iso(6));

  // 13. Delivery Routes (Seeded safe alternative route example)
  const insertRoute = db.prepare(
    `INSERT INTO DeliveryRoutes (id, origin_warehouse_id, destination_region, origin_lat, origin_lng, dest_lat, dest_lng, waypoints_json, distance_km, estimated_minutes, risk_level, verification_status, blocked_segments_json, is_alternative, is_simulated, calculated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertRoute.run(
    'rte_seed_1',
    'wh_gnt',
    'Kondapalli Riverbank',
    16.3067,
    80.4365,
    16.6188,
    80.531,
    JSON.stringify([
      [16.3067, 80.4365],
      [16.4307, 80.568],
      [16.5193, 80.6305],
      [16.6188, 80.531],
    ]),
    44.6,
    58,
    'low',
    'verified_safe',
    JSON.stringify([]),
    0,
    1,
    iso(12)
  );

  // 14. Relief Orders (1 active in-transit order for realistic baseline)
  const insertOrder = db.prepare(
    `INSERT INTO ReliefOrders (id, event_id, request_id, warehouse_id, supplier_id, vehicle_id, route_id, items_json, estimated_people_served, status, ai_recommendation_id, requires_human_approval, approved_by, approved_at, eta_minutes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertOrder.run(
    'ord_seed_1',
    'evt_delta_flood',
    'req_kondapalli_1',
    'wh_gnt',
    'sup_seva',
    'veh_4',
    'rte_seed_1',
    JSON.stringify([
      { category: 'food', itemName: 'Dry Ration Family Packs (5 Day)', quantity: 35, unit: 'packs' },
      { category: 'blankets', itemName: 'Tarpaulins & Wool Blankets', quantity: 110, unit: 'units' },
    ]),
    110,
    'in_transit',
    'act_seed_8',
    1,
    'usr_admin',
    iso(20),
    24,
    iso(25),
    iso(5)
  );

  // 15. Agent Activities (Explainable AI Logs)
  const insertAgent = db.prepare(
    `INSERT INTO AgentActivities (id, agent_name, agent_number, event_id, action_type, recommendation, rationale, data_considered_json, data_freshness, confidence, limitations, requires_human_approval, approval_status, is_simulated, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertAgent.run(
    'act_seed_1',
    'Disaster Intelligence Agent',
    1,
    'evt_delta_flood',
    'early_warning_assessment',
    'Maintain Red Flood Alert for Lanka Island & Avanigadda Delta; pre-stage boat & helicopter assets.',
    'Simulated rainfall 68.4 mm/hr combined with river level 19.4m exceeds danger threshold (18.0m) based on historical delta flood curves.',
    JSON.stringify(['WeatherAlerts:wth_1', 'RiverGauge:19.4m', 'HistoricalDeltaCurve:2020-2024']),
    'Simulated snapshot (2 mins ago)',
    0.92,
    'Based on simulated telemetry; verify local embankment gauge readings before mandatory evacuation.',
    0,
    'not_required',
    1,
    iso(14)
  );
  insertAgent.run(
    'act_seed_2',
    'Emergency Request Agent',
    2,
    'evt_delta_flood',
    'duplicate_detection_and_triage',
    'Clustered SOS-LK-902 as duplicate of SOS-LK-901 (Lanka Ward 2 School) and prioritized SOS-LK-901 (Score 96/100).',
    'Coordinates within 90m radius and identical stranded rooftop description; combined cluster has 18 vulnerable individuals.',
    JSON.stringify(['EmergencyRequests:req_lanka_1,req_lanka_dup', 'ProximityRadius:0.09km']),
    '12 mins ago',
    0.89,
    'AI-estimated severity & duplicate grouping require responder verification if two distinct groups exist nearby.',
    0,
    'not_required',
    1,
    iso(12)
  );
  insertAgent.run(
    'act_seed_8',
    'Central Command Intelligence Agent',
    8,
    'evt_delta_flood',
    'consolidated_dispatch_plan',
    'Approved dispatch of NGO-VAN-04 from Guntur Seva Hub to Kondapalli Riverbank via elevated NH-16/Vijayawada bypass.',
    'Balances rapid shelter coverage for 110 evacuees while preserving Vijayawada reserve stock for critical Lanka Island boat/truck relief.',
    JSON.stringify(['ReliefOrders:ord_seed_1', 'Warehouses:wh_gnt', 'DeliveryRoutes:rte_seed_1']),
    '20 mins ago',
    0.91,
    'Road passability depends on last verified field report; driver must confirm bridge clearance at Vijayawada.',
    1,
    'approved',
    1,
    iso(20)
  );

  // 16. Notifications (Multilingual English, Telugu, Hindi)
  const insertNotif = db.prepare(
    `INSERT INTO Notifications (id, recipient_role, recipient_user_id, channel, language, title, message, sms_payload, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertNotif.run(
    'not_1',
    'citizen',
    'usr_citizen',
    'sms_preview',
    'te',
    'SOS అభ్యర్థన నమోదు చేయబడింది (SOS-LK-901)',
    'మీ SOS అభ్యర్థన SOS-LK-901 స్వీకరించబడింది. సహాయక బృందాలు సమీక్షలో ఉన్నాయి.',
    'RELIEFAI: SOS-LK-901 received. Teams reviewing Lanka Ward 2. Stay on high ground.',
    'sent_simulated',
    iso(35)
  );
  insertNotif.run(
    'not_2',
    'supplier',
    'usr_supplier',
    'in_app',
    'hi',
    'आपातकालीन स्टॉक चेतावनी: इंसुलिन कम है',
    'मंगलगिरी डिपो में कोल्ड-चेन इंसुलिन स्टॉक 75 किट (न्यूनतम सीमा 90) से नीचे है।',
    'RELIEFAI: Mangalagiri depot insulin stock low (75/90). Prepare replenishment.',
    'sent_simulated',
    iso(18)
  );
  insertNotif.run(
    'not_3',
    'admin',
    'usr_admin',
    'broadcast',
    'en',
    'Flood Alert Escalated: Krishna-Guntur Delta',
    '[SIMULATED] Disaster Intelligence Agent escalated Lanka & Avanigadda zones to Critical.',
    'RELIEFAI ALERT: Krishna Delta Critical Flood Watch. Check Command Center.',
    'sent_simulated',
    iso(14)
  );

  // 17. Audit Logs
  const insertAudit = db.prepare(
    `INSERT INTO AuditLogs (id, actor_user_id, actor_role, action, target_type, target_id, details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertAudit.run('aud_1', 'usr_responder', 'responder', 'VERIFY_SOS_SEVERITY', 'EmergencyRequest', 'req_lanka_1', JSON.stringify({ aiSeverity: 'critical', verifiedSeverity: 'critical' }), iso(12));
  insertAudit.run('aud_2', 'usr_admin', 'admin', 'APPROVE_RELIEF_ORDER', 'ReliefOrder', 'ord_seed_1', JSON.stringify({ vehicleId: 'veh_4', warehouseId: 'wh_gnt' }), iso(20));

  // 18. Simulation Scenarios
  const insertSim = db.prepare(
    `INSERT INTO SimulationScenarios (id, name, scenario_type, parameters_json, strategy, result_summary_json, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertSim.run(
    'sim_baseline',
    'Baseline Krishna Delta Flood Response',
    'baseline_flood',
    JSON.stringify({ rainfallMmHr: 68.4, blockedRoads: ['Prakasam Causeway'], sosSurgeCount: 0 }),
    'priority_first',
    JSON.stringify({ avgEtaMinutes: 36, fulfilledRatePct: 82, estimatedPeopleReached: 237, note: 'Simulated projection only' }),
    'usr_admin',
    iso(30)
  );
}
