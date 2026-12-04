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
