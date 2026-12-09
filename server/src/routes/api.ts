import { Router, Request, Response, NextFunction } from 'express';
import { DatabaseSync } from 'node:sqlite';
import multer from 'multer';
import { createAuthRouter } from './authRoutes.js';
import { createSosRouter } from './sosRoutes.js';
import { createSupplyRouter } from './supplyRoutes.js';
import { createOperationsRouter } from './operationsRoutes.js';

const runtimeConfig = {
  useLiveExternalApis: process.env.ENABLE_LIVE_EXTERNAL_APIS === 'true',
};

/**
 * Creates and mounts all modular RELIEFAI API routes plus a centralized JSON error handler.
 */
export function createApiRouter(db: DatabaseSync): Router {
  const router = Router();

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

  router.use('/auth', createAuthRouter(db));
  router.use('/sos', createSosRouter(db));
  router.use('/', createSupplyRouter(db));
  router.use('/', createOperationsRouter(db, runtimeConfig));

  // Centralized API error handler so upload/validation failures always return JSON
  router.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError || err.message.includes('Unsupported file type')) {
      res.status(400).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: err.message || 'Internal server error.' });
  });

  return router;
}
