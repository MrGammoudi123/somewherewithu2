# Release acceptance checklist (0 / 16 verified)

An item is checked only when evidence (screenshot, log, recording) is linked.

| # | Criterion | Status | Evidence |
|---|---|---|---|
| 1 | Both players connect from separate devices | ⬜ | |
| 2 | Movements synchronize correctly | ⬜ | |
| 3 | No broken collision / invisible walls | 🟡 | unit test: every location reachable (`tests/unit/map.test.ts`); manual walk-through pending |
| 4 | Couple animations align | 🟡 | implemented (shared anchor); needs two-device recording |
| 5 | Private auth rejects unauthorized users | 🟡 | implemented; add integration test for 401s |
| 6 | Progress survives refresh | 🟡 | position/name/look/journal persisted; verify on device |
| 7 | Reconnect after network interruption | 🟡 | back-off loop implemented; airplane-mode test pending |
| 8 | Mobile touch controls | 🟡 | joystick implemented; real phone test pending |
| 9 | Desktop controls | 🟡 | WASD/arrows/Enter chat; verify |
| 10 | Stable performance on target devices | ⬜ | |
| 11 | Audio/video sync verified | ⬜ | audio + cinema not built yet |
| 12 | Midnight event triggers correctly | ⬜ | M007 |
| 13 | Midnight event replayable | ⬜ | M007 |
| 14 | Personal content remains private | 🟡 | gitignore + env-only secrets; pending seed pipeline |
| 15 | Production URL works over HTTPS | ⬜ | |
| 16 | Full two-player rehearsal | ⬜ | |

## Launch-day runbook (Dec 31)
1. `/api/health` green · 2. secrets rotated · 3. rehearsal clock off · 4. send invitation · 5. be on the bridge before she arrives.
