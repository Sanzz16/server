'use strict';

// Minimal request/response adapter for running the same handlers behind a VPS
// reverse proxy. It deliberately keeps all state in the configured Redis and
// object storage; no chat data is held in this process's memory.
const http = require('node:http');
const { URL } = require('node:url');

const routes = {
  '/api/auth': require('./api/auth'),
  '/api/profile': require('./api/profile'),
  '/api/upload': require('./api/upload'),
  '/api/apk-upload': require('./api/apk-upload'),
  '/api/chat': require('./api/chat'),
  '/api/community': require('./api/community'),
  '/api/invites': require('./api/invites'),
  '/api/listen': require('./api/listen'),
  '/api/owner': require('./api/owner'),
  '/api/spotify-playlist': require('./api/spotify-playlist'),
  '/api/statuses': require('./api/statuses'),
  '/api/app': require('./api/app'),
};
const ALIASES = {
  '/api/status': '/api/app',
  '/api/stickers': '/api/community',
  '/api/announcements': '/api/community',
  '/api/feedback': '/api/community',
};
const HANDLER_NAMES = { '/api/stickers': 'stickers', '/api/announcements': 'announcements', '/api/feedback': 'feedback' };
const MAX_BODY = 6 * 1024 * 1024;

function json(res, status, value) {
  if (res.writableEnded) return;
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'strict-origin-when-cross-origin' });
  res.end(JSON.stringify(value));
}

const server = http.createServer(async (incoming, outgoing) => {
  const parsed = new URL(incoming.url || '/', 'http://127.0.0.1');
  const path = ALIASES[parsed.pathname] || parsed.pathname;
  const handler = routes[path];
  if (!handler) return json(outgoing, 404, { ok: false, error: 'Endpoint tidak ditemukan.' });

  const query = Object.fromEntries(parsed.searchParams.entries());
  if (HANDLER_NAMES[parsed.pathname] && !query.__handler) query.__handler = HANDLER_NAMES[parsed.pathname];
  const chunks = [];
  let total = 0;
  try {
    for await (const chunk of incoming) {
      total += chunk.length;
      if (total > MAX_BODY) return json(outgoing, 413, { ok: false, error: 'Request terlalu besar.' });
      chunks.push(chunk);
    }
    const text = Buffer.concat(chunks).toString('utf8');
    let body = {};
    if (text) {
      try { body = JSON.parse(text); }
      catch { return json(outgoing, 400, { ok: false, error: 'JSON tidak valid.' }); }
    }

    const req = Object.assign(incoming, { query, body });
    const res = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      setHeader(name, value) { outgoing.setHeader(name, value); return this; },
      send(payload) {
        if (outgoing.writableEnded) return this;
        if (!outgoing.hasHeader('content-type')) outgoing.setHeader('content-type', 'text/plain; charset=utf-8');
        outgoing.statusCode = this.statusCode;
        outgoing.end(payload);
        return this;
      },
    };
    await handler(req, res);
    if (!outgoing.writableEnded) json(outgoing, 204, {});
  } catch (error) {
    console.error('VPS API request failed:', error && error.message ? error.message : 'unknown error');
    json(outgoing, 500, { ok: false, error: 'Internal server error.' });
  }
});

const port = Math.max(1, Number(process.env.PORT || 8080));
server.listen(port, '0.0.0.0', () => console.log(`Santrix Community API listening on :${port}`));
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => server.close(() => process.exit(0)));
