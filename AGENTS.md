# StreamVault repository rules

## Project

StreamVault is a media library that uses Telegram channels as file storage. It includes a file manager and catalog admin, and a movie-style streaming website that also runs as a Telegram Mini App.

## Stack and layout

- pnpm monorepo.
- `apps/api`: NestJS, TypeORM, PostgreSQL, Redis, BullMQ, GramJS (Telegram MTProto), grammY (bot).
- `apps/web`: React, Vite, TypeScript, TanStack Query, React Router, Tailwind CSS, shadcn/ui, i18next.
- `packages/shared`: shared TypeScript types, enums, and permission keys.
- Feature layout: `apps/api/src/<feature>/` (module, controller, service, entity, dto) and `apps/web/src/features/<feature>/` (components, hooks, api).

## Commands

Verify these against package.json before relying on them, and fix this section if they differ.

- Install: `pnpm i`
- API dev: `pnpm --filter @streamvault/api start:dev`
- Web dev: `pnpm --filter @streamvault/web dev`
- Test one file: `pnpm --filter @streamvault/api test -- <file>`
- Full check (once at the end of a phase): `pnpm lint && pnpm typecheck && pnpm test && pnpm build`

## Code rules

- TypeScript strict mode everywhere. No `any`.
- API: one Nest module per feature, DTOs validated with `class-validator`.
- Schema changes only through TypeORM migrations. Keep `synchronize` set to `false`.
- API config through `@nestjs/config` with validated environment variables.
- Web: feature folders, one TanStack Query hook per API endpoint.
- No hardcoded user-facing strings. Use i18next keys with both Khmer (`km`) and English (`en`) files.
- Use Noto Sans Khmer for Khmer text with a line height of at least 1.6.
- All UI must work in dark and light mode and on phone, tablet, and desktop widths.
- Prefer shadcn/ui components and existing shared components over new custom ones.
- Never commit secrets or log tokens and Telegram sessions. Provide `.env.example` files.

## Working efficiently

- Read only the files you need. Ignore `node_modules`, `dist`, `coverage`, and lockfiles.
- For a new feature, copy the structure of an existing similar module instead of inventing a new pattern.
- Use generators (`nest g`, `shadcn add`, TypeORM migration generate) instead of hand-typing boilerplate.
- Keep changes small and focused. Do not refactor unrelated code or change API contracts unless asked.
- If the task is too large, do the first part, then say what remains instead of rushing.
- Do not repeat large files or logs in your answers.

## Task completion

- While working, run only the tests, lint, and typecheck for the files and app you changed.
- Run the full check once at the end of a phase and report results, including any checks that could not run.
- Update `docs/PROGRESS.md` at the end of each phase with decisions made, what is done, and the next step (maximum 10 lines).
- Final answer: at most 10 lines covering files changed, commands run, results, and the next step.
