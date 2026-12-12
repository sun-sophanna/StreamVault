# Progress

- Done: Phases 0–17, including Telegram import, catalog, search, and public site.
- Done: Phase 18A shadcn kit, theme, AdminLayout, shared admin components, and main admin page migrations.
- Done: Public UI pass with compact hero, dedicated film browse landings, Embla carousels, and Vidstack playback.
- Done: Public dialogs, sheets, dropdowns, tooltips, toasts, and season tabs use shadcn primitives.
- Done: Player quality uses Vidstack's default settings menu, reports live rendition state, and keeps a disabled control with a hint for single rendition or direct streams.
- Done: HLS stream tokens are embedded in the master URL path so relative variants and segments inherit authorization; signed direct range streaming remains available.
- Done: Server converts UTF-8 SRT to WebVTT; player supports subtitle language, local files, cue delay, caption styling, and saved preferences in local storage and the user profile.
- Decision: Retain the 10-minute, user-bound stream token and existing watch progress behavior; only generated HLS URL shape changes.
- Verification: API and web typecheck, targeted ESLint, translation parity, builds, web test, and API suite pass (19 passed, 1 existing skip).
- Next: Apply the player preferences migration in deployment and verify rendition switching and caption placement in a browser with HLS media.
