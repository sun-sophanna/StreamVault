# Personal Mode feasibility (2027-01-01)

## Decision

Keep the existing Neon PostgreSQL database, TypeORM migrations, and NestJS Server Mode. Add an independent Hono Worker for single-owner metadata and personal-state requests. Use Neon's HTTP serverless driver against the **existing tables**; do not generate Drizzle or TypeORM migrations from the Worker. Drizzle's type-safe query builder is useful later, but mapping the current TypeORM schema twice creates avoidable drift. Worker secrets hold the Neon URL, owner identity, and authentication secrets. IndexedDB may cache thumbnails and responses only.

## Existing contracts and preservation

| Feature | Personal Mode path | Constraint |
| --- | --- | --- |
| Albums, models, categories | Read the existing `albums`, `album_items`, `album_models`, `album_categories`, and map tables; preserve their UUIDs, JSONB translations, statuses, cursor order and relations | No schema copy or migration |
| Catalog, feed, search | Can read existing `media`, translations, genres, collections and gallery tables | Full Nest response parity needs a separate implementation pass |
| Favorites and watch progress | Read/write existing `favorites` and `watch_progress` rows under one verified owner ID | Enforce ownership in every SQL statement |
| Existing image variants | Retain file IDs and Telegram message locations in Neon; browser can cache retrieved thumbnails in IndexedDB | Private Telegram media requires the owner's Telegram session |
| Playback | Native Telegram link is the default fallback; direct browser MTProto retrieval needs a compatibility and security test on desktop and Mini App | A private group with only the owner cannot provide media to other viewers |
| Upload, import, image variants, HLS, ffprobe, bot and queues | Remain in NestJS Server Mode | No Redis, BullMQ, FFmpeg or large video proxy in the Worker |

## Feasibility limits

- A $0 monthly bill is a **target, not a guarantee**. Workers Free currently allows 100,000 requests/day and 10 ms CPU/request. Neon Free currently allows 100 CU-hours, 1 GB storage and 5 GB public network transfer per project/month. Exceeding quotas can interrupt service. Monitor both dashboards before relying on the mode.
- Browser MTProto is supported by GramJS in principle, but the project's installed `teleproto`/GramJS browser bundle, Telegram WebSocket access, Mini App WebView behavior, large-file seeking, and session storage have not been verified here. Never put the existing storage-account session in Worker responses, web bundles, or shared local storage. Require the owner to authenticate to Telegram on each device if direct retrieval is enabled.
- The owner-only group rule makes public viewing of private Telegram files impossible through direct browser MTProto. Native Telegram links also require group membership. Keep Server Mode for multi-user viewing.
- The new Worker must not run TypeORM migrations. Continue applying the repository's migrations with the Nest tooling. The unapplied album Telegram sync migration from the previous phase remains a separate deployment step.
- For the first Worker slice, retain the existing website's API URL and Server Mode behavior by default. Switch selected Personal Mode endpoints only after contract and browser-media tests pass.

## Browser MTProto acceptance gate

Test an isolated owner session on desktop Chrome and Safari, iOS Telegram Mini App, and Android Telegram Mini App. For each, verify WebSocket connection, login/2FA, reconnect, thumbnails, a 720p video seek, a large video seek, background/resume, and account logout. Measure memory and data transfer. Keep the session encrypted at rest with a device-local key or require sign-in again; never reuse the server storage-account session. If any device fails, use the authenticated `nativeTelegramUrl` returned for the item and open Telegram itself. The Worker must never fetch or relay video bytes. No production web switch occurs until this gate and full API contract coverage are complete.

## Sources

- [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Neon Free plan](https://neon.com/docs/introduction/plans)
- [Neon Hono connection guidance](https://neon.com/docs/guides/hono)
- [GramJS browser setup](https://gram.js.org/)
