# StreamVault repository rules

## Project

StreamVault is a media library that uses Telegram channels as file storage. It includes a file manager for administrators and a movie-style streaming website.

## Stack and layout

- Use a pnpm monorepo.
- `apps/api`: NestJS, TypeORM, PostgreSQL, Redis, and BullMQ.
- `apps/web`: React, Vite, TypeScript, TanStack Query, React Router, Tailwind CSS, and i18next.
- `packages/shared`: shared TypeScript types and enums.

## Code rules

- Enable TypeScript strict mode everywhere. Do not use `any`.
- Organize the API with one Nest module per feature.
- Validate API DTOs with `class-validator`.
- Use TypeORM migrations for schema changes. Keep `synchronize` set to `false`.
- Load API configuration through `@nestjs/config` and validate environment variables.
- Organize the web app into feature folders.
- Create one TanStack Query hook per API endpoint.
- Do not hardcode user-facing UI strings. Use i18next keys, with both Khmer (`km`) and English (`en`) translation files.
- Use Noto Sans Khmer for Khmer text and a line height of at least 1.6.
- Never commit secrets. Provide `.env.example` files for required environment variables.

## Task completion

- Keep changes small and focused.
- After each task, run lint, typecheck, and tests. Report the results, including any checks that could not run.
- Explain what changed at the end of each task.
