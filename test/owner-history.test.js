'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const originalLoad = Module._load;
const state = { role: 'owner', key: false, data: new Map(), calls: [], published: [] };
const clone = (value) => structuredClone(value);
const util = {
  ROLE_RANK: { user: 0, staff: 1, admin: 2, owner: 3 },
  ownerKeyOk: () => state.key,
  ipOf: () => '198.51.100.9',
  auth: async (req, res) => {
    if (!(req.headers.authorization || '').startsWith('Bearer ')) {
      res.statusCode = 401; res.body = { ok: false, error: 'Belum login.' }; return null;
    }
    return { user: { role: state.role, username: 'tester' } };
  },
  body: (req) => req.body || {},
  fail: (res, status, error) => (res.statusCode = status, res.body = { ok: false, error }),
  send: (res, status, body) => (res.statusCode = status, res.body = body),
  cmd: async (...args) => { state.calls.push(args); return args[0] === 'LRANGE' ? [] : 'OK'; },
  getJson: async (key) => state.data.has(key) ? clone(state.data.get(key)) : null,
  setJson: async (key, value) => { state.data.set(key, clone(value)); return 'OK'; },
};
const botSettings = {};
const chat = { publishAnnouncement: async (text) => { state.published.push(text); } };
Module._load = function (request, parent, isMain) {
  if (parent?.filename.endsWith('/server/api/owner.js')) {
    if (request === '../lib/util') return util;
    if (request === '../lib/bot-settings') return botSettings;
    if (request === './chat') return chat;
  }
  return originalLoad.call(this, request, parent, isMain);
};
const handler = require('../api/owner');
function reset() {
  state.role = 'owner'; state.key = false; state.data.clear(); state.calls = []; state.published = [];
}
async function request(method, action, body = {}, options = {}) {
  const headers = options.headers || (options.noAuth ? {} : { authorization: 'Bearer valid-session' });
  const req = { method, query: { action }, body: { action, ...body }, headers, socket: { remoteAddress: '198.51.100.9' } };
  const res = { headers: {}, setHeader(name, value) { this.headers[name.toLowerCase()] = value; } };
  await handler(req, res);
  return res;
}

test.beforeEach(reset);

test('status.get tidak lagi memublikasikan field maintenance legacy', async () => {
  state.data.set('app:status', {
    update: { enabled: true, versionName: '9.1', versionCode: 9 },
    maintenance: { enabled: true, message: 'legacy only', eta: 'later' },
  });
  const response = await request('GET', 'status.get');
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.status.update, { enabled: true, versionName: '9.1', versionCode: 9 });
  assert.equal(Object.hasOwn(response.body.status, 'maintenance'), false);
});

test('aksi maintenance tidak didukung dan tidak mengubah status rilis', async () => {
  state.data.set('app:status', { update: { enabled: true, versionName: '9.1', versionCode: 9 } });
  const response = await request('POST', 'maintenance.set', { enabled: true, message: 'Tidak dipakai', eta: '' });
  assert.equal(response.statusCode, 400);
  assert.equal(response.body.ok, false);
  assert.deepEqual(state.data.get('app:status'), { update: { enabled: true, versionName: '9.1', versionCode: 9 } });
  assert.equal(state.data.has('owner:maintenance-history'), false);
});
