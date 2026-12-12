# Progress

- Done: Phases 0–17 and Phase 18A admin kit and page migrations.
- Done: Public site uses shadcn, Embla, Vidstack, cinema theme, responsive listings and title pages, and saved HLS/player preferences.
- Decision: Public routes keep existing API contracts, i18n, light/dark themes, and settings-based branding.
- Phase 18B done: User fields, custom roles, permission guards, role matrix, account status enforcement, and audited admin actions.
- Phase 18B done: Paginated Users page with filters, saved views, drawer, invites, sessions, CSV export, and bulk actions; self-service account and avatar pages.
- Decision: SMTP is optional via `SMTP_*` and `WEB_PUBLIC_URL`; invite and reset links use hashed expiring tokens. Legacy role and disabled fields remain for login compatibility.
- Verification: User migrations applied locally; API E2E passes for invite, reset, sessions, avatar, search, export, and bulk suspension.
- Next: Configure SMTP in deployment and smoke-test delivery with the production mail provider.
