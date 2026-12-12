# Progress

- Done: Phases 0–17 and Phase 18A admin kit and page migrations.
- Done: Public site uses shadcn, Embla, Vidstack, cinema theme, responsive listings and title pages, and saved HLS/player preferences.
- Decision: Public routes keep existing API contracts, i18n, light/dark themes, and settings-based branding.
- Phase 18B in progress: User fields, system/custom roles, permissions guard, status login block, and token revocation are in place.
- Phase 18B in progress: Role CRUD with grant limits and audits, safer user role/status changes, and admin role matrix are in place.
- Decision: Legacy `user_role` and `disabled_at` remain during migration so existing login and role checks continue working.
- Verification: Local user-management migration applied; auth E2E and account-status unit tests pass.
- Next: User list filters and pagination, invites and email delivery, sessions, account self-service, bulk actions, and full user UI.
