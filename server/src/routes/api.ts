import { Router, Request, Response } from 'express';
import { DatabaseSync } from 'node:sqlite';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import {
  encryptSensitive,
  hashPassword,
  newId,
  signToken,
  verifyPassword,
} from '../services/crypto.js';
import {
  AuthedRequest,
  optionalAuth,
  recordAuditLog,
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import { wsHub } from '../services/wsHub.js';
import {
  AllocationStrategy,
  classifySosText,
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

const uploadDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 10);
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = /^(image\/(jpeg|png|webp|gif)|audio\/(webm|ogg|mpeg|mp4|wav)|video\/webm)$/;
    if (allowed.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Only safe image/audio uploads are permitted.'));
    }
  },
});

const runtimeConfig = {
  useLiveExternalApis: process.env.ENABLE_LIVE_EXTERNAL_APIS === 'true',
};

export function createApiRouter(db: DatabaseSync): Router {
  const router = Router();

  // Health & Config
  router.get('/health', (_req: Request, res: Response) => {
    const eventCount = (db.prepare('SELECT COUNT(*) as c FROM EmergencyEvents').get() as { c: number }).c;
    res.json({
      status: 'ok',
      platform: 'RELIEFAI',
      mode: runtimeConfig.useLiveExternalApis ? 'hybrid_live_external' : 'demonstration_simulated',
      useLiveExternalApis: runtimeConfig.useLiveExternalApis,
      database: 'sqlite_connected',
      eventsCount: eventCount,
      timestamp: new Date().toISOString(),
    });
  });

  // Authentication
  router.post('/auth/login', (req: Request, res: Response) => {
    const schema = z.object({
      email: z.string().trim().toLowerCase().email('Please enter a valid email address.'),
      password: z.string().min(4, 'Password must be at least 4 characters.'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Valid email and password are required.' });
      return;
    }

    const user = db
      .prepare('SELECT * FROM Users WHERE email = ?')
      .get(parsed.data.email) as
      | {
          id: string;
          name: string;
          email: string;
          password_hash: string;
          role: 'admin' | 'responder' | 'supplier' | 'ngo' | 'citizen';
          organization_id: string | null;
          language_pref: string;
        }
      | undefined;

    if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password. Please check your credentials and try again.' });
      return;
    }

    db.prepare('UPDATE Users SET last_login_at = ? WHERE id = ?').run(new Date().toISOString(), user.id);
    recordAuditLog(db, user.id, user.role, 'USER_LOGIN', 'User', user.id, { email: user.email });

    const token = signToken({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      organizationId: user.organization_id,
    });

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        organizationId: user.organization_id,
        languagePref: user.language_pref,
      },
    });
  });

  router.post('/auth/register', (req: Request, res: Response) => {
    const schema = z.object({
      name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(100),
      email: z.string().trim().toLowerCase().email('Please enter a valid email address.'),
      password: z.string().min(6, 'Password must be at least 6 characters.'),
      role: z.enum(['citizen', 'supplier', 'ngo']).default('citizen'),
      languagePref: z.enum(['en', 'te', 'hi']).default('en'),
      organizationName: z.string().trim().optional(),
      region: z.string().trim().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.', details: parsed.error.flatten() });
      return;
    }

    const existing = db.prepare('SELECT id FROM Users WHERE email = ?').get(parsed.data.email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in instead.' });
      return;
    }

    const nowIso = new Date().toISOString();
    let orgId: string | null = null;
    if ((parsed.data.role === 'supplier' || parsed.data.role === 'ngo') && parsed.data.organizationName) {
      orgId = newId('org');
      db.prepare(
        `INSERT INTO Organizations (id, name, type, contact_email, region, verified, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)`
      ).run(
        orgId,
        parsed.data.organizationName,
        parsed.data.role === 'ngo' ? 'ngo' : 'supplier',
        parsed.data.email,
        parsed.data.region || 'Krishna-Guntur Delta',
        nowIso
      );
    }

    const userId = newId('usr');
    db.prepare(
      `INSERT INTO Users (id, name, email, password_hash, role, organization_id, language_pref, created_at, last_login_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      userId,
      parsed.data.name,
      parsed.data.email,
      hashPassword(parsed.data.password),
      parsed.data.role,
      orgId,
      parsed.data.languagePref,
      nowIso,
      nowIso
    );

    recordAuditLog(db, userId, parsed.data.role, 'USER_REGISTER', 'User', userId, { role: parsed.data.role });

    const token = signToken({
      sub: userId,
      email: parsed.data.email,
      name: parsed.data.name,
      role: parsed.data.role,
      organizationId: orgId,
    });

    res.status(201).json({
      token,
      user: {
        id: userId,
        name: parsed.data.name,
        email: parsed.data.email,
        role: parsed.data.role,
        organizationId: orgId,
        languagePref: parsed.data.languagePref,
      },
    });
  });

  router.get('/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const dbUser = db
      .prepare('SELECT id, name, email, role, organization_id, language_pref FROM Users WHERE id = ?')
      .get(req.user!.sub) as
      | {
          id: string;
          name: string;
          email: string;
          role: 'admin' | 'responder' | 'supplier' | 'ngo' | 'citizen';
          organization_id: string | null;
          language_pref: string;
        }
      | undefined;

    if (!dbUser) {
      res.status(401).json({ error: 'User session is no longer valid.' });
      return;
    }

    res.json({
      user: {
        id: dbUser.id,
        name: dbUser.name,
        email: dbUser.email,
        role: dbUser.role,
        organizationId: dbUser.organization_id,
        languagePref: dbUser.language_pref,
      },
    });
  });

  router.post('/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    recordAuditLog(db, req.user!.sub, req.user!.role, 'USER_LOGOUT', 'User', req.user!.sub, {
      email: req.user!.email,
    });
    res.json({ ok: true });
  });

  // Overview & Public Disaster Map Data (Privacy-safe)
  router.get('/overview', optionalAuth, (_req: AuthedRequest, res: Response) => {
    const activeEmergencies = (db.prepare("SELECT COUNT(*) as c FROM EmergencyEvents WHERE status IN ('active','monitoring')").get() as { c: number }).c;
    const criticalSosRequests = (db.prepare("SELECT COUNT(*) as c FROM EmergencyRequests WHERE status NOT IN ('fulfilled','duplicate','cancelled') AND COALESCE(verified_severity, ai_severity) = 'critical'").get() as { c: number }).c;
    const availableSupplies = (db.prepare('SELECT COALESCE(SUM(quantity_available - quantity_reserved), 0) as c FROM Inventory').get() as { c: number }).c;
    const activeReliefVehicles = (db.prepare("SELECT COUNT(*) as c FROM Vehicles WHERE status IN ('available','assigned','en_route')").get() as { c: number }).c;
    const pendingDeliveries = (db.prepare("SELECT COUNT(*) as c FROM ReliefOrders WHERE status IN ('proposed','approved','supplier_accepted','dispatched','in_transit','delayed')").get() as { c: number }).c;
    const completedDeliveries = (db.prepare("SELECT COUNT(*) as c FROM ReliefOrders WHERE status = 'delivered'").get() as { c: number }).c;
    const affectedRegions = (db.prepare('SELECT COUNT(DISTINCT region) as c FROM DisasterZones JOIN EmergencyEvents ON DisasterZones.event_id = EmergencyEvents.id').get() as { c: number }).c || 4;
    const estimatedPeopleRequiringAssistance = (db.prepare("SELECT COALESCE(SUM(people_count), 0) as c FROM EmergencyRequests WHERE status NOT IN ('fulfilled','duplicate','cancelled')").get() as { c: number }).c;

    const events = db.prepare('SELECT * FROM EmergencyEvents ORDER BY started_at DESC').all();
    const zones = db.prepare('SELECT * FROM DisasterZones ORDER BY observed_at DESC').all();
    const weatherAlerts = db.prepare('SELECT * FROM WeatherAlerts ORDER BY issued_at DESC LIMIT 10').all();
    const shelters = db.prepare('SELECT * FROM Shelters ORDER BY name ASC').all();
    const routes = db.prepare('SELECT * FROM DeliveryRoutes ORDER BY calculated_at DESC LIMIT 10').all();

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
      events,
      zones,
      weatherAlerts,
      shelters,
      routes,
    });
  });

  // Emergency SOS Requests
  router.get('/sos', optionalAuth, (req: AuthedRequest, res: Response) => {
    const isPrivileged = req.user && ['admin', 'responder'].includes(req.user.role);
    const rows = db
      .prepare('SELECT * FROM EmergencyRequests ORDER BY priority_score DESC, created_at DESC')
      .all() as Array<Record<string, unknown>>;

    // Privacy guard: mask exact personal identifiers for unprivileged callers
    const sanitized = rows.map((r) => ({
      id: r.id,
      event_id: r.event_id,
      tracking_code: r.tracking_code,
      requester_alias: isPrivileged ? r.requester_alias : `Citizen Request (${r.tracking_code})`,
      region: r.region,
      approx_lat: r.approx_lat,
      approx_lng: r.approx_lng,
      location_permission: Boolean(r.location_permission),
      people_count: r.people_count,
      vulnerable_count: r.vulnerable_count,
      description: isPrivileged || req.user?.sub === r.citizen_user_id ? r.description : 'Emergency request logged (details restricted to responders)',
      language: r.language,
      requested_supplies: JSON.parse((r.requested_supplies_json as string) || '[]'),
      photo_url: isPrivileged || req.user?.sub === r.citizen_user_id ? r.photo_url : null,
      voice_url: isPrivileged || req.user?.sub === r.citizen_user_id ? r.voice_url : null,
      voice_transcript: isPrivileged || req.user?.sub === r.citizen_user_id ? r.voice_transcript : null,
      ai_severity: r.ai_severity,
      ai_confidence: r.ai_confidence,
      verified_severity: r.verified_severity,
      verified_by: r.verified_by,
      duplicate_of_id: r.duplicate_of_id,
      priority_score: r.priority_score,
      status: r.status,
      offline_queued: Boolean(r.offline_queued),
      created_at: r.created_at,
      updated_at: r.updated_at,
    }));

    res.json({ requests: sanitized });
  });

  router.get('/sos/track/:trackingCode', (req: Request, res: Response) => {
    const code = String(req.params.trackingCode || '').trim().toUpperCase();
    const row = db
      .prepare('SELECT id, tracking_code, region, people_count, requested_supplies_json, ai_severity, verified_severity, status, created_at, updated_at FROM EmergencyRequests WHERE UPPER(tracking_code) = ?')
      .get(code) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: `No SOS request found with tracking code ${code}.` });
      return;
    }

    const order = db
      .prepare('SELECT id, status, eta_minutes, updated_at FROM ReliefOrders WHERE request_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(row.id as string);

    res.json({
      request: {
        ...row,
        requested_supplies: JSON.parse((row.requested_supplies_json as string) || '[]'),
      },
      order: order || null,
    });
  });

  router.post(
    '/sos',
    optionalAuth,
    upload.fields([
      { name: 'photo', maxCount: 1 },
      { name: 'voice', maxCount: 1 },
    ]),
    (req: AuthedRequest, res: Response) => {
      try {
        const body = req.body as Record<string, string>;
        const description = (body.description || '').trim();
        const region = (body.region || 'Lanka Island Villages').trim();
        if (!description || description.length < 4) {
          res.status(400).json({ error: 'Please describe the emergency situation (at least 4 characters).' });
          return;
        }

        const peopleCount = Math.max(1, Math.min(5000, Number(body.peopleCount) || 1));
        const vulnerableCount = Math.max(0, Math.min(peopleCount, Number(body.vulnerableCount) || 0));
        const locationPermission = body.locationPermission === 'true' || body.locationPermission === '1';
        const rawLat = Number(body.lat) || 16.462;
        const rawLng = Number(body.lng) || 80.715;

        // Round public approximate location to ~1km precision to protect citizen privacy
        const approxLat = Math.round(rawLat * 100) / 100;
        const approxLng = Math.round(rawLng * 100) / 100;

        let requestedSupplies: string[] = [];
        if (body.requestedSupplies) {
          try {
            requestedSupplies = JSON.parse(body.requestedSupplies);
          } catch {
            requestedSupplies = body.requestedSupplies.split(',').map((s) => s.trim()).filter(Boolean);
          }
        }

        const aiAnalysis = classifySosText(`${description} ${body.voiceTranscript || ''}`, peopleCount, vulnerableCount);
        const mergedSupplies = Array.from(new Set([...requestedSupplies, ...aiAnalysis.supplies]));

        const files = req.files as Record<string, Express.Multer.File[]> | undefined;
        const photoUrl = files?.photo?.[0] ? `/uploads/${files.photo[0].filename}` : null;
        const voiceUrl = files?.voice?.[0] ? `/uploads/${files.voice[0].filename}` : null;

        const id = newId('req');
        const trackingCode = `SOS-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
        const nowIso = new Date().toISOString();

        db.prepare(
          `INSERT INTO EmergencyRequests (
            id, event_id, citizen_user_id, tracking_code, requester_alias, contact_encrypted, region,
            approx_lat, approx_lng, exact_lat_encrypted, exact_lng_encrypted, location_permission,
            people_count, vulnerable_count, description, language, requested_supplies_json,
            photo_url, voice_url, voice_transcript, ai_severity, ai_confidence, verified_severity,
            verified_by, duplicate_of_id, priority_score, status, offline_queued, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, 'submitted', ?, ?, ?)`
        ).run(
          id,
          body.eventId || 'evt_delta_flood',
          req.user?.sub || null,
          trackingCode,
          (body.requesterAlias || 'Citizen Reporter').slice(0, 60),
          body.contactPhone ? encryptSensitive(body.contactPhone) : null,
          region,
          approxLat,
          approxLng,
          locationPermission ? encryptSensitive(String(rawLat)) : null,
          locationPermission ? encryptSensitive(String(rawLng)) : null,
          locationPermission ? 1 : 0,
          peopleCount,
          vulnerableCount,
          description,
          body.language || 'en',
          JSON.stringify(mergedSupplies),
          photoUrl,
          voiceUrl,
          body.voiceTranscript || null,
          aiAnalysis.aiSeverity,
          aiAnalysis.confidence,
          aiAnalysis.priorityScore,
          body.offlineQueued === 'true' ? 1 : 0,
          nowIso,
          nowIso
        );

        // Immediately run Agent 2 triage check
        runEmergencyRequestAgent(db, body.eventId || 'evt_delta_flood');
        wsHub.broadcast('sos_created', { id, trackingCode, region, aiSeverity: aiAnalysis.aiSeverity });

        res.status(201).json({
          id,
          trackingCode,
          aiSeverity: aiAnalysis.aiSeverity,
          aiSeverityNote: 'AI-estimated severity (unverified until reviewed by an authorized responder)',
          priorityScore: aiAnalysis.priorityScore,
          requestedSupplies: mergedSupplies,
          status: 'triaged',
        });
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
      }
    }
  );

  // Responder Verification / Override of AI SOS Severity
  router.patch(
    '/sos/:id/verify',
    requireAuth,
    requireRole('admin', 'responder'),
    (req: AuthedRequest, res: Response) => {
      const schema = z.object({
        verifiedSeverity: z.enum(['critical', 'high', 'medium', 'low']).optional(),
        status: z.enum(['submitted', 'triaged', 'allocated', 'dispatched', 'fulfilled', 'duplicate', 'cancelled']).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid verification payload.' });
        return;
      }

      const id = String(req.params.id);
      const existing = db.prepare('SELECT * FROM EmergencyRequests WHERE id = ?').get(id) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'SOS request not found.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const newSeverity = parsed.data.verifiedSeverity ?? (existing.verified_severity as string | null);
      const newStatus = parsed.data.status ?? (existing.status as string);
      const priorityBoost = newSeverity === 'critical' ? 95 : newSeverity === 'high' ? 78 : newSeverity === 'medium' ? 55 : 30;

      db.prepare(
        `UPDATE EmergencyRequests SET verified_severity = ?, verified_by = ?, status = ?, priority_score = ?, updated_at = ? WHERE id = ?`
      ).run(newSeverity, req.user!.sub, newStatus, priorityBoost, nowIso, id);

      recordAuditLog(db, req.user!.sub, req.user!.role, 'VERIFY_OVERRIDE_SOS', 'EmergencyRequest', id, {
        previousAiSeverity: existing.ai_severity,
        verifiedSeverity: newSeverity,
        status: newStatus,
      });

      wsHub.broadcast('sos_updated', { id, verifiedSeverity: newSeverity, status: newStatus });
      res.json({ ok: true, id, verifiedSeverity: newSeverity, status: newStatus });
    }
  );

  // Inventory & Suppliers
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

  router.post(
    '/inventory',
    requireAuth,
    requireRole('admin', 'supplier', 'ngo'),
    (req: AuthedRequest, res: Response) => {
      const schema = z.object({
        warehouseId: z.string(),
        itemName: z.string().min(2),
        category: z.enum(['water', 'food', 'medicine', 'first_aid', 'blankets', 'rescue_gear', 'power_comms']),
        unit: z.string().min(1),
        quantityAvailable: z.number().int().min(0),
        reorderThreshold: z.number().int().min(0).default(100),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid inventory payload.', details: parsed.error.flatten() });
        return;
      }

      const id = newId('inv');
      const nowIso = new Date().toISOString();
      db.prepare(
        `INSERT INTO Inventory (id, warehouse_id, item_name, category, unit, quantity_available, quantity_reserved, reorder_threshold, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
      ).run(
        id,
        parsed.data.warehouseId,
        parsed.data.itemName,
        parsed.data.category,
        parsed.data.unit,
        parsed.data.quantityAvailable,
        parsed.data.reorderThreshold,
        nowIso
      );

      recordAuditLog(db, req.user!.sub, req.user!.role, 'ADD_INVENTORY', 'Inventory', id, parsed.data);
      wsHub.broadcast('inventory_updated', { id });
      res.status(201).json({ id, ...parsed.data });
    }
  );

  router.patch(
    '/inventory/:id',
    requireAuth,
    requireRole('admin', 'supplier', 'ngo'),
    (req: AuthedRequest, res: Response) => {
      const schema = z.object({
        quantityAvailable: z.number().int().min(0),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'quantityAvailable must be a non-negative integer.' });
        return;
      }

      const id = String(req.params.id);
      const nowIso = new Date().toISOString();
      db.prepare('UPDATE Inventory SET quantity_available = ?, updated_at = ? WHERE id = ?').run(
        parsed.data.quantityAvailable,
        nowIso,
        id
      );

      recordAuditLog(db, req.user!.sub, req.user!.role, 'UPDATE_INVENTORY', 'Inventory', id, parsed.data);
      wsHub.broadcast('inventory_updated', { id, quantityAvailable: parsed.data.quantityAvailable });
      res.json({ ok: true, id, quantityAvailable: parsed.data.quantityAvailable });
    }
  );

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

  router.post(
    '/suppliers/register',
    requireAuth,
    requireRole('admin', 'supplier', 'ngo'),
    (req: AuthedRequest, res: Response) => {
      const schema = z.object({
        organizationName: z.string().min(2),
        orgType: z.enum(['ngo', 'supplier', 'hospital', 'transport']),
        supplierType: z.enum(['commercial_supplier', 'ngo_hub', 'medical_depot', 'government_reserve']),
        warehouseName: z.string().min(2),
        region: z.string().min(2),
        lat: z.number(),
        lng: z.number(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid organization/warehouse registration data.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const orgId = newId('org');
      const supId = newId('sup');
      const whId = newId('wh');

      db.prepare(
        `INSERT INTO Organizations (id, name, type, contact_email, region, verified, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)`
      ).run(orgId, parsed.data.organizationName, parsed.data.orgType, req.user!.email, parsed.data.region, nowIso);

      db.prepare(
        `INSERT INTO Suppliers (id, organization_id, name, supplier_type, reliability_score, active, created_at)
         VALUES (?, ?, ?, ?, 0.92, 1, ?)`
      ).run(supId, orgId, parsed.data.organizationName, parsed.data.supplierType, nowIso);

      db.prepare(
        `INSERT INTO Warehouses (id, supplier_id, name, region, lat, lng, capacity_units, operational_status, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 12000, 'operational', ?)`
      ).run(whId, supId, parsed.data.warehouseName, parsed.data.region, parsed.data.lat, parsed.data.lng, nowIso);

      recordAuditLog(db, req.user!.sub, req.user!.role, 'REGISTER_SUPPLIER_WAREHOUSE', 'Warehouse', whId, parsed.data);
      res.status(201).json({ orgId, supplierId: supId, warehouseId: whId });
    }
  );

  // Relief Orders & Human-in-the-Loop Approvals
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
        items: JSON.parse((o.items_json as string) || '[]'),
        waypoints: o.waypoints_json ? JSON.parse(o.waypoints_json as string) : [],
      })),
    });
  });

  // HITL Gate: Administrator / Responder approves proposed order
  router.post(
    '/orders/:id/approve',
    requireAuth,
    requireRole('admin', 'responder'),
    (req: AuthedRequest, res: Response) => {
      const order = db.prepare('SELECT * FROM ReliefOrders WHERE id = ?').get(String(req.params.id)) as
        | { id: string; request_id: string; vehicle_id: string | null; status: string }
        | undefined;
      if (!order) {
        res.status(404).json({ error: 'Relief order not found.' });
        return;
      }

      const nowIso = new Date().toISOString();
      db.prepare(
        `UPDATE ReliefOrders SET status = 'dispatched', approved_by = ?, approved_at = ?, updated_at = ? WHERE id = ?`
      ).run(req.user!.sub, nowIso, nowIso, order.id);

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
    }
  );

  router.post(
    '/orders/:id/reject',
    requireAuth,
    requireRole('admin', 'responder'),
    (req: AuthedRequest, res: Response) => {
      const order = db.prepare('SELECT * FROM ReliefOrders WHERE id = ?').get(String(req.params.id)) as
        | { id: string; request_id: string; items_json: string; status: string }
        | undefined;
      if (!order) {
        res.status(404).json({ error: 'Relief order not found.' });
        return;
      }

      const nowIso = new Date().toISOString();
      // Release reserved inventory safely
      const items = JSON.parse(order.items_json || '[]') as Array<{ inventoryId?: string; quantity: number }>;
      for (const item of items) {
        if (item.inventoryId) {
          db.prepare(
            `UPDATE Inventory SET quantity_reserved = MAX(0, quantity_reserved - ?), updated_at = ? WHERE id = ?`
          ).run(item.quantity, nowIso, item.inventoryId);
        }
      }

      db.prepare(`UPDATE ReliefOrders SET status = 'rejected', updated_at = ? WHERE id = ?`).run(nowIso, order.id);
      db.prepare(`UPDATE EmergencyRequests SET status = 'triaged', updated_at = ? WHERE id = ?`).run(nowIso, order.request_id);

      recordAuditLog(db, req.user!.sub, req.user!.role, 'REJECT_RELIEF_ORDER', 'ReliefOrder', order.id, {
        reason: (req.body as { reason?: string })?.reason || 'Commander rejected proposed order',
      });

      wsHub.broadcast('order_updated', { id: order.id, status: 'rejected' });
      res.json({ ok: true, id: order.id, status: 'rejected' });
    }
  );

  router.post(
    '/orders/:id/supplier-action',
    requireAuth,
    requireRole('admin', 'supplier', 'ngo'),
    (req: AuthedRequest, res: Response) => {
      const schema = z.object({ action: z.enum(['accept', 'reject', 'in_transit', 'delivered']) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid supplier action.' });
        return;
      }

      const order = db.prepare('SELECT * FROM ReliefOrders WHERE id = ?').get(String(req.params.id)) as
        | { id: string; request_id: string; vehicle_id: string | null; items_json: string; status: string }
        | undefined;
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const statusMap: Record<string, string> = {
        accept: 'supplier_accepted',
        reject: 'supplier_rejected',
        in_transit: 'in_transit',
        delivered: 'delivered',
      };
      const newStatus = statusMap[parsed.data.action];

      db.prepare('UPDATE ReliefOrders SET status = ?, updated_at = ? WHERE id = ?').run(newStatus, nowIso, order.id);

      if (parsed.data.action === 'delivered') {
        const items = JSON.parse(order.items_json || '[]') as Array<{ inventoryId?: string; quantity: number }>;
        for (const item of items) {
          if (item.inventoryId) {
            db.prepare(
              `UPDATE Inventory SET quantity_available = MAX(0, quantity_available - ?), quantity_reserved = MAX(0, quantity_reserved - ?), updated_at = ? WHERE id = ?`
            ).run(item.quantity, item.quantity, nowIso, item.inventoryId);
          }
        }
        db.prepare(`UPDATE EmergencyRequests SET status = 'fulfilled', updated_at = ? WHERE id = ?`).run(nowIso, order.request_id);
        if (order.vehicle_id) {
          db.prepare(`UPDATE Vehicles SET status = 'available', updated_at = ? WHERE id = ?`).run(nowIso, order.vehicle_id);
        }
      }

      recordAuditLog(db, req.user!.sub, req.user!.role, `SUPPLIER_ORDER_${parsed.data.action.toUpperCase()}`, 'ReliefOrder', order.id, { newStatus });
      wsHub.broadcast('order_updated', { id: order.id, status: newStatus });
      res.json({ ok: true, id: order.id, status: newStatus });
    }
  );

  // Fleet & Vehicles
  router.get('/vehicles', (_req: Request, res: Response) => {
    const vehicles = db.prepare('SELECT * FROM Vehicles ORDER BY call_sign ASC').all();
    res.json({ vehicles });
  });

  router.post(
    '/vehicles/:id/status',
    requireAuth,
    requireRole('admin', 'responder'),
    (req: AuthedRequest, res: Response) => {
      const schema = z.object({
        status: z.enum(['available', 'assigned', 'en_route', 'delayed', 'breakdown', 'maintenance']),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid vehicle status.' });
        return;
      }

      const id = String(req.params.id);
      const nowIso = new Date().toISOString();
      db.prepare('UPDATE Vehicles SET status = ?, updated_at = ? WHERE id = ?').run(parsed.data.status, nowIso, id);
      recordAuditLog(db, req.user!.sub, req.user!.role, 'UPDATE_VEHICLE_STATUS', 'Vehicle', id, parsed.data);
      const fleetResult = runFleetCoordinationAgent(db);
      wsHub.broadcast('vehicle_updated', { id, status: parsed.data.status });
      res.json({ ok: true, status: parsed.data.status, agentRecommendation: fleetResult.activity.recommendation });
    }
  );

  // Dynamic Route Optimization
  router.post('/routes/calculate', async (req: Request, res: Response) => {
    const schema = z.object({
      originWarehouseId: z.string().default('wh_vja'),
      destinationRegion: z.string().default('Lanka Island Villages'),
      destLat: z.number().default(16.462),
      destLng: z.number().default(80.715),
      blockedSegments: z.array(z.string()).default(['Lanka Low-Level River Road', 'Puligadda-Avanigadda Bridge']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid route parameters.' });
      return;
    }

    const wh = db.prepare('SELECT * FROM Warehouses WHERE id = ?').get(parsed.data.originWarehouseId) as
      | { id: string; name: string; lat: number; lng: number }
      | undefined;

    const routeRes = await fetchRoutingAdapter({
      originLat: wh?.lat ?? 16.5193,
      originLng: wh?.lng ?? 80.6305,
      destLat: parsed.data.destLat,
      destLng: parsed.data.destLng,
      blockedEdgeNames: parsed.data.blockedSegments,
      useLive: runtimeConfig.useLiveExternalApis,
    });

    const routeId = newId('rte');
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO DeliveryRoutes (
        id, origin_warehouse_id, destination_region, origin_lat, origin_lng, dest_lat, dest_lng,
        waypoints_json, distance_km, estimated_minutes, risk_level, verification_status,
        blocked_segments_json, is_alternative, is_simulated, calculated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      routeId,
      wh?.id ?? null,
      parsed.data.destinationRegion,
      wh?.lat ?? 16.5193,
      wh?.lng ?? 80.6305,
      parsed.data.destLat,
      parsed.data.destLng,
      JSON.stringify(routeRes.waypoints),
      routeRes.distanceKm,
      routeRes.estimatedMinutes,
      routeRes.riskLevel,
      routeRes.verificationStatus,
      JSON.stringify(routeRes.blockedSegments),
      routeRes.isAlternative ? 1 : 0,
      routeRes.isSimulated ? 1 : 0,
      nowIso
    );

    res.json({ routeId, ...routeRes });
  });

  // Multi-Agent Command Center
  router.get('/agents/activities', (_req: Request, res: Response) => {
    const rows = db.prepare('SELECT * FROM AgentActivities ORDER BY created_at DESC LIMIT 60').all() as Array<Record<string, unknown>>;
    res.json({
      activities: rows.map((r) => ({
        id: r.id,
        agentName: r.agent_name,
        agentNumber: r.agent_number,
        eventId: r.event_id,
        actionType: r.action_type,
        recommendation: r.recommendation,
        rationale: r.rationale,
        dataConsidered: JSON.parse((r.data_considered_json as string) || '[]'),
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

  router.post(
    '/agents/orchestrate',
    requireAuth,
    requireRole('admin', 'responder'),
    async (req: AuthedRequest, res: Response) => {
      const body = req.body as { strategy?: AllocationStrategy; blockedSegments?: string[] };
      const result = await runCentralCommandOrchestration(db, {
        strategy: body.strategy || 'priority_first',
        blockedSegments: body.blockedSegments,
        useLiveWeather: runtimeConfig.useLiveExternalApis,
      });
      recordAuditLog(db, req.user!.sub, req.user!.role, 'RUN_8_AGENT_ORCHESTRATION', 'MultiAgentSystem', 'evt_delta_flood', result.summary);
      res.json(result);
    }
  );

  router.post(
    '/agents/run/:agentNumber',
    requireAuth,
    requireRole('admin', 'responder'),
    async (req: AuthedRequest, res: Response) => {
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
    }
  );

  router.post(
    '/agents/activities/:id/decision',
    requireAuth,
    requireRole('admin', 'responder'),
    (req: AuthedRequest, res: Response) => {
      const schema = z.object({ decision: z.enum(['approved', 'overridden', 'rejected']) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid decision.' });
        return;
      }
      const id = String(req.params.id);
      db.prepare('UPDATE AgentActivities SET approval_status = ? WHERE id = ?').run(parsed.data.decision, id);
      recordAuditLog(db, req.user!.sub, req.user!.role, 'AGENT_RECOMMENDATION_DECISION', 'AgentActivity', id, parsed.data);
      res.json({ ok: true, id, approvalStatus: parsed.data.decision });
    }
  );

  // Disaster Digital Twin & Strategy Comparison
  router.post(
    '/simulation/run',
    requireAuth,
    requireRole('admin', 'responder'),
    async (req: AuthedRequest, res: Response) => {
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
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid simulation parameters.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const { scenarioType, strategy, applyToLiveDemoState } = parsed.data;
      let agentEffects: string[] = [];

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
          for (let k = 1; k <= 3; k++) {
            const id = newId('req');
            const code = `SOS-SIM-${Math.floor(100 + Math.random() * 899)}`;
            db.prepare(
              `INSERT INTO EmergencyRequests (
                id, event_id, tracking_code, requester_alias, region, approx_lat, approx_lng,
                people_count, vulnerable_count, description, language, requested_supplies_json,
                ai_severity, ai_confidence, priority_score, status, created_at, updated_at
              ) VALUES (?, 'evt_delta_flood', ?, ?, ?, ?, ?, ?, ?, ?, 'en', ?, 'critical', 0.91, 94, 'submitted', ?, ?)`
            ).run(
              id,
              code,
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

      // Compare all 3 strategies using dry-run projection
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
    }
  );

  // 10-Step Reproducible Hackathon Flood Demonstration
  router.post(
    '/demo/step/:step',
    requireAuth,
    requireRole('admin', 'responder'),
    async (req: AuthedRequest, res: Response) => {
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
            const items = JSON.parse(ord.items_json || '[]') as Array<{ inventoryId?: string; quantity: number }>;
            for (const item of items) {
              if (item.inventoryId) {
                db.prepare(
                  `UPDATE Inventory SET quantity_available = MAX(0, quantity_available - ?), quantity_reserved = MAX(0, quantity_reserved - ?), updated_at = ? WHERE id = ?`
                ).run(item.quantity, item.quantity, nowIso, item.inventoryId);
              }
            }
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
    }
  );

  router.post(
    '/demo/reset',
    requireAuth,
    requireRole('admin', 'responder'),
    (req: AuthedRequest, res: Response) => {
      seedDatabase(db, true);
      recordAuditLog(db, req.user!.sub, req.user!.role, 'RESET_DEMO_SCENARIO', 'System', 'seed', {});
      wsHub.broadcast('system_reset', { resetBy: req.user!.name });
      res.json({ ok: true, message: 'Demonstration scenario reset to initial Krishna Delta Flood baseline.' });
    }
  );

  // Notifications Center
  router.get('/notifications', (_req: Request, res: Response) => {
    const notifications = db.prepare('SELECT * FROM Notifications ORDER BY created_at DESC LIMIT 50').all();
    res.json({ notifications });
  });

  router.post(
    '/notifications',
    requireAuth,
    requireRole('admin', 'responder'),
    (req: AuthedRequest, res: Response) => {
      const schema = z.object({
        title: z.string().min(2),
        message: z.string().min(2),
        language: z.enum(['en', 'te', 'hi']).default('en'),
        recipientRole: z.string().default('all'),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid notification payload.' });
        return;
      }
      const out = runCommunicationAgent(db, { customMessage: parsed.data });
      recordAuditLog(db, req.user!.sub, req.user!.role, 'SEND_NOTIFICATION', 'Notification', out.activity.id, parsed.data);
      res.status(201).json(out);
    }
  );

  // Analytics & Impact Reports
  router.get('/analytics', (_req: Request, res: Response) => {
    const totalRequests = (db.prepare("SELECT COUNT(*) as c FROM EmergencyRequests WHERE status != 'duplicate'").get() as { c: number }).c;
    const fulfilledRequests = (db.prepare("SELECT COUNT(*) as c FROM EmergencyRequests WHERE status = 'fulfilled'").get() as { c: number }).c;
    const unfulfilledRequests = Math.max(0, totalRequests - fulfilledRequests);

    const totalOrders = (db.prepare('SELECT COUNT(*) as c FROM ReliefOrders').get() as { c: number }).c;
    const deliveredOrders = (db.prepare("SELECT COUNT(*) as c FROM ReliefOrders WHERE status = 'delivered'").get() as { c: number }).c;
    const avgEta = Math.round(
      (db.prepare('SELECT COALESCE(AVG(eta_minutes), 34) as avg_eta FROM ReliefOrders').get() as { avg_eta: number }).avg_eta
    );

    const totalStock = (db.prepare('SELECT COALESCE(SUM(quantity_available), 0) as a, COALESCE(SUM(quantity_reserved), 0) as r FROM Inventory').get() as {
      a: number;
      r: number;
    });
    const totalVehicles = (db.prepare('SELECT COUNT(*) as c FROM Vehicles').get() as { c: number }).c;
    const busyVehicles = (db.prepare("SELECT COUNT(*) as c FROM Vehicles WHERE status IN ('assigned','en_route')").get() as { c: number }).c;

    const estimatedPeopleReached = (db.prepare("SELECT COALESCE(SUM(estimated_people_served), 0) as p FROM ReliefOrders WHERE status IN ('delivered','in_transit','dispatched')").get() as {
      p: number;
    }).p;

    const regionalRequirements = db
      .prepare(
        `SELECT region, COUNT(*) as request_count, COALESCE(SUM(people_count), 0) as total_people
         FROM EmergencyRequests WHERE status != 'duplicate' GROUP BY region`
      )
      .all();

    const categoryBreakdown = db
      .prepare(
        `SELECT category, COALESCE(SUM(quantity_available), 0) as available, COALESCE(SUM(quantity_reserved), 0) as reserved
         FROM Inventory GROUP BY category`
      )
      .all();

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
      regionalRequirements,
      categoryBreakdown,
    });
  });

  // Audit Logs & Settings
  router.get('/audit-logs', requireAuth, requireRole('admin', 'responder'), (_req: AuthedRequest, res: Response) => {
    const logs = db.prepare('SELECT * FROM AuditLogs ORDER BY created_at DESC LIMIT 100').all() as Array<Record<string, unknown>>;
    res.json({
      logs: logs.map((l) => ({
        ...l,
        details: JSON.parse((l.details_json as string) || '{}'),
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
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings payload.' });
      return;
    }
    runtimeConfig.useLiveExternalApis = parsed.data.useLiveExternalApis;
    recordAuditLog(db, req.user!.sub, req.user!.role, 'UPDATE_SYSTEM_SETTINGS', 'Settings', 'runtime', parsed.data);
    res.json({ ok: true, useLiveExternalApis: runtimeConfig.useLiveExternalApis });
  });

  // Utility: nearest shelter for citizen app
  router.get('/shelters/nearby', (req: Request, res: Response) => {
    const lat = Number(req.query.lat) || 16.5062;
    const lng = Number(req.query.lng) || 80.648;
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
        amenities: JSON.parse(s.amenities_json || '[]'),
        distanceKm: Math.round(haversineKm(lat, lng, s.lat, s.lng) * 10) / 10,
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);

    res.json({ shelters: withDist });
  });

  // Pan-India Administrative Search: States, UTs, Districts, Mandals/Taluks, Villages + Live OSM Nominatim
  const INDIA_LOCATIONS: Array<{
    name: string;
    state: string;
    district?: string;
    lat: number;
    lng: number;
    kind: 'state' | 'district' | 'mandal' | 'village' | 'national_hub';
  }> = [
    // All 28 States & 8 Union Territories
    { name: 'Andhra Pradesh', state: 'India (State)', lat: 15.9129, lng: 79.74, kind: 'state' },
    { name: 'Arunachal Pradesh', state: 'India (State)', lat: 28.218, lng: 94.7278, kind: 'state' },
    { name: 'Assam', state: 'India (State)', lat: 26.2006, lng: 92.9376, kind: 'state' },
    { name: 'Bihar', state: 'India (State)', lat: 25.0961, lng: 85.3131, kind: 'state' },
    { name: 'Chhattisgarh', state: 'India (State)', lat: 21.2787, lng: 81.8661, kind: 'state' },
    { name: 'Goa', state: 'India (State)', lat: 15.2993, lng: 74.124, kind: 'state' },
    { name: 'Gujarat', state: 'India (State)', lat: 22.2587, lng: 71.1924, kind: 'state' },
    { name: 'Haryana', state: 'India (State)', lat: 29.0588, lng: 76.0856, kind: 'state' },
    { name: 'Himachal Pradesh', state: 'India (State)', lat: 31.1048, lng: 77.1734, kind: 'state' },
    { name: 'Jharkhand', state: 'India (State)', lat: 23.6102, lng: 85.2799, kind: 'state' },
    { name: 'Karnataka', state: 'India (State)', lat: 15.3173, lng: 75.7139, kind: 'state' },
    { name: 'Kerala', state: 'India (State)', lat: 10.8505, lng: 76.2711, kind: 'state' },
    { name: 'Madhya Pradesh', state: 'India (State)', lat: 22.9734, lng: 78.6569, kind: 'state' },
    { name: 'Maharashtra', state: 'India (State)', lat: 19.7515, lng: 75.7139, kind: 'state' },
    { name: 'Manipur', state: 'India (State)', lat: 24.6637, lng: 93.9063, kind: 'state' },
    { name: 'Meghalaya', state: 'India (State)', lat: 25.467, lng: 91.3662, kind: 'state' },
    { name: 'Mizoram', state: 'India (State)', lat: 23.1645, lng: 92.9376, kind: 'state' },
    { name: 'Nagaland', state: 'India (State)', lat: 26.1584, lng: 94.5624, kind: 'state' },
    { name: 'Odisha', state: 'India (State)', lat: 20.9517, lng: 85.0985, kind: 'state' },
    { name: 'Punjab', state: 'India (State)', lat: 31.1471, lng: 75.3412, kind: 'state' },
    { name: 'Rajasthan', state: 'India (State)', lat: 27.0238, lng: 74.2179, kind: 'state' },
    { name: 'Sikkim', state: 'India (State)', lat: 27.533, lng: 88.5122, kind: 'state' },
    { name: 'Tamil Nadu', state: 'India (State)', lat: 11.1271, lng: 78.6569, kind: 'state' },
    { name: 'Telangana', state: 'India (State)', lat: 18.1124, lng: 79.0193, kind: 'state' },
    { name: 'Tripura', state: 'India (State)', lat: 23.9408, lng: 91.9882, kind: 'state' },
    { name: 'Uttar Pradesh', state: 'India (State)', lat: 26.8467, lng: 80.9462, kind: 'state' },
    { name: 'Uttarakhand', state: 'India (State)', lat: 30.0668, lng: 79.0193, kind: 'state' },
    { name: 'West Bengal', state: 'India (State)', lat: 22.9868, lng: 87.855, kind: 'state' },
    { name: 'Delhi NCR', state: 'India (UT)', lat: 28.6139, lng: 77.209, kind: 'state' },
    { name: 'Jammu & Kashmir', state: 'India (UT)', lat: 33.7782, lng: 76.5762, kind: 'state' },
    { name: 'Ladakh', state: 'India (UT)', lat: 34.1526, lng: 77.577, kind: 'state' },
    { name: 'Puducherry', state: 'India (UT)', lat: 11.9416, lng: 79.8083, kind: 'state' },
    { name: 'Andaman & Nicobar Islands', state: 'India (UT)', lat: 11.7401, lng: 92.6586, kind: 'state' },

    // Major Districts across India
    { name: 'Krishna District', state: 'Andhra Pradesh', lat: 16.61, lng: 80.7214, kind: 'district' },
    { name: 'NTR District (Vijayawada)', state: 'Andhra Pradesh', lat: 16.5062, lng: 80.648, kind: 'district' },
    { name: 'Guntur District', state: 'Andhra Pradesh', lat: 16.3067, lng: 80.4365, kind: 'district' },
    { name: 'Bapatla District', state: 'Andhra Pradesh', lat: 15.9044, lng: 80.4675, kind: 'district' },
    { name: 'Eluru District', state: 'Andhra Pradesh', lat: 16.7107, lng: 81.0952, kind: 'district' },
    { name: 'Visakhapatnam District', state: 'Andhra Pradesh', lat: 17.6868, lng: 83.2185, kind: 'district' },
    { name: 'Tirupati District', state: 'Andhra Pradesh', lat: 13.6288, lng: 79.4192, kind: 'district' },
    { name: 'Kakinada District', state: 'Andhra Pradesh', lat: 16.9891, lng: 82.2475, kind: 'district' },
    { name: 'East Godavari District', state: 'Andhra Pradesh', lat: 17.0005, lng: 81.804, kind: 'district' },
    { name: 'Hyderabad District', state: 'Telangana', lat: 17.385, lng: 78.4867, kind: 'district' },
    { name: 'Warangal District', state: 'Telangana', lat: 17.9689, lng: 79.5941, kind: 'district' },
    { name: 'Khammam District', state: 'Telangana', lat: 17.2473, lng: 80.1514, kind: 'district' },
    { name: 'Mumbai Suburban', state: 'Maharashtra', lat: 19.076, lng: 72.8777, kind: 'district' },
    { name: 'Pune District', state: 'Maharashtra', lat: 18.5204, lng: 73.8567, kind: 'district' },
    { name: 'Bengaluru Urban', state: 'Karnataka', lat: 12.9716, lng: 77.5946, kind: 'district' },
    { name: 'Chennai District', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707, kind: 'district' },
    { name: 'Puri District', state: 'Odisha', lat: 19.8135, lng: 85.8312, kind: 'district' },
    { name: 'Khordha (Bhubaneswar)', state: 'Odisha', lat: 20.2961, lng: 85.8245, kind: 'district' },
    { name: 'Kamrup Metro (Guwahati)', state: 'Assam', lat: 26.1445, lng: 91.7362, kind: 'district' },
    { name: 'Majuli District', state: 'Assam', lat: 26.954, lng: 94.167, kind: 'district' },
    { name: 'Wayanad District', state: 'Kerala', lat: 11.6854, lng: 76.132, kind: 'district' },
    { name: 'Ernakulam (Kochi)', state: 'Kerala', lat: 9.9312, lng: 76.2673, kind: 'district' },
    { name: 'Dehradun District', state: 'Uttarakhand', lat: 30.3165, lng: 78.0322, kind: 'district' },
    { name: 'Chamoli District', state: 'Uttarakhand', lat: 30.408, lng: 79.32, kind: 'district' },
    { name: 'Patna District', state: 'Bihar', lat: 25.5941, lng: 85.1376, kind: 'district' },
    { name: 'Kolkata District', state: 'West Bengal', lat: 22.5726, lng: 88.3639, kind: 'district' },
    { name: 'Jaipur District', state: 'Rajasthan', lat: 26.9124, lng: 75.7873, kind: 'district' },
    { name: 'Ahmedabad District', state: 'Gujarat', lat: 23.0225, lng: 72.5714, kind: 'district' },

    // Mandals / Taluks / Tehsils
    { name: 'Avanigadda Mandal', state: 'Andhra Pradesh', district: 'Krishna', lat: 16.0215, lng: 80.9182, kind: 'mandal' },
    { name: 'Kankipadu Mandal', state: 'Andhra Pradesh', district: 'Krishna', lat: 16.432, lng: 80.768, kind: 'mandal' },
    { name: 'Vuyyuru Mandal', state: 'Andhra Pradesh', district: 'Krishna', lat: 16.367, lng: 80.844, kind: 'mandal' },
    { name: 'Mangalagiri Mandal', state: 'Andhra Pradesh', district: 'Guntur', lat: 16.4307, lng: 80.568, kind: 'mandal' },
    { name: 'Tadepalli Mandal', state: 'Andhra Pradesh', district: 'Guntur', lat: 16.4667, lng: 80.6003, kind: 'mandal' },
    { name: 'Tenali Mandal', state: 'Andhra Pradesh', district: 'Guntur', lat: 16.2428, lng: 80.64, kind: 'mandal' },
    { name: 'Ibrahimpatnam Mandal', state: 'Andhra Pradesh', district: 'NTR', lat: 16.5882, lng: 80.526, kind: 'mandal' },
    { name: 'Mylavaram Mandal', state: 'Andhra Pradesh', district: 'NTR', lat: 16.759, lng: 80.641, kind: 'mandal' },
    { name: 'Nuzvid Mandal', state: 'Andhra Pradesh', district: 'Eluru', lat: 16.788, lng: 80.846, kind: 'mandal' },
    { name: 'Machilipatnam Mandal', state: 'Andhra Pradesh', district: 'Krishna', lat: 16.1875, lng: 81.1389, kind: 'mandal' },
    { name: 'Gudivada Mandal', state: 'Andhra Pradesh', district: 'Krishna', lat: 16.4355, lng: 80.9926, kind: 'mandal' },
    { name: 'Repalle Mandal', state: 'Andhra Pradesh', district: 'Bapatla', lat: 16.0189, lng: 80.8295, kind: 'mandal' },
    { name: 'Polavaram Mandal', state: 'Andhra Pradesh', district: 'Eluru', lat: 17.246, lng: 81.644, kind: 'mandal' },
    { name: 'Araku Valley Mandal', state: 'Andhra Pradesh', district: 'ASR', lat: 18.3273, lng: 82.8775, kind: 'mandal' },
    { name: 'Bhadrachalam Mandal', state: 'Telangana', district: 'Bhadradri', lat: 17.6688, lng: 80.8936, kind: 'mandal' },
    { name: 'Rishikesh Tehsil', state: 'Uttarakhand', district: 'Dehradun', lat: 30.0869, lng: 78.2676, kind: 'mandal' },
    { name: 'Joshimath Tehsil', state: 'Uttarakhand', district: 'Chamoli', lat: 30.555, lng: 79.566, kind: 'mandal' },

    // Villages & Island Habitations
    { name: 'Lanka Island Village', state: 'Andhra Pradesh', district: 'Krishna', lat: 16.462, lng: 80.715, kind: 'village' },
    { name: 'Puligadda Village', state: 'Andhra Pradesh', district: 'Krishna', lat: 16.058, lng: 80.901, kind: 'village' },
    { name: 'Kondapalli Village', state: 'Andhra Pradesh', district: 'NTR', lat: 16.6188, lng: 80.531, kind: 'village' },
    { name: 'Diviseema Hamsaladeevi Village', state: 'Andhra Pradesh', district: 'Krishna', lat: 15.973, lng: 81.078, kind: 'village' },
    { name: 'Nagayalanka Village', state: 'Andhra Pradesh', district: 'Krishna', lat: 15.948, lng: 80.922, kind: 'village' },
    { name: 'Koduru Village', state: 'Andhra Pradesh', district: 'Krishna', lat: 15.991, lng: 81.015, kind: 'village' },
    { name: 'Muppalla Village', state: 'Andhra Pradesh', district: 'NTR', lat: 16.705, lng: 80.382, kind: 'village' },
    { name: 'Mundakka / Chooralmala Village', state: 'Kerala', district: 'Wayanad', lat: 11.495, lng: 76.142, kind: 'village' },
    { name: 'Sundarbans Gosaba Village', state: 'West Bengal', district: 'South 24 Parganas', lat: 22.165, lng: 88.798, kind: 'village' },
  ];

  const zoomForKind = (kind: string) =>
    kind === 'state' ? 7 : kind === 'district' ? 10 : kind === 'mandal' ? 12 : kind === 'village' ? 14 : 11;

  router.get('/locations/search', async (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const level = String(req.query.level || 'all').toLowerCase();

    if (!q) {
      const base = INDIA_LOCATIONS.filter((l) => level === 'all' || l.kind === level).slice(0, 12);
      res.json({
        results: base.map((c) => ({
          ...c,
          state: c.district ? `${c.district}, ${c.state}` : c.state,
          zoom: zoomForKind(c.kind),
          source: 'india_directory',
        })),
      });
      return;
    }

    const dbZones = (db.prepare('SELECT name, center_lat as lat, center_lng as lng FROM DisasterZones').all() as Array<{ name: string; lat: number; lng: number }>).map((z) => ({
      name: z.name,
      state: 'Disaster Zone',
      lat: z.lat,
      lng: z.lng,
      kind: 'disaster_zone',
      zoom: 12,
      source: 'reliefai_db',
    }));
    const dbWh = (db.prepare('SELECT name, region as state, lat, lng FROM Warehouses').all() as Array<{ name: string; state: string; lat: number; lng: number }>).map((w) => ({
      ...w,
      kind: 'warehouse',
      zoom: 12,
      source: 'reliefai_db',
    }));
    const dbShl = (db.prepare('SELECT name, region as state, lat, lng FROM Shelters').all() as Array<{ name: string; state: string; lat: number; lng: number }>).map((s) => ({
      ...s,
      kind: 'shelter',
      zoom: 13,
      source: 'reliefai_db',
    }));

    const localMatches = [
      ...INDIA_LOCATIONS.map((c) => ({
        name: c.name,
        state: c.district ? `${c.district}, ${c.state}` : c.state,
        lat: c.lat,
        lng: c.lng,
        kind: c.kind,
        zoom: zoomForKind(c.kind),
        source: 'india_directory',
      })),
      ...dbZones,
      ...dbWh,
      ...dbShl,
    ].filter((item) => {
      const matchesText = item.name.toLowerCase().includes(q) || item.state.toLowerCase().includes(q);
      const matchesLevel = level === 'all' || item.kind === level;
      return matchesText && matchesLevel;
    });

    // Always query OpenStreetMap Nominatim India (with addressdetails=1) for all States, Districts, Mandals & Villages
    let nomResults: Array<{
      name: string;
      state: string;
      lat: number;
      lng: number;
      kind: string;
      zoom: number;
      source: string;
    }> = [];

    if (q.length >= 2) {
      try {
        const levelHint = level !== 'all' ? ` ${level}` : '';
        const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&countrycodes=in&limit=8&q=${encodeURIComponent(
          q + levelHint
        )}`;
        const resp = await fetch(url, {
          headers: { 'User-Agent': 'RELIEFAI-Disaster-Platform/1.0' },
          signal: AbortSignal.timeout(4000),
        });
        if (resp.ok) {
          const nom = (await resp.json()) as Array<{
            display_name: string;
            lat: string;
            lon: string;
            type?: string;
            addresstype?: string;
            address?: {
              state?: string;
              state_district?: string;
              county?: string;
              subdistrict?: string;
              town?: string;
              village?: string;
              hamlet?: string;
              city?: string;
            };
          }>;
          nomResults = nom
            .map((n) => {
              const addr = n.address || {};
              const at = n.addresstype || n.type || '';
              let kind = 'village';
              if (at === 'state' || (!addr.state_district && !addr.county && !addr.village && !addr.town && !addr.city && addr.state)) {
                kind = 'state';
              } else if (at === 'state_district' || at === 'district' || at === 'city') {
                kind = 'district';
              } else if (at === 'county' || at === 'subdistrict' || at === 'tehsil' || at === 'taluk') {
                kind = 'mandal';
              } else if (addr.village || addr.hamlet || addr.town || at === 'village' || at === 'hamlet' || at === 'town') {
                kind = 'village';
              }

              const primaryName =
                n.display_name.split(',')[0]?.trim() || addr.village || addr.county || addr.state_district || addr.state || q;
              const hierarchy = [addr.county, addr.state_district, addr.state]
                .filter(Boolean)
                .filter((v, idx, arr) => arr.indexOf(v) === idx && v !== primaryName)
                .join(', ');

              return {
                name: primaryName,
                state: hierarchy || 'India',
                lat: Number(n.lat),
                lng: Number(n.lon),
                kind,
                zoom: zoomForKind(kind),
                source: 'openstreetmap_india',
              };
            })
            .filter((item) => level === 'all' || item.kind === level);
        }
      } catch {
        // Offline/blocked fallback gracefully returns local matches
      }
    }

    // Merge local + OSM Nominatim deduplicating near-identical names
    const merged: typeof localMatches = [];
    const seen = new Set<string>();
    for (const item of [...localMatches, ...nomResults]) {
      const key = `${item.name.toLowerCase()}|${item.kind}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
      if (merged.length >= 15) break;
    }

    res.json({ results: merged });
  });

  return router;
}
