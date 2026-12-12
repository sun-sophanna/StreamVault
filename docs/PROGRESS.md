# Progress

- Done: Phases 0–17 and Phase 18A admin kit and page migrations.
- Done: Public site uses shadcn primitives, Embla carousels, and Vidstack playback.
- Done: HLS token-in-path, UTF-8 SRT conversion, and saved player caption and quality preferences.
- Done: Public cinema theme, settings-based brand navbar, Browse menu, mobile drawer, and search sheet.
- Done: Movies, TV Shows, New, and genre listings share URL filters, sort pills, responsive poster grid, pagination, and infinite mode.
- Done: Title page has backdrop play action, overlapping poster, facts, gallery, episodes, cast carousel, and similar titles.
- Decision: Keep all existing public API contracts and settings-based accent; Upcoming maps to the existing newest search sort with a future-year filter.
- Verification: Public web checks pass; the local PlayerPreferences migration is applied and login now returns 401 for invalid credentials instead of a server error.
- Next: Apply the PlayerPreferences migration in other environments and visually verify public layouts and HLS playback when the browser host is available.
