# Personal Mode API (experimental)

This Cloudflare Worker is an optional, single-owner API alongside NestJS Server Mode. It reads and writes the **same Neon PostgreSQL tables**. It does not own schema migrations and does not run Redis, BullMQ or FFmpeg. The existing website keeps using NestJS until its Personal Mode client and browser Telegram media compatibility tests are complete.

## Configure

1. Keep the current TypeORM migrations as the sole schema source. Apply pending migrations with the existing API tooling before deploying this Worker. The Worker never creates or alters tables.
2. Find the owner's existing `users.id` and email in Neon. Generate a random access key of at least 32 characters and a separate random token secret. Store the SHA-256 **hex digest** of the access key, never the key itself, as `PERSONAL_ACCESS_KEY_SHA256`.
3. Set the following with `wrangler secret put NAME`: `DATABASE_URL`, `PERSONAL_OWNER_USER_ID`, `PERSONAL_ACCESS_KEY_SHA256`, `PERSONAL_TOKEN_SECRET`, and `ALLOWED_ORIGIN`. Use the exact public website origin for `ALLOWED_ORIGIN`. The database URL must be a Neon serverless HTTP-compatible connection string. Do not put any secret into `wrangler.jsonc` or Vite variables.
4. For local development, copy `.dev.vars.example` to `.dev.vars` and fill it locally. That file is gitignored. Run `pnpm --filter @streamvault/personal-api dev`.
5. Run `pnpm --filter @streamvault/personal-api typecheck`, `test`, and `build`. `build` is a dry run. Deploy only after the browser media path is verified.

## Local browser preview

With the Worker running on port 8787, run `pnpm --filter @streamvault/web dev --port 5173` and open `http://localhost:5173/personal-preview.html`. Sign in with the configured owner's email and the local access key. The preview is a separate development-only HTML entry and is excluded from the production web build. It reads albums and categories from this Worker. Album items resolve their Telegram location from the linked file when the item itself has no coordinates. It does not change the main site's API routing. Set `VITE_PERSONAL_API_URL` in `apps/web/.env` if the local Worker uses another address, and set the Worker's `ALLOWED_ORIGIN` to the exact web origin. The access key and access token are kept in memory by the preview and cleared on sign-out or reload.

To see private media, open an album and connect the **same Telegram account that can access its storage chats**. Enter your own Telegram application API ID and hash from `https://my.telegram.org`, then submit the phone, code, and optional two-step password prompts. The preview uses Teleproto over the browser's WebSocket and a memory-only session; it never sends Telegram credentials or the session to the Worker. Visible thumbnails load directly from Telegram. A video of up to 32 MiB can be downloaded into a muted inline player after pressing Play. Larger videos, inaccessible chats, or failed browser downloads use the native Telegram link. Sign out of Telegram with the Disconnect button. Browser login and media transfer still need hands-on verification with the owner's account and target devices; `pnpm --filter @streamvault/web build:personal-preview` verifies the separate browser bundle.

`POST /auth/login` accepts `{ "email": "owner@example.com", "password": "<random access key>" }`. It returns a 15-minute access token and a rotating 7-day refresh token. The token is tied to an existing `auth_sessions` row and the owner's `auth_token_version`; logout revokes that session. Every non-auth route checks the owner and active status. CORS accepts only `ALLOWED_ORIGIN`.

Implemented metadata routes: `GET /albums/home`, `/albums/categories`, `/albums`, `/albums/:slug`, `/albums/:slug/items`. Item responses contain existing file IDs, Telegram coordinates, and a private `nativeTelegramUrl` fallback, not proxied media. Implemented personal-state routes: `GET /favorites`, `POST /favorites/:mediaId/toggle`, `PUT /watch/progress`, `GET /watch/continue`, and `GET /watch/history`.

## Current boundary

The Worker does not serve images or stream videos. The browser must authenticate as the owner to Telegram to retrieve private files directly; this has not passed compatibility testing. A native Telegram link is the fallback for the owner. Other viewers cannot see private media while only the owner belongs to the Telegram groups. Use Server Mode for public or multi-user playback, uploads, imports, HLS, image generation, bot jobs, and admin workflows.

The $0 goal depends on remaining within [Workers Free limits](https://developers.cloudflare.com/workers/platform/limits/) and [Neon Free limits](https://neon.com/docs/introduction/plans). Check usage dashboards; this setup does not guarantee a zero bill or uninterrupted service.
