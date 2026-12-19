'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const clientApi = fs.readFileSync(path.resolve(root, '../app/src/main/java/santrix/com/app/ui/screens/CommunityChat.kt'), 'utf8');
const appGradle = fs.readFileSync(path.resolve(root, '../app/build.gradle.kts'), 'utf8');
const invitePage = fs.readFileSync(path.join(root, 'public/join.html'), 'utf8');
const ownerPage = fs.readFileSync(path.join(root, 'public/owner.html'), 'utf8');
const ownerScript = fs.readFileSync(path.join(root, 'public/owner.js'), 'utf8');

test('community client routes resolve to deployed Vercel functions', () => {
  assert.ok(config.functions['api/*.js'], 'Vercel must deploy first-level api/*.js handlers');
  const functionFiles = fs.readdirSync(path.join(root, 'api')).filter((name) => name.endsWith('.js'));
  assert.ok(functionFiles.length <= 12, `Vercel Hobby supports at most 12 serverless functions, found ${functionFiles.length}`);
  const clientEndpoints = ['auth', 'profile', 'upload', 'chat', 'stickers'];
  const rewrites = new Map(config.rewrites.map((rewrite) => [rewrite.source, rewrite.destination]));
  for (const endpoint of clientEndpoints) {
    assert.ok(clientApi.includes(`/api/${endpoint}`), `Android client should use /api/${endpoint}`);
    const hasFunction = fs.existsSync(path.join(root, 'api', `${endpoint}.js`));
    const hasRewrite = rewrites.has(`/api/${endpoint}`);
    assert.ok(hasFunction || hasRewrite, `/api/${endpoint} must resolve to a function or rewrite`);
  }
  for (const endpoint of ['announcements', 'feedback', 'stickers']) {
    assert.equal(rewrites.get(`/api/${endpoint}`), `/api/community?__handler=${endpoint}`);
  }
  assert.equal(rewrites.get('/api/status'), '/api/app');
  assert.ok(functionFiles.includes('community.js'));
  assert.ok(appGradle.includes('https://sanzxcy-music-server.vercel.app'), 'APK default must target the requested Community server');
  assert.ok(invitePage.includes("const API='/api/listen'"), 'invite page must call the API on its own server host');
  const apiHeader = config.headers.find((header) => header.source === '/api/:path*');
  assert.ok(apiHeader, 'API security headers must match every /api/* route');
});

test('owner login uses the requested rounded monochrome design and preserves its auth transition', () => {
  for (const token of ['--bg:#080808', '--surface:rgba(18,18,18,.94)', '--login-primary:#f4f4f4', '.login-mode .btn.primary{background:#f3f3f3;color:#080808']) {
    assert.ok(ownerPage.includes(token), `Owner login should include design token ${token}`);
  }
  assert.ok(ownerPage.includes('border-radius:999px'), 'login tabs and primary action should be pill-rounded');
  assert.ok(ownerPage.includes('@keyframes login-arrive'), 'login card should animate in');
  assert.ok(ownerPage.includes('prefers-reduced-motion:reduce'), 'login animation must respect reduced-motion preference');
  assert.match(ownerPage, /<body class="login-mode">/);
  assert.ok(ownerScript.includes("document.body.classList.remove('login-mode')"), 'successful auth must restore the existing dashboard theme');
  assert.ok(ownerPage.includes('id="t-news"') && ownerPage.includes('Berita Pengembangan'), 'owner panel should expose the developer-news editor');
  assert.ok(ownerScript.includes("announcements.create") && ownerScript.includes("announcements.update") && ownerScript.includes("announcements.delete"), 'developer news should use authenticated Vercel owner actions');
  assert.ok(!ownerPage.includes('commit GitHub'), 'changelog UI must not claim a GitHub commit side effect');
  assert.ok(!ownerScript.includes('github&&j.github'), 'changelog UI must not display commit status');
  assert.ok(!ownerPage.includes('Early Access'), 'owner panel should not expose Early Access controls');
});
