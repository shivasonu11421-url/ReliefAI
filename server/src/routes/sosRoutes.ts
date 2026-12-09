import { Router, Request, Response } from 'express';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { encryptSensitive, newId } from '../services/crypto.js';
import { AuthedRequest, optionalAuth, recordAuditLog, requireAuth, requireRole } from '../middleware/auth.js';
import { wsHub } from '../services/wsHub.js';
import { classifySosText, runEmergencyRequestAgent } from '../agents/multiAgentEngine.js';
import { parseBody, parseOptionalCoord, safeJsonParse, severitySchema } from '../utils/validation.js';

const uploadDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 10);
      cb(null, `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`);
    },
  }),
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

const SEVERITY_PRIORITY_SCORES: Record<'critical' | 'high' | 'medium' | 'low', number> = {
  critical: 95,
  high: 78,
  medium: 55,
  low: 30,
};

function parseSuppliesField(raw: string | undefined): string[] {
  if (!raw) return [];
  const parsed = safeJsonParse<string[] | null>(raw, null);
  if (Array.isArray(parsed)) return parsed.map((s) => String(s).trim()).filter(Boolean);
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

/**
 * Registers Emergency SOS listing, tracking, citizen submission, and responder verification routes.
 */
export function createSosRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/', optionalAuth, (req: AuthedRequest, res: Response) => {
    const isPrivileged = Boolean(req.user && ['admin', 'responder'].includes(req.user.role));
    const rows = db
      .prepare('SELECT * FROM EmergencyRequests ORDER BY priority_score DESC, created_at DESC')
      .all() as Array<Record<string, unknown>>;

    // Privacy guard: mask exact personal details for unprivileged callers
    const sanitized = rows.map((r) => {
      const canViewDetails = isPrivileged || req.user?.sub === r.citizen_user_id;
      return {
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
        description: canViewDetails
          ? r.description
          : 'Emergency request logged (details restricted to responders)',
        language: r.language,
        requested_supplies: safeJsonParse<string[]>(r.requested_supplies_json as string, []),
        photo_url: canViewDetails ? r.photo_url : null,
        voice_url: canViewDetails ? r.voice_url : null,
        voice_transcript: canViewDetails ? r.voice_transcript : null,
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
      };
    });

    res.json({ requests: sanitized });
  });

  router.get('/track/:trackingCode', (req: Request, res: Response) => {
    const code = String(req.params.trackingCode || '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'Tracking code is required.' });
      return;
    }

    const row = db
      .prepare(
        'SELECT id, tracking_code, region, people_count, requested_supplies_json, ai_severity, verified_severity, status, created_at, updated_at FROM EmergencyRequests WHERE UPPER(tracking_code) = ?'
      )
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
        requested_supplies: safeJsonParse<string[]>(row.requested_supplies_json as string, []),
      },
      order: order || null,
    });
  });

  router.post(
    '/',
    optionalAuth,
    upload.fields([
      { name: 'photo', maxCount: 1 },
      { name: 'voice', maxCount: 1 },
    ]),
    (req: AuthedRequest, res: Response) => {
      const body = req.body as Record<string, string>;
      const description = (body.description || '').trim();
      const region = (body.region || 'Lanka Island Villages').trim().slice(0, 120);
      if (description.length < 4) {
        res.status(400).json({ error: 'Please describe the emergency situation (at least 4 characters).' });
        return;
      }

      const peopleCount = Math.max(1, Math.min(5000, Math.round(Number(body.peopleCount) || 1)));
      const vulnerableCount = Math.max(0, Math.min(peopleCount, Math.round(Number(body.vulnerableCount) || 0)));
      const locationPermission = body.locationPermission === 'true' || body.locationPermission === '1';

      const rawLat = parseOptionalCoord(body.lat, -90, 90, 16.462);
      const rawLng = parseOptionalCoord(body.lng, -180, 180, 80.715);

      // Round public approximate coordinates to ~1km precision to protect citizen privacy
      const approxLat = Math.round(rawLat * 100) / 100;
      const approxLng = Math.round(rawLng * 100) / 100;

      const requestedSupplies = parseSuppliesField(body.requestedSupplies);
      const aiAnalysis = classifySosText(`${description} ${body.voiceTranscript || ''}`, peopleCount, vulnerableCount);
      const mergedSupplies = Array.from(new Set([...requestedSupplies, ...aiAnalysis.supplies]));

      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const photoUrl = files?.photo?.[0] ? `/uploads/${files.photo[0].filename}` : null;
      const voiceUrl = files?.voice?.[0] ? `/uploads/${files.voice[0].filename}` : null;

      const id = newId('req');
      const trackingCode = `SOS-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
      const nowIso = new Date().toISOString();
      const eventId = body.eventId || 'evt_delta_flood';
      const language = ['en', 'te', 'hi'].includes(body.language) ? body.language : 'en';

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
        eventId,
        req.user?.sub || null,
        trackingCode,
        (body.requesterAlias || 'Citizen Reporter').trim().slice(0, 60),
        body.contactPhone ? encryptSensitive(body.contactPhone) : null,
        region,
        approxLat,
        approxLng,
        locationPermission ? encryptSensitive(String(rawLat)) : null,
        locationPermission ? encryptSensitive(String(rawLng)) : null,
        locationPermission ? 1 : 0,
        peopleCount,
        vulnerableCount,
        description.slice(0, 2000),
        language,
        JSON.stringify(mergedSupplies),
        photoUrl,
        voiceUrl,
        body.voiceTranscript ? body.voiceTranscript.slice(0, 2000) : null,
        aiAnalysis.aiSeverity,
        aiAnalysis.confidence,
        aiAnalysis.priorityScore,
        body.offlineQueued === 'true' ? 1 : 0,
        nowIso,
        nowIso
      );

      runEmergencyRequestAgent(db, eventId);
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
    }
  );

  router.patch('/:id/verify', requireAuth, requireRole('admin', 'responder'), (req: AuthedRequest, res: Response) => {
    const schema = z.object({
      verifiedSeverity: severitySchema.optional(),
      status: z.enum(['submitted', 'triaged', 'allocated', 'dispatched', 'fulfilled', 'duplicate', 'cancelled']).optional(),
    });
    const body = parseBody(schema, req.body, res, 'Invalid verification payload.');
    if (!body) return;

    const id = String(req.params.id);
    const existing = db.prepare('SELECT * FROM EmergencyRequests WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'SOS request not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const newSeverity = (body.verifiedSeverity ?? existing.verified_severity) as
      | 'critical'
      | 'high'
      | 'medium'
      | 'low'
      | null;
    const newStatus = body.status ?? (existing.status as string);
    const priorityBoost = newSeverity ? SEVERITY_PRIORITY_SCORES[newSeverity] : Number(existing.priority_score) || 55;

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
  });

  return router;
}
