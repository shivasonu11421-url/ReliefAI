import { Router, Request, Response } from 'express';
import { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { hashPassword, newId, signToken, verifyPassword } from '../services/crypto.js';
import { AuthedRequest, recordAuditLog, requireAuth } from '../middleware/auth.js';
import { langSchema, parseBody } from '../utils/validation.js';

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: 'admin' | 'responder' | 'supplier' | 'ngo' | 'citizen';
  organization_id: string | null;
  language_pref: string;
}

function serializeUser(u: Omit<UserRow, 'password_hash'>) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    organizationId: u.organization_id,
    languagePref: u.language_pref,
  };
}

/**
 * Registers authentication, registration, session hydration, and logout endpoints.
 */
export function createAuthRouter(db: DatabaseSync): Router {
  const router = Router();

  router.post('/login', (req: Request, res: Response) => {
    const schema = z.object({
      email: z.string().trim().toLowerCase().email('Please enter a valid email address.'),
      password: z.string().min(4, 'Password must be at least 4 characters.'),
    });
    const body = parseBody(schema, req.body, res, 'Valid email and password are required.');
    if (!body) return;

    const user = db.prepare('SELECT * FROM Users WHERE email = ?').get(body.email) as UserRow | undefined;
    if (!user || !verifyPassword(body.password, user.password_hash)) {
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

    res.json({ token, user: serializeUser(user) });
  });

  router.post('/register', (req: Request, res: Response) => {
    const schema = z.object({
      name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(100),
      email: z.string().trim().toLowerCase().email('Please enter a valid email address.'),
      password: z.string().min(6, 'Password must be at least 6 characters.'),
      role: z.enum(['citizen', 'supplier', 'ngo']).default('citizen'),
      languagePref: langSchema.default('en'),
      organizationName: z.string().trim().max(120).optional(),
      region: z.string().trim().max(120).optional(),
    });
    const body = parseBody(schema, req.body, res, 'Invalid registration data.');
    if (!body) return;

    const existing = db.prepare('SELECT id FROM Users WHERE email = ?').get(body.email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in instead.' });
      return;
    }

    const nowIso = new Date().toISOString();
    let orgId: string | null = null;
    if ((body.role === 'supplier' || body.role === 'ngo') && body.organizationName) {
      orgId = newId('org');
      db.prepare(
        `INSERT INTO Organizations (id, name, type, contact_email, region, verified, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)`
      ).run(
        orgId,
        body.organizationName,
        body.role === 'ngo' ? 'ngo' : 'supplier',
        body.email,
        body.region || 'Krishna-Guntur Delta',
        nowIso
      );
    }

    const userId = newId('usr');
    db.prepare(
      `INSERT INTO Users (id, name, email, password_hash, role, organization_id, language_pref, created_at, last_login_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      userId,
      body.name,
      body.email,
      hashPassword(body.password),
      body.role,
      orgId,
      body.languagePref,
      nowIso,
      nowIso
    );

    recordAuditLog(db, userId, body.role, 'USER_REGISTER', 'User', userId, { role: body.role });

    const token = signToken({
      sub: userId,
      email: body.email,
      name: body.name,
      role: body.role,
      organizationId: orgId,
    });

    res.status(201).json({
      token,
      user: {
        id: userId,
        name: body.name,
        email: body.email,
        role: body.role,
        organizationId: orgId,
        languagePref: body.languagePref,
      },
    });
  });

  router.get('/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const dbUser = db
      .prepare('SELECT id, name, email, role, organization_id, language_pref FROM Users WHERE id = ?')
      .get(req.user!.sub) as Omit<UserRow, 'password_hash'> | undefined;

    if (!dbUser) {
      res.status(401).json({ error: 'User session is no longer valid.' });
      return;
    }

    res.json({ user: serializeUser(dbUser) });
  });

  router.post('/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    recordAuditLog(db, req.user!.sub, req.user!.role, 'USER_LOGOUT', 'User', req.user!.sub, {
      email: req.user!.email,
    });
    res.json({ ok: true });
  });

  return router;
}
