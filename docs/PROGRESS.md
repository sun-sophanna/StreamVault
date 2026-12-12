# Progress

- Done: Phases 0–17, including 5B Telegram import, catalog, search, and public site.
- Done: Phase 18A-1/2 shadcn kit, theme tokens, AdminLayout, navigation, and reusable admin components.
- Done: Phase 18A-3 Dashboard, Library, Import, Media list and wizard, Site settings, Users, and Roles migrated and committed page by page.
- Done: Gallery reorder uses @dnd-kit; temporary /admin/ui-test and unused AdminShell removed.
- Decision: Preserve existing API hooks and mutation behavior while using shared shadcn admin controls.
- Verification: lint, typecheck, build, and km/en translation check pass; tests 17 passed, one Telegram test skipped.
- Build note: Vite reports large chunks for HLS and the main bundle.
- Next: Migrate remaining legacy admin views (Collections, Genres, Trash, Jobs, Audit) and nested media editors.
- Known issue: Visual browser inspection unavailable; public website still awaits its planned UI pass.
