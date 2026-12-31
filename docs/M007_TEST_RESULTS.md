# M007 — observed test results

Tested 22 December 2026 on the exact M007 implementation in this branch.
Base main: `396a045153acf9d7a57b2bd221c3ecea6cfe15bd`.
Local production Next.js 16.4.6 server, disposable PostgreSQL 16.16,
headless Chromium and two independent Playwright browser contexts.
All database writes used synthetic accounts and a temporary schema.

| Check | Result |
| --- | --- |
| TypeScript (`npm run typecheck`) | PASS |
| Existing + new unit tests (`npx vitest run`) | PASS — 21/21 across 3 files |
| Production build (`npm run build`) | PASS |
| Existing invitation HTTP integration | PASS — 10 checks including both accounts, old/invalid rejection, rate limit, atomic hash rotation, session and saved-data preservation |
| M007 authenticated browser contexts; guest and anonymous start rejected | PASS |
| Real keyboard movement/sync and shared Journal UI; prior journal visible | PASS |
| Shared 60-second target, guest JS clock +4 days, idempotent start | PASS |
| Both players light their bridge halves and walk around fountain to hill | PASS |
| Refresh and temporary guest network loss preserve target | PASS |
| Both see the confirmed reveal; 390×844 guest HUD fits viewport | PASS |
| Late refresh shows memory; local replay does not reopen host reveal | PASS |
| No rehearsal world-state writes; both journal entries retained | PASS |
| Rehearsal disabled: original real target and start rejected | PASS |

The first browser run timed out on a fountain navigation waypoint. The route
was corrected and the entire browser test rerun successfully. Existing CI
configuration was not altered. The two browser contexts ran on one machine;
the mobile viewport was emulated and movement was exercised with keyboard,
not a physical touch device.

Not verified: actual Arena/live PostgreSQL data, two real devices/networks,
physical mobile touch/performance, an actual login after being absent for the
entire event, or the real calendar date rollover. The late refresh and replay
were verified, and the event phase/target is independent of either lantern
flag. No real invitation codes/private message, deploy, or publish script
was used. Test commands and local rehearsal instructions: [M007_MIDNIGHT.md](M007_MIDNIGHT.md).
