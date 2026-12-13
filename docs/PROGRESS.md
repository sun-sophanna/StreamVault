# Progress

- Done: Phases 0–17, Phase 18A admin kit and migrations, and the public site redesign with shadcn, Embla, and Vidstack.
- Phase 18B done: User fields, custom roles, permission guards, audited actions, and status enforcement.
- Phase 18B done: Users page, invites, sessions, bulk actions, and self-service account and avatar pages.
- Decision: SMTP is optional via `SMTP_*` and `WEB_PUBLIC_URL`; hashed invite/reset links expire. Legacy login fields remain compatible.
- Verification: User migrations applied locally; API suite passed 28 tests (1 Telegram integration skipped), and 10 browser mock tests pass.
- Telegram browser: API folder, chat, topic, media, signed image, reference/copy add, link, and draft routes reuse Phase 5B paths without downloading full media.
- Decision: Browse results use short Redis TTLs; avatars and thumbnails use disk cache, ETag, and five-minute user-bound image URLs. Set `API_PUBLIC_URL` in deployment.
- Next: Smoke-test Telegram folder and forum access with a joined MTProto account; configure SMTP and verify mail delivery.
