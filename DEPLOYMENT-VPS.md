# Santrix Community API: VPS and Vercel failover

The Android client tries `COMMUNITY_VPS_URL` first when configured, then `COMMUNITY_SERVER_URL` (default: `https://sanzxcy-music-server.vercel.app`). It retries the second host after a network error, HTTP 429, or a 5xx response. Ordinary 4xx responses are returned to the user without retrying. An empty VPS URL leaves Vercel as the only configured host.

This does not activate or provision a VPS. Set the VPS URL in the Android build and deploy the service before distributing a build that should use it.

## VPS runtime

Use Node.js 24 and the existing `server/` directory. Install the server dependencies and start the adapter:

```sh
cd server
npm ci --omit=dev
npm run start:vps
```

The process listens on `0.0.0.0:$PORT` (default port `8080`). Put it behind a TLS reverse proxy such as Caddy or Nginx; do not expose the API over plain HTTP to Android clients. Keep the process supervised with the VPS's service manager.

Configure these environment variables on both Vercel and the VPS:

- `KV_REST_API_URL` and `KV_REST_API_TOKEN` (or the supported `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` aliases), pointing to the **same Redis database**.
- `BLOB_READ_WRITE_TOKEN`, pointing to the same Vercel Blob store. The current upload handler uses Vercel Blob even when it runs on the VPS.
- `GOOGLE_CLIENT_ID`, the OAuth Web client ID used by the Android build's `GOOGLE_WEB_CLIENT_ID`.
- `OWNER_KEY` and any other secrets required by the existing server functions. Never put these server secrets in the Android app or source archive.

The VPS adapter accepts the existing Vercel-style API routes, including the `/api/community` rewrites for stickers, announcements, and feedback. Keep the Vercel deployment configured independently as the fallback host.

## Android build configuration

Set these non-secret URLs in the build environment or `local.properties`:

```properties
COMMUNITY_VPS_URL=https://community.example.com
COMMUNITY_SERVER_URL=https://sanzxcy-music-server.vercel.app
GOOGLE_WEB_CLIENT_ID=your-web-oauth-client-id.apps.googleusercontent.com
```

The Gradle build reads those values into `BuildConfig`. If these values are absent, Google community login is disabled and Vercel remains the only chat host.

## Consistency and view-once caveats

Failover is reliable only when both hosts share the same Redis database and compatible object storage. If they use separate Redis databases, accounts, sessions, room membership, messages, sticker collections, and view-once state will diverge. If they use different blob stores, uploaded image links may not be available from the other host. No automatic data replication is implemented here.

Changing a username updates the account/session indexes and is blocked while the account has direct-message conversations. It does not rewrite older chat messages or migrate the username inside active Listen Together room metadata. After a rename, leave and rejoin active rooms; historical messages may continue to show the previous username.

A view-once photo is hidden from the chat feed and the server records each community username's first open. The photo itself is stored as a **public Vercel Blob URL**; anyone who obtains that URL outside the app may reopen or share it. This is an app-level one-open experience, not cryptographic or storage-level single-view deletion. Do not use it for sensitive images.
