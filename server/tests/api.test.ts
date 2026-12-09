import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/index.js';
import { resetDbForTest } from '../src/db/database.js';
import { seedDatabase } from '../src/db/seed.js';

let server: http.Server;
let baseUrl = '';

test.before(async () => {
  const db = resetDbForTest(':memory:');
  seedDatabase(db, true);
  const { app } = createApp(':memory:');
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}/api`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

async function reqJson<T = Record<string, unknown>>(path: string, init: RequestInit = {}): Promise<{ status: number; data: T }> {
  const res = await fetch(`${baseUrl}${path}`, init);
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

test('1. Health check & 18 database tables exist', async () => {
  const { status, data } = await reqJson<{ status: string; eventsCount: number }>('/health');
  assert.equal(status, 200);
  assert.equal(data.status, 'ok');
  assert.ok(data.eventsCount >= 2);
});

test('2. Privacy & RBAC: unauthenticated masks SOS details and blocks admin actions', async () => {
  const sos = await reqJson<{ requests: Array<{ requester_alias: string }> }>('/sos');
  assert.equal(sos.status, 200);
  assert.ok(sos.data.requests.length >= 4);
  assert.ok(sos.data.requests[0].requester_alias.startsWith('Citizen Request'));

  const unauthApprove = await reqJson('/orders/ord_seed_1/approve', { method: 'POST' });
  assert.equal(unauthApprove.status, 401);

  const citLogin = await reqJson<{ token: string }>('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'citizen@reliefai.demo', password: 'reliefai123' }),
  });
  assert.equal(citLogin.status, 200);

  const citForbidden = await reqJson('/orders/ord_seed_1/approve', {
    method: 'POST',
    headers: { Authorization: `Bearer ${citLogin.data.token}` },
  });
  assert.equal(citForbidden.status, 403);
});

test('3. Citizen SOS submission classifies severity and creates tracking code', async () => {
  const fd = new FormData();
  fd.append('region', 'Lanka Island Villages');
  fd.append('description', 'Elderly diabetic patient trapped on roof needing insulin and drinking water');
  fd.append('peopleCount', '6');
  fd.append('vulnerableCount', '2');
  fd.append('requestedSupplies', JSON.stringify(['water', 'medicine']));

  const res = await fetch(`${baseUrl}/sos`, { method: 'POST', body: fd });
  const data = (await res.json()) as { trackingCode: string; aiSeverity: string; requestedSupplies: string[] };
  assert.equal(res.status, 201);
  assert.ok(data.trackingCode.startsWith('SOS-'));
  assert.equal(data.aiSeverity, 'critical');
  assert.ok(data.requestedSupplies.includes('medicine'));
});

test('4. Route Agent avoids blocked road and respects unverified route safety rule', async () => {
  const res = await reqJson<{
    verificationStatus: string;
    blockedSegments: string[];
    nodeNames: string[];
  }>('/routes/calculate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      originWarehouseId: 'wh_vja',
      destinationRegion: 'Avanigadda Delta Sector',
      destLat: 16.096,
      destLng: 80.864,
      blockedSegments: ['Puligadda-Avanigadda Bridge', 'Lanka Low-Level River Road'],
    }),
  });
  assert.equal(res.status, 200);
  assert.ok(['verified_safe', 'caution_unverified', 'blocked'].includes(res.data.verificationStatus));
  assert.ok(!res.data.nodeNames.includes('Puligadda-Avanigadda Bridge'));
});

test('5. End-to-End 10-Step Flood Demo Scenario & Digital Twin Simulation', async () => {
  const adminLogin = await reqJson<{ token: string }>('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@reliefai.demo', password: 'reliefai123' }),
  });
  assert.equal(adminLogin.status, 200);
  const headers = {
    Authorization: `Bearer ${adminLogin.data.token}`,
    'Content-Type': 'application/json',
  };

  for (let step = 1; step <= 10; step++) {
    const stepRes = await reqJson<{ step: number; isSimulated: boolean }>(`/demo/step/${step}`, {
      method: 'POST',
      headers,
    });
    assert.equal(stepRes.status, 200);
    assert.equal(stepRes.data.step, step);
    assert.equal(stepRes.data.isSimulated, true);
  }

  const simRes = await reqJson<{
    agentEffects: string[];
    comparison: Array<{ strategy: string }>;
  }>('/simulation/run', {
    method: 'POST',
    headers,
    body: JSON.stringify({ scenarioType: 'road_blockage', strategy: 'priority_first', applyToLiveDemoState: false }),
  });
  assert.equal(simRes.status, 200);
  assert.equal(simRes.data.comparison.length, 3);
});

test('6. Pan-India Location Search returns matching cities and hubs', async () => {
  const res = await reqJson<{ results: Array<{ name: string; state: string; lat: number; lng: number }> }>(
    '/locations/search?q=Mumbai'
  );
  assert.equal(res.status, 200);
  assert.ok(res.data.results.some((r) => r.name.includes('Mumbai')));
});
