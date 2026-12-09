import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptSensitive,
  encryptSensitive,
  hashPassword,
  newId,
  signToken,
  verifyPassword,
  verifyToken,
} from '../src/services/crypto.js';
import { computeSimulatedSafeRoute, haversineKm } from '../src/services/externalAdapters.js';
import { classifySosText } from '../src/agents/multiAgentEngine.js';
import { parseOptionalCoord, safeJsonParse } from '../src/utils/validation.js';

test('Crypto: password hashing, verification & malformed hash rejection', () => {
  const hash = hashPassword('ReliefSecure#2026');
  assert.ok(hash.includes(':'));
  assert.equal(verifyPassword('ReliefSecure#2026', hash), true);
  assert.equal(verifyPassword('WrongPass', hash), false);
  assert.equal(verifyPassword('ReliefSecure#2026', 'malformed-hash'), false);
});

test('Crypto: JWT signing, tamper detection & expiry rejection', () => {
  const token = signToken({
    sub: 'usr_test_1',
    email: 'tester@reliefai.demo',
    name: 'Test Commander',
    role: 'admin',
    organizationId: null,
  });
  const verified = verifyToken(token);
  assert.ok(verified);
  assert.equal(verified.sub, 'usr_test_1');
  assert.equal(verified.role, 'admin');

  const tampered = `${token.slice(0, -4)}xxxx`;
  assert.equal(verifyToken(tampered), null);

  const expired = signToken(
    {
      sub: 'usr_test_1',
      email: 'tester@reliefai.demo',
      name: 'Test Commander',
      role: 'admin',
      organizationId: null,
    },
    -10
  );
  assert.equal(verifyToken(expired), null);
});

test('Crypto: AES-256-GCM encryption/decryption round-trip', () => {
  const secretCoords = '16.4621,80.7154';
  const encrypted = encryptSensitive(secretCoords);
  assert.notEqual(encrypted, secretCoords);
  assert.equal(decryptSensitive(encrypted), secretCoords);
  assert.equal(decryptSensitive('invalid:payload'), '');
  assert.ok(newId('req').startsWith('req_'));
});

test('Safe Routing: avoids blocked roads, computes distance, and enforces safety invariant', () => {
  const dist = haversineKm(16.5193, 80.6305, 16.462, 80.715);
  assert.ok(dist > 8 && dist < 15);

  const route = computeSimulatedSafeRoute({
    originLat: 16.5193,
    originLng: 80.6305,
    destLat: 16.462,
    destLng: 80.715,
    blockedEdgeNames: ['Lanka Low-Level River Road'],
  });
  assert.ok(route.waypoints.length >= 2);
  assert.ok(!route.nodeNames.includes('Lanka Low-Level River Road'));
  assert.equal(route.isSimulated, true);

  // Force traversal across unverified Puligadda-Avanigadda Bridge by blocking coastal Repalle link
  const unverifiedRoute = computeSimulatedSafeRoute({
    originLat: 16.367,
    originLng: 80.844,
    destLat: 16.096,
    destLng: 80.864,
    blockedEdgeNames: ['Repalle-Avanigadda Coastal Road', 'Mangalagiri-Tenali Link', 'Guntur-Tenali State Highway'],
  });
  assert.notEqual(unverifiedRoute.verificationStatus, 'verified_safe');
});

test('Emergency NLP Classifier: supports EN/TE/HI keywords and vulnerability scoring', () => {
  const criticalTe = classifySosText('మా గ్రామంలో నీరు పెరుగుతోంది, trapped on roof with infant', 12, 4);
  assert.equal(criticalTe.aiSeverity, 'critical');
  assert.ok(criticalTe.supplies.includes('water'));
  assert.ok(criticalTe.supplies.includes('rescue_gear'));

  const hiRes = classifySosText('गांव में खाना और दवा चाहिए', 8, 1);
  assert.ok(hiRes.supplies.includes('food'));
  assert.ok(hiRes.supplies.includes('medicine'));

  const fallbackRes = classifySosText('need help immediately', 2, 0);
  assert.ok(fallbackRes.supplies.includes('water'));
  assert.ok(fallbackRes.supplies.includes('food'));
});

test('Validation: safeJsonParse & parseOptionalCoord avoid empty-string 0 coercion', () => {
  assert.deepEqual(safeJsonParse('["water","food"]', []), ['water', 'food']);
  assert.deepEqual(safeJsonParse('{broken-json', ['fallback']), ['fallback']);
  assert.deepEqual(safeJsonParse(null, { ok: false }), { ok: false });

  assert.equal(parseOptionalCoord('', -90, 90, 16.462), 16.462);
  assert.equal(parseOptionalCoord('   ', -180, 180, 80.715), 80.715);
  assert.equal(parseOptionalCoord(undefined, -90, 90, 16.462), 16.462);
  assert.equal(parseOptionalCoord('0', -90, 90, 16.462), 0);
  assert.equal(parseOptionalCoord('95', -90, 90, 16.462), 16.462);
  assert.equal(parseOptionalCoord('17.385', -90, 90, 16.462), 17.385);
});
