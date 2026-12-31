# M007.1 — observed local verification

Base: M007 commit `4111388a2d61abbb4078ad63a4c33ef587a80b67`.
Private draft PR #1 was open and unmerged when this work began. The gallery
branch targets the M007 branch, not main.

Test environment: local production Next.js, headless Chromium in separate
Host and Guest browser contexts, synthetic credentials and disposable
PostgreSQL 16.16 with randomly named test schemas. No existing Arena
database or private data was used. Guest viewport: 390×844 with touch
emulation; its JavaScript wall clock was shifted forward four days.

Checks:
- TypeScript typecheck and production build: PASS.
- Vitest: 25/25 across 4 files (includes 4 gallery tests).
- Existing invitation regression: 10/10 HTTP checks passed, including both
  accounts, invalid codes/rate limit and preservation of existing fixtures.
- Gallery browser rehearsal: all eight groups passed on the polished room
  layout with actual input and two separate sessions; repeated successfully
  after the final camera-edge cleanup on the delivered build. See table below.
- Existing M007 browser regression: full suite passed on the first gallery
  implementation. The subsequent visual-only camera adjustment is checked
  by the final gallery rehearsal.

The first path test timed out at an existing hill lamp. The guide was
adjusted around the lamp and the full gallery run passed. A subsequent
visual review improved the gallery framing, then the automated walking
waypoint was made more robust after a second timeout due to key timing.
No assertions about the door, frames, server clock or saved data were
removed. A concurrent repeat of the existing M007 suite timed out during
its short initial keyboard movement check; the separately completed
original M007 suite was successful.

## Gallery browser results

| Check | Observed result |
| --- | --- |
| Locked before countdown and while running; attempted gallery sync before midnight corrected outside | PASS |
| Separate Host and Guest login, original and newly saved Journal entries | PASS |
| Host unlocked on confirmed 60-second target with Guest absent and both lantern flags false | PASS |
| Late Guest returned using existing session; touch entry and partner gallery presence sync | PASS |
| Independent exit/re-entry, refresh in room and reconnect preserve target | PASS |
| Three frame cards, keyboard E, touch buttons and joystick while Host card remains open | PASS |
| Local replay while Guest moves/opens card, mobile controls fit, world_state unchanged and Journal intact | PASS |
| Rehearsal disabled, original real target unchanged and forged gallery position rejected in live mode | PASS |

## Remaining verification

Live Arena, real two-device/cross-network testing, real calendar midnight,
physical mobile touch/performance and wider device layouts remain untested.
The game still uses its existing client-driven movement sync; gallery
access itself is checked against the shared server event time. No personal
photos, captions or message were added. No deployment, publishing or merge.

[Windows rehearsal and verification instructions](M007_1_MEMORY_GALLERY.md).
