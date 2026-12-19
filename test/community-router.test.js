'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const community = require('../api/community');

test('community router forwards the original request to its whitelisted handler', async () => {
  let received;
  const router = community.createRouter({
    feedback: async (req, res) => { received = req; res.handled = true; },
  });
  const req = { method: 'GET', query: { __handler: 'feedback', action: 'mine' }, body: { keep: true } };
  const res = { setHeader() { return this; }, status() { return this; }, send() { return this; } };
  await router(req, res);
  assert.equal(received, req);
  assert.equal(res.handled, true);
});

test('community router rejects missing, repeated, and unknown route selectors', async () => {
  const router = community.createRouter({ feedback: async () => assert.fail('unknown handler must not run') });
  for (const query of [{}, { __handler: ['feedback', 'stickers'] }, { __handler: '../lib/util' }]) {
    const res = {
      status(code) { this.code = code; return this; },
      setHeader() { return this; },
      send(value) { this.body = JSON.parse(value); return this; },
    };
    await router({ query }, res);
    assert.equal(res.code, 404);
    assert.equal(res.body.ok, false);
  }
});
