# M007.2 — observed test results (23 December 2026)

Environment: Linux sandbox, Node 22.23, PostgreSQL 15, production build, headless Chromium with software rendering, synthetic accounts, disposable databases. No production system, real account or private content was used.

| Check | Result |
|---|---|
| `next typegen`, `tsc --noEmit`, `next build` | pass |
| `eslint .` | 0 problems (6 on the previous main) |
| Unit tests | **50/50** — the 25 earlier tests are unmodified and pass, 25 are new |
| `invitation-login.mjs` | 10/10, file unmodified |
| `midnight-browser.mjs` (60 s rehearsal) | 8/8 groups |
| `gallery-browser.mjs` | 8/8 groups |
| `activities-browser.mjs` (new) | 11/11 groups |

The two earlier browser suites were changed in two ways only: button texts now come from `src/i18n/tn.ts`, and the "world_state unchanged" comparison ignores the new `m0072:*` rows.

**New suite, two sessions (desktop + 390×844 touch):** refusal and acceptance of requests, pose alignment, hand-in-hand led by the touch joystick, dance, flower counted once, café roles and shared finish, answers hidden until both reply, garden, home, pier seats, refresh while seated, wall correction, midnight secrecy, no automatic chat, idle request budget, no page errors.

## Performance, original vs this version
Same machine, one after the other, no GPU, so only the comparison is meaningful. Runs vary by roughly ±10%.

| Scene | fps before → after | script per frame |
|---|---|---|
| 1100×750 day | 33.2 → 36.5 | 1.08 → 0.79 ms |
| 1100×750 night | 25.3 → 21.3 | 1.17 → 1.27 ms |
| 390×844 night | 59.0 → 52.7 | 1.03 → 1.07 ms |

Desktop day is slightly faster; night is 10–15% slower in software rendering (the light map). Idle requests in 10 s: 58 for **one** client before, 22 for **both** now.

## Problems found by testing and fixed
- Hand-holding could let go by itself, depending on frame timing.
- Two people pressing "next card" together skipped a card.
- The first pixel font made 5 look like S and 7 like 1, unreadable in Arabizi. Replaced with Jersey 15.
- Slow devices walked more slowly. The night sky hid the couple in the finale. The pier left an empty strip on some widths, and controls covered it on phones.

## Not verified
- Physical phones, tablets, Safari/Firefox, two real networks, long sessions, Netlify itself.
- Music and effects run without errors, but nobody has listened to them yet.
- The Arabizi was written to your guidance, not reviewed by a native speaker other than you. Please read it once in the game.

Screenshots: [`docs/screenshots/m007.2`](screenshots/m007.2) — real gameplay, including two "before" images.

## Repeat the browser suites
```bash
npm install --no-save --package-lock=false playwright && npx playwright install chromium
export SWY_TEST_DATABASE_URL=postgresql://USER:PASSWORD@127.0.0.1:5432/arena_test   # empty local DB
npm run build && node tests/integration/activities-browser.mjs
```
Run the suites one at a time; they are timing-sensitive on a busy machine.
