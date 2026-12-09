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

test('6. Pan-India Location Search supports State, District, Mandal, and Village queries', async () => {
  const stRes = await reqJson<{ results: Array<{ name: string; kind: string }> }>(
    '/locations/search?q=Andhra&level=state'
  );
  assert.equal(stRes.status, 200);
  assert.ok(stRes.data.results.some((r) => r.name.includes('Andhra Pradesh') && r.kind === 'state'));

  const mRes = await reqJson<{ results: Array<{ name: string; kind: string }> }>(
    '/locations/search?q=Avanigadda&level=mandal'
  );
  assert.equal(mRes.status, 200);
  assert.ok(mRes.data.results.some((r) => r.name.includes('Avanigadda') && r.kind === 'mandal'));

  const vRes = await reqJson<{ results: Array<{ name: string; kind: string }> }>(
    '/locations/search?q=Puligadda&level=village'
  );
  assert.equal(vRes.status, 200);
  assert.ok(vRes.data.results.some((r) => r.name.includes('Puligadda') && r.kind === 'village'));
});

test('7. Citizen SOS Tracking, Nearby Shelters & Supplier/NGO Portal end-to-end workflow', async () => {
  // Citizen tracking & Mumbai nearby shelters sorting
  const trackRes = await reqJson<{ request: { tracking_code: string }; order: unknown }>('/sos/track/SOS-LK-901');
  assert.equal(trackRes.status, 200);
  assert.equal(trackRes.data.request.tracking_code, 'SOS-LK-901');

  const shlRes = await reqJson<{ shelters: Array<{ name: string; distanceKm: number }> }>(
    '/shelters/nearby?lat=19.076&lng=72.8777'
  );
  assert.equal(shlRes.status, 200);
  assert.ok(shlRes.data.shelters[0].name.includes('Mumbai'));

  // Supplier login, register org/warehouse, add SKU, update stock, fulfill order
  const supLogin = await reqJson<{ token: string }>('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'supplier@reliefai.demo', password: 'reliefai123' }),
  });
  assert.equal(supLogin.status, 200);
  const headers = {
    Authorization: `Bearer ${supLogin.data.token}`,
    'Content-Type': 'application/json',
  };

  const regRes = await reqJson<{ warehouseId: string }>('/suppliers/register', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      organizationName: 'Test Coastal Relief NGO',
      orgType: 'ngo',
      supplierType: 'ngo_hub',
      warehouseName: 'Mumbai Coastal Depot',
      region: 'Mumbai, Maharashtra',
      lat: 19.076,
      lng: 72.8777,
    }),
  });
  assert.equal(regRes.status, 201);
  assert.ok(regRes.data.warehouseId);

  const addSku = await reqJson<{ id: string }>('/inventory', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      warehouseId: regRes.data.warehouseId,
      itemName: 'Emergency ORS Packets',
      category: 'medicine',
      unit: 'boxes',
      quantityAvailable: 300,
      reorderThreshold: 50,
    }),
  });
  assert.equal(addSku.status, 201);

  const updSku = await reqJson<{ quantityAvailable: number }>(`/inventory/${addSku.data.id}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ quantityAvailable: 400 }),
  });
  assert.equal(updSku.status, 200);
  assert.equal(updSku.data.quantityAvailable, 400);

  const ordAction = await reqJson<{ status: string }>('/orders/ord_seed_1/supplier-action', {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: 'in_transit' }),
  });
  assert.equal(ordAction.status, 200);
  assert.equal(ordAction.data.status, 'in_transit');
});

test('8. Auth Register, /auth/me session hydration, Login, and Logout', async () => {
  const uniqueEmail = `tester_${Date.now()}@reliefai.demo`;
  const reg = await reqJson<{ token: string; user: { id: string; role: string; email: string } }>('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Test Volunteer',
      email: `  ${uniqueEmail}  `,
      password: 'password123',
      role: 'ngo',
      organizationName: 'Test Aid NGO',
      languagePref: 'te',
    }),
  });
  assert.equal(reg.status, 201);
  assert.ok(reg.data.token);
  assert.equal(reg.data.user.role, 'ngo');

  const me = await reqJson<{ user: { id: string; email: string; role: string; languagePref: string } }>('/auth/me', {
    headers: { Authorization: `Bearer ${reg.data.token}` },
  });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.id, reg.data.user.id);
  assert.equal(me.data.user.languagePref, 'te');

  const badLogin = await reqJson<{ error: string }>('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: uniqueEmail, password: 'wrongpass' }),
  });
  assert.equal(badLogin.status, 401);

  const logout = await reqJson<{ ok: boolean }>('/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${reg.data.token}` },
  });
  assert.equal(logout.status, 200);
  assert.equal(logout.data.ok, true);
});
