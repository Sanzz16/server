'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const originalLoad = Module._load;
const state = new Map();
const clone = (value) => value == null ? value : structuredClone(value);
const util = {
  getJson: async (key) => clone(state.get(key)),
  fail: (res, status, error) => { res.statusCode = status; res.body = { ok: false, error }; return res.body; },
  send: (res, status, body) => { res.statusCode = status; res.body = body; return body; },
};
Module._load = function (request, parent, isMain) {
  if (parent?.filename.endsWith('/server/api/app.js') && request === '../lib/util') return util;
  return originalLoad.call(this, request, parent, isMain);
};
const appHandler = require('../api/app');
Module._load = originalLoad;
const response = () => ({ setHeader(name, value) { this.headers ||= {}; this.headers[name.toLowerCase()] = value; } });

test.beforeEach(() => {
  state.clear();
  state.set('app:status', { update: { enabled: true, earlyAccessUrl: 'https://example.test/early' } });
  state.set('app:changelog', { md: '## v1.0.0', updatedAt: 1000 });
  state.set('app:announcements', [
    { id: 'new', title: 'Berita terbaru', description: 'Isi berita', author: 'Sanzz16', important: true, createdAt: 2000, deletedAt: 0 },
    { id: 'old', title: 'Berita lama', description: 'Isi lama', createdBy: 'owner', createdAt: 1000, deletedAt: 0 },
    { id: 'deleted', title: 'Dihapus', description: 'Tidak boleh tampil', createdAt: 3000, deletedAt: 4000 },
  ]);
});

test('Vercel app feed exposes active development news and excludes legacy Early Access', async () => {
  const res = response();
  await appHandler({ method: 'GET' }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.news.map((item) => item.id), ['new', 'old']);
  assert.equal(res.body.news[0].Important, true);
  assert.equal(res.body.news[0].Author, 'Sanzz16');
  assert.equal(res.body.news[0].Date, 2);
  assert.equal(res.body.news[1].Author, 'owner');
  assert.equal('earlyAccessUrl' in res.body.update, false);
  assert.equal(res.body.changelog.md, '## v1.0.0');
});
