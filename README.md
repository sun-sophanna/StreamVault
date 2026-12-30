# StreamVault

Production deployment, backups, restore, and security settings are documented in [DEPLOY.md](DEPLOY.md).

StreamVault is a media library that uses Telegram channels as file storage. It will provide an administrator file manager for organizing media and a movie-style website where viewers can browse and stream it.

## Planned monorepo

The planned project layout uses pnpm workspaces:

| Path              | Purpose                                                             | Stack                                                                        |
| ----------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `apps/api`        | Media and administration API, background jobs, and data persistence | NestJS, TypeORM, PostgreSQL, Redis, BullMQ                                   |
| `apps/web`        | File manager and streaming website                                  | React, Vite, TypeScript, TanStack Query, React Router, Tailwind CSS, i18next |
| `packages/shared` | Types and enums used by the apps                                    | TypeScript                                                                   |

## Development conventions

TypeScript runs in strict mode across the monorepo. The API uses feature modules, validated DTOs, validated environment configuration, and TypeORM migrations. The web app uses feature folders and TanStack Query hooks for API endpoints. All interface text is translated through i18next in Khmer and English. Khmer text uses Noto Sans Khmer with a line height of at least 1.6.

Environment variable templates belong in `.env.example` files; secrets must not be committed. See [AGENTS.md](AGENTS.md) for the full repository rules.

## Getting started

Install dependencies with `pnpm install`. Copy `apps/api/.env.example` to
`apps/api/.env` and `apps/web/.env.example` to `apps/web/.env`. Set the API's
hosted PostgreSQL URL, start Redis with `docker compose up -d`, then run
`pnpm dev`.
The API serves `GET /health` on port 3000 and Vite serves the website on
port 5173.

Run `pnpm build`, `pnpm lint`, `pnpm typecheck`, and `pnpm test` from the
repository root. API tests require Docker: the test runner starts a disposable
PostgreSQL container on a random loopback port and removes it afterward. Tests
never use the hosted database or require a persistent local PostgreSQL server.

## API database and authentication

Set `DATABASE_URL` in `apps/api/.env` to the hosted PostgreSQL connection. If
the provider supplies a direct connection separately from its pooler, set
`DATABASE_MIGRATION_URL` to the direct connection for TypeORM migrations. The
development Compose file runs Redis only. Use distinct, random values of at
least 32 characters for the access and refresh JWT secrets. The JWT TTL values
are durations in seconds. Run `pnpm --filter @streamvault/api migration:run`
before starting the API. For later schema changes, generate a migration with
`pnpm --filter @streamvault/api migration:generate src/database/migrations/Name`, then
review and run it. Use `pnpm --filter @streamvault/api migration:revert` to undo
the last migration.

The API provides registration, login, refresh, logout, and current-user
endpoints under `/auth`. The first registered account becomes an admin;
subsequent accounts are viewers. `GET /auth/users` is restricted to admins.
Interactive API documentation is available at `/docs`.

## Telegram storage

### Telegram Mini App

