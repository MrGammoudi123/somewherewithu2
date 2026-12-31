# M008 — Reliability and hosting efficiency

Base: M007.6 (00b21fef). The owner selected the Sonnet 5.6 candidate after visual comparison. Production remains Next.js + Phaser + PostgreSQL (Neon); Vercel Hobby is the current host. Netlify is legacy, not the release target.

## Integration
- No schema migration, database reset, secret rotation, or new runtime dependencies.
- Preserve the existing package-lock.json and public/cinema assets; the Arena source ZIP omitted these files.
- Preserve all existing production environment variables and the original exact Africa/Tunis midnight target.
- New world_state rows are m008:tab:host, m008:tab:guest, and m008:throttle:*; bookshop state includes bounded recent command IDs.
- Vercel preview is synthetic-only, and the production build disables the visual review flag even if accidentally configured.
- Login throttling uses the active hosting provider's trusted forwarded address. Do not expose or change credentials.

## Verified in an isolated local environment
Original candidate: 151 unit tests; typecheck, lint, build. PostgreSQL 16.16: 10 invitation HTTP checks and 15 two-browser integration checks before the final long virtual-clock case stalled in the test harness. The idle behavior was confirmed in a separate browser run: zero sync requests while resting, and resume on input. Network drops (5s and 30s), a competing tab, hidden-tab suspension, concurrent memory edits, server-authoritative 60s rehearsal, offline reveal and retry, late arrival, first bookshop customer, duplicate sale, and upgrade persistence passed. Three additional unit tests cover Vercel IP header selection and preview/production gating.
No physical phones, real internet multiplayer, production database, or user secrets were used in those tests; no claim of measured production cost savings.

## Release
1. Use a feature branch and PR against current main. Preserve assets and lockfile from base.
2. Require CI success and review preview before the approved merge.
3. Check Vercel deployment status and commit after merge; use existing production env, never a real-data review build.
4. Test host and guest manually from two separate devices and networks. Verify saved state, chat, reactions, cinema, countdown and bookshop. Keep the previous deployment available for rollback.
