# StreamVault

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
`apps/api/.env` and `apps/web/.env.example` to `apps/web/.env`. Start
PostgreSQL and Redis with `docker compose up -d`, then run `pnpm dev`.
The API serves `GET /health` on port 3000 and Vite serves the website on
port 5173.

Run `pnpm build`, `pnpm lint`, `pnpm typecheck`, and `pnpm test` from the
repository root.

## API database and authentication

Set the API variables in `apps/api/.env` using its example file. Use distinct,
random values of at least 32 characters for the access and refresh JWT secrets.
The JWT TTL values are durations in seconds. Run
`pnpm --filter api migration:run` before starting the API. For later schema
changes, generate a migration with
`pnpm --filter api migration:generate src/database/migrations/Name`, then
review and run it. Use `pnpm --filter api migration:revert` to undo the last
migration.

The API provides registration, login, refresh, logout, and current-user
endpoints under `/auth`. The first registered account becomes an admin;
subsequent accounts are viewers. `GET /auth/users` is restricted to admins.
Interactive API documentation is available at `/docs`.

## Telegram storage

For bot storage, set `TELEGRAM_BOT_TOKEN` and the numeric
`TELEGRAM_STORAGE_CHAT_ID` in `apps/api/.env`. Give the bot permission to post
and delete messages in that chat or channel. The API creates its storage channel
record when first needed; no access hash or string session is required. Files
are split into 5 MB documents so every part can be downloaded through the
hosted Bot API. `TELEGRAM_ALLOWED_CHAT_IDS` and `TELEGRAM_BOT_USERNAME` are
reserved for bot-command features and are not used by storage operations.
The hosted Bot API only allows deleting messages sent less than 48 hours ago,
so old bot-stored files cannot be removed through this API.

For GramJS user-session storage, create a Telegram API ID and hash at
[my.telegram.org](https://my.telegram.org), then set `TELEGRAM_API_ID` and
`TELEGRAM_API_HASH` in `apps/api/.env`. Run
`pnpm --filter @streamvault/api telegram:login` from the repository root.
Enter your phone number, Telegram code, and two-step verification password if
prompted. The command prints a string session once; put it in
`TELEGRAM_SESSION` in `apps/api/.env`. Keep this value private. Bot mode takes
precedence when both credentials are present.

Run `pnpm --filter @streamvault/api migration:run` to create the channel table.
In GramJS mode, sign in as an admin and call `POST /telegram/channels` with a
bearer access token and JSON containing `telegramChannelId`, `accessHash`, and
`title`. The Telegram account must be able to post to that channel. Both
Telegram identifiers are decimal strings. Set `isActive` to `false` to register
a channel without using it for new uploads.

The API Telegram service uploads streams in chunks, downloads inclusive byte
ranges, removes messages, and selects the active channel with the fewest used
bytes. The live integration test runs only with `TELEGRAM_LIVE_TEST=1`. In
GramJS mode, `TELEGRAM_TEST_CHANNEL_ID` can select the database UUID returned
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
