# Progress

- Done: Phases 0–17, including 5B Telegram import, catalog, search, and public site.
- Current: Phase 18A-2 complete: shadcn AdminLayout, navigation, command search, notifications, and reusable admin components.
- Done: Phase 18A-1 shadcn/ui kit, theme tokens, dependencies, and `/admin/ui-test` gallery.
- Decision: Use shadcn's current Field component with React Hook Form and Zod for forms.
- Decision: Keep existing ThemeProvider; shadcn tokens use neutral surfaces and the site accent, with 0.75rem base radius.
- Verification: lint, typecheck, and build pass; 17 tests pass, one Telegram test skipped; km/en keys match.
- Next: Phase 18A dashboard and remaining admin views, then 18B users, Phase 19 Mini App, Phase 20 production extras.
- Known issue: Visual browser inspection unavailable; public website still awaits its planned UI pass.
