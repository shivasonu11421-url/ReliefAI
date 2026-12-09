import express from 'express';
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
  app.use(express.json({ limit: '5mb' }));
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));
  app.use('/api', createApiRouter(db));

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