1. Create a bot in [@BotFather](https://t.me/BotFather), then configure its
   **Main Mini App** with the public HTTPS site URL. Set its short name if you
   want links like `https://t.me/<bot>/<short-name>?startapp=title_<slug>`.
   Enable inline mode in BotFather to share title cards from any chat. Set the
   bot's domain for the optional browser Telegram Login Widget.
2. Set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`,
   `TELEGRAM_MINI_APP_URL`, and optional `TELEGRAM_MINI_APP_SHORT_NAME` in the
   API environment. Set `VITE_TELEGRAM_BOT_USERNAME` and optional
   `VITE_TELEGRAM_MINI_APP_SHORT_NAME` when building the web app. Use the same
   bot token for Mini App and browser widget authentication. Apply migrations.
3. Serve the site and API over HTTPS. The production nginx template redirects
   HTTP to HTTPS and permits Telegram's web origins in `frame-ancestors`.
   Keep `CORS_ORIGIN` set to the exact web origin. The Mini App uses the signed
   `initData` string; the API rejects modified or more-than-one-hour-old data.
4. For local testing, run separate [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)
   for web and API: `cloudflared tunnel --url http://localhost:5173` and
   `cloudflared tunnel --url http://localhost:3000`. Set `VITE_API_URL` to the
   API tunnel, `CORS_ORIGIN` to the web tunnel, and `TELEGRAM_MINI_APP_URL` to
   the web tunnel, then restart both dev servers. Allow the web tunnel hostname
   in Vite using `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=<hostname>`.
5. Telegram's [test environment](https://core.telegram.org/bots/webapps#testing-mini-apps)
   is separate: create a test account and bot there and use its token. On
   Telegram Desktop, choose **Settings → Add Account → Test Server** using
   the documented shortcut. Production uses a production bot and HTTPS URL.

Test checklist: open `/start` and the bot menu button; sign in inside Telegram;
try Home, Search, My List, Profile, back navigation, light/dark themes, safe
areas, title sharing, portrait and HLS playback/fullscreen, and progress
resume. Test browser email login and Telegram widget login/linking separately.
Follow a series by adding it to My List, opt in to new-episode alerts on the
account page, publish a new episode, and check the bot message. Test a tampered
or expired `initData` request returns 401.

For bot storage, set `TELEGRAM_BOT_TOKEN` and the numeric
`TELEGRAM_STORAGE_CHAT_ID` in `apps/api/.env`. Give the bot permission to post
and delete messages in that chat or channel. The API creates its storage channel
record when first needed; no access hash or string session is required. Files
are split into 5 MB documents so every part can be downloaded through the
hosted Bot API. `TELEGRAM_ALLOWED_CHAT_IDS` and `TELEGRAM_BOT_USERNAME` are
reserved for bot-command features and are not used by storage operations.
The hosted Bot API only allows deleting messages sent less than 48 hours ago,
so old bot-stored files cannot be removed through this API.

For Teleproto user-session storage, create a Telegram API ID and hash at
[my.telegram.org](https://my.telegram.org), then set `TELEGRAM_API_ID` and
`TELEGRAM_API_HASH` in `apps/api/.env`. Run
`pnpm --filter @streamvault/api telegram:login` from the repository root.
Enter your phone number, Telegram code, and two-step verification password if
prompted. The command prints a string session once; put it in
`TELEGRAM_SESSION` in `apps/api/.env`. Keep this value private. Bot mode takes
precedence when both credentials are present.

Run `pnpm --filter @streamvault/api migration:run` to create the channel table.
In Teleproto mode, sign in as an admin and call `POST /telegram/channels` with a
bearer access token and JSON containing `telegramChannelId`, `accessHash`, and
`title`. The Telegram account must be able to post to that channel. Both
Telegram identifiers are decimal strings. Set `isActive` to `false` to register
a channel without using it for new uploads.

The API Telegram service uploads streams in chunks, downloads inclusive byte
ranges, removes messages, and selects the active channel with the fewest used
bytes. The live integration test runs only with `TELEGRAM_LIVE_TEST=1`. In
Teleproto mode, `TELEGRAM_TEST_CHANNEL_ID` can select the database UUID returned
by channel registration; this differs from the numeric `telegramChannelId`.

## Files and folders API

Admins and editors can manage folders through `POST /folders`, `GET /folders`,
`PATCH /folders/:id`, and `DELETE /folders/:id`. List children with
`?parentId=<uuid>`; omit it for root folders. Deleting a nonempty folder
requires `?force=true`, which also deletes its descendant files.

Use `GET /files` with optional `folderId`, `q`, `type`, `page`, `limit`, and
`sort` query parameters. `type` is a MIME prefix such as `video`; `sort` accepts
`createdAt`, `name`, or `size` with `:asc` or `:desc`. Rename or move a file with
`PATCH /files/:id`. Use `POST /files/bulk/move` and `POST /files/bulk/delete`
with an `ids` array for bulk actions.

Start a resumable upload with `POST /uploads` and JSON containing `name`,
`size`, `mime`, and optional `folderId`. Files can be at most 2 GB. Send each
chunk (at most 16 MB) to `PATCH /uploads/:id` as `application/octet-stream`
with `Content-Range: bytes start-end/total`. Chunks must arrive in order.
`GET /uploads/:id` reports `receivedBytes` for resuming. Call
`POST /uploads/:id/complete` after all bytes arrive. The response contains a
file in `uploading` status; a BullMQ worker sends it to Telegram, calculates
its SHA-256 checksum, and changes it to `ready` or `failed`. Set
`UPLOAD_TMP_DIR` to a persistent writable directory shared with the API worker.

## Import existing Telegram media

The bot needs `TELEGRAM_BOT_TOKEN` and `TELEGRAM_STORAGE_CHAT_ID`; make it an
admin of the storage channel so it can copy messages there. In development
(`NODE_ENV` other than `production` or `test`), it uses long polling. In
production, set `TELEGRAM_WEBHOOK_URL` to the public HTTPS URL ending in
`/telegram/webhook` and set a private `TELEGRAM_WEBHOOK_SECRET`. The API
registers the webhook at startup.

An admin or editor calls `POST /telegram/link-code`, then sends `/link CODE` to
the bot in a private chat within 10 minutes. The code works once. Linked users
can forward videos, video documents, and photos to the bot. The bot copies them
inside Telegram, adds them to an Inbox folder, and reports saved or duplicate
items. Albums get a short combined summary.

To scan an existing channel or group, configure `TELEGRAM_API_ID`,
`TELEGRAM_API_HASH`, and a valid `TELEGRAM_SESSION` for Teleproto. The account
must be a member of the source and storage chats. Call
`POST /telegram/import/scan` with `source` (username, joined invite link, or
ID), optional `cursor`, `limit`, `type`, `minSize`, `fromDate`, and `toDate`.
Scanning reads history and does not save files. Call
`POST /telegram/import/commit` with `source`, `messageIds`, optional `folderId`,
and `mode` (`copy` or `reference`). Copy forwards messages into storage on
Telegram's servers; reference keeps the source message and requires the
Teleproto account to stay in that chat. Poll `GET /telegram/import/jobs/:id`
for progress. Import endpoints are rate limited. Admins can register a
read-only source chat with `POST /telegram/channels` and `kind: "source"`.

`POST /stream/:fileId/token` requires an access token and returns a signed
stream URL valid for 10 minutes. `GET /stream/:fileId?token=...` supports HTTP
byte ranges and seeking, including open-ended ranges. Recently requested ranges
are cached on disk; set `STREAM_CACHE_GB` and optionally `STREAM_CACHE_DIR` in
`apps/api/.env`. `GET /files/:id/image` serves an imported image, and
`GET /files/:id/thumbnail` serves a generated 320px thumbnail or Telegram's
existing thumbnail. A BullMQ worker probes ready videos and generates a poster
at 10% of the duration plus a thumbnail. The job needs enough temporary disk
space for the video and uses bundled ffprobe/ffmpeg binaries. Run the new
TypeORM migration before starting the API. Bot-only
credentials can copy media, but Telegram's hosted Bot API limits direct file
downloads to 20 MB; large forwarded files need the Teleproto credentials for
streaming.

The admin import workspace is at `/admin/import`. Connect Telegram there,
scan a joined source channel, select media, choose a destination and copy or
reference mode, and watch job progress. The Inbox tab lists bot and storage
channel arrivals and lets admins move or delete files. Set
`VITE_TELEGRAM_BOT_USERNAME` in `apps/web/.env` to show a direct bot link.
The media editor at `/admin/media` can create a movie directly from an Inbox
video and pick imported videos and images from the library.

The file manager is at `/admin/library`. It supports folder navigation,
search, pagination, bulk actions, and an upload queue. Browser uploads use
8 MB chunks. Pause and resume use the server's saved byte offset while the
page remains open; files continue transferring to Telegram through the API
worker after the browser upload completes.

## Media catalog API

Run `pnpm --filter @streamvault/api migration:run` after updating the API. Admins
and editors manage drafts, translations, genres, seasons, episodes, subtitles,
and publishing under `/admin/catalog` (see `/docs` for request schemas). A
movie needs a ready video file and an English translation before publishing; a
series needs an English translation and at least one episode with an English
translation. Khmer
translations are optional. `GET /catalog/home`, `/catalog/media`,
`/catalog/media/:slug`, and `/catalog/media/:slug/episodes` show only published
items. Pass `?lang=km` or `?lang=en`, or send `Accept-Language`; missing Khmer
text falls back to English. Signed-in users can toggle `/favorites/:mediaId/toggle`,
save `PUT /watch/progress`, and resume from `GET /watch/continue`.

## HLS transcoding

Run `pnpm --filter @streamvault/api migration:run` before starting this API
version. Ready videos are queued for `transcode-hls` after metadata probing.
The worker makes 480p, 720p, and 1080p HLS renditions only when the source is
at least that tall. Videos below 480p keep direct signed streaming. Each job
downloads its source to a temporary directory, writes six-second HLS segments,
publishes them under a directory named for the file ID, and removes the
temporary directory. Set `TRANSCODE_CONCURRENCY` to limit simultaneous jobs.
Allow enough free space for the source plus its renditions.

Local output uses `HLS_STORAGE_PATH` (default `./.data/hls`, relative to the
API process working directory). To use S3-compatible storage instead, set
`HLS_STORAGE_DRIVER=s3` and the `HLS_S3_*` variables shown in
`apps/api/.env.example`. The S3 driver uses path-style requests for compatible
services. `POST /admin/files/:fileId/hls/retry` lets an admin or editor rerun a
failed or outdated rendition job. The file's `hlsStatus` reports `none`,
`queued`, `processing`, `ready`, or `failed`.

`POST /stream/:fileId/token` returns `hlsUrl` when HLS is ready; the watch page
prefers it and falls back to the direct signed `url` otherwise. Every HLS
playlist and segment request requires the signed token. The API rewrites
playlist links to carry the token to each rendition and segment. For local
storage behind Nginx, set `HLS_USE_X_ACCEL=true`, mount the same HLS directory
in Nginx, and adapt [the Nginx example](docs/nginx-hls.conf.example). The API
checks authorization, then Nginx serves segment bytes directly. Keep the
`/_hls_internal/` location internal. This acceleration does not apply to S3
storage. Disable query-string access logs for `/hls/` because URLs contain
short-lived signed tokens.

## Site settings and appearance

Run the latest API migration, then open `/admin/settings` as an admin. The page
controls branding images from the file library, dark/light/system theme and
accent color, ordered home sections and curated media rows, menu links, SEO,
footer, languages, maintenance and registration switches, announcements, and
player defaults. Settings are saved by group with version checks and an audit
entry. `GET /site/config` exposes the public configuration and caches it for
60 seconds; changes invalidate the API cache immediately. Visitors can switch
theme and language in the navbar; their choices are stored in local storage.

## Rich catalog model

Run `pnpm --filter @streamvault/api migration:run` before starting this API
version. Genres can have one subgenre level; browsing a parent includes media
assigned to its subgenres. Admin catalog routes now manage tags, people and
credits, media and episode image galleries, and ordered collections. Gallery
reorder accepts the full ordered list of image IDs in one `PUT` request.
Localized names and captions fall back from Khmer to English. Public catalog
detail responses include tags, people, and sorted gallery images; public
collections are available at `/catalog/collections/:slug`.

Create a draft and its English translation before setting `status` to
`scheduled` with a future `publishAt` through `PATCH /admin/catalog/media/:id`.
A BullMQ scheduler checks due media every minute and publishes valid titles.
The existing publish endpoint remains available for immediate publishing.

## Catalog search

Run `pnpm --filter @streamvault/api migration:run` before using search. The
migration installs PostgreSQL `pg_trgm` and `unaccent`, adds GIN indexes for
normalized English and Khmer titles, original titles, people, and tags, and
creates search history. The database user running migrations needs permission
to create those extensions.

`GET /catalog/search` accepts `q`, `type`, comma-separated `genreIds`,
`subgenreIds`, and `tagIds`, `yearFrom`, `yearTo`, `ratingMin`, `country`,
`language`, `audioLanguage`, `subtitleLanguage`, `quality`, `ageRating`, `sort`
(`relevance`, `newest`, `rating`, `popular`, or `title`), `page`, and `limit`.
Only published media is returned. Parent genre filters include descendants.
The response contains `items`, `total`, and genre, year, country, and quality
facet counts for the filtered result set. `GET /catalog/suggest?q=` returns
up to eight title and person matches; results are cached for 30 seconds.
Signed-in users can read or clear `/catalog/search/history`. Trending queries
at `/catalog/search/trending` include searches from the last seven days.
`GET /catalog/genres/tree` includes published title counts and is cached for
60 seconds.

For a production dataset, inspect the actual plan before tuning search. For
example, run this in `psql` after loading representative media:

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT media_id FROM media_translations
WHERE public.search_normalize(title) LIKE '%ស្នេហ៍នៅ%';
```

Check that PostgreSQL uses `IDX_search_media_title_trgm` for selective terms,
and compare execution time and buffer reads with the 100 ms suggestion
target. Very short or common terms may use a sequential scan because the
planner expects many matches. Re-run `ANALYZE` after large imports.
