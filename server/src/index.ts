import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import { getDb } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { createApiRouter } from './routes/api.js';
import { wsHub } from './services/wsHub.js';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

export function createApp(customDbPath?: string) {
  const db = getDb(customDbPath);
  seedDatabase(db);

  const app = express();
  app.use(cors());
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  app.use(express.json({ limit: '5mb' }));
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));
  app.use('/api', createApiRouter(db));

  // Catch malformed JSON request bodies before Express's default HTML error handler
  app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
    if (err.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      res.status(400).json({ error: 'Malformed JSON in request body.' });
      return;
    }
    res.status(err.status || 500).json({ error: err.message || 'Internal server error.' });
  });

  return { app, db };
}

const isMain = process.argv[1] && process.argv[1].endsWith('index.ts') || process.argv[1]?.endsWith('index.js');
if (isMain) {
  const PORT = Number(process.env.PORT) || 4000;
  const { app } = createApp();
  const server = http.createServer(app);
  wsHub.attach(server);

  server.listen(PORT, () => {
    console.log(`RELIEFAI Command API & WebSocket Server running on http://localhost:${PORT}`);
  });
}
