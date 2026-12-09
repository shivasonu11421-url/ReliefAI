import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, getSeverityBadgeClass, resolveWsUrl } from '../src/utils/html';
import { normalizeApiBase } from '../src/services/api';
import { CITIZEN_I18N } from '../src/i18n/translations';

test('escapeHtml neutralizes HTML and XSS characters', () => {
  const payload = `<img src=x onerror="alert('xss')"> & 'test'`;
  const escaped = escapeHtml(payload);
  assert.equal(escaped.includes('<'), false);
  assert.equal(escaped.includes('>'), false);
  assert.equal(escaped.includes('"'), false);
  assert.ok(escaped.includes('&lt;img'));
  assert.ok(escaped.includes('&amp;'));
});

test('resolveWsUrl resolves proxy and cross-origin WebSocket URLs accurately', () => {
  assert.equal(resolveWsUrl(undefined, 'http:', 'localhost:5173'), 'ws://localhost:5173/ws');
  assert.equal(resolveWsUrl(undefined, 'https:', 'relief-ai-chi.vercel.app'), 'wss://relief-ai-chi.vercel.app/ws');
  assert.equal(
    resolveWsUrl('https://reliefai-api.onrender.com/api', 'https:', 'relief-ai-chi.vercel.app'),
    'wss://reliefai-api.onrender.com/ws'
  );
});

test('normalizeApiBase appends /api when given a bare external origin', () => {
  assert.equal(normalizeApiBase(undefined), '/api');
  assert.equal(normalizeApiBase(''), '/api');
  assert.equal(normalizeApiBase('https://reliefai-api.onrender.com'), 'https://reliefai-api.onrender.com/api');
  assert.equal(normalizeApiBase('https://reliefai-api.onrender.com/'), 'https://reliefai-api.onrender.com/api');
  assert.equal(normalizeApiBase('https://reliefai-api.onrender.com/api/'), 'https://reliefai-api.onrender.com/api');
});

test('getSeverityBadgeClass returns distinct styles for severity tiers', () => {
  assert.ok(getSeverityBadgeClass('critical').includes('rose'));
  assert.ok(getSeverityBadgeClass('high').includes('orange'));
  assert.ok(getSeverityBadgeClass('medium').includes('yellow'));
});

test('CITIZEN_I18N has complete translations for English, Telugu, and Hindi', () => {
  const enKeys = Object.keys(CITIZEN_I18N.en).sort();
  const teKeys = Object.keys(CITIZEN_I18N.te).sort();
  const hiKeys = Object.keys(CITIZEN_I18N.hi).sort();
  assert.deepEqual(teKeys, enKeys);
  assert.deepEqual(hiKeys, enKeys);

  const enSupplyKeys = Object.keys(CITIZEN_I18N.en.supplies).sort();
  assert.deepEqual(Object.keys(CITIZEN_I18N.te.supplies).sort(), enSupplyKeys);
  assert.deepEqual(Object.keys(CITIZEN_I18N.hi.supplies).sort(), enSupplyKeys);
});
