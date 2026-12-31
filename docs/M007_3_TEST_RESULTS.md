# M007.3 — Observed integration results (23 December 2026)

Candidate: develop-multiplayer-cinema-feature.zip (owner selected). Built against main d33ec4e. Original generated test reel rendered locally from the included script: 120 seconds, both MP4 and WebM, with original synthesized audio. No private source material.

- TypeScript PASS; ESLint PASS; 94/94 unit tests PASS; preview and production builds PASS.
- Two independently authenticated Chromium sessions (desktop + mobile viewport) against a disposable localhost PostgreSQL 16 database: all cinema browser checks passed.
- Largest inter-screen drift over 20 seconds: 0.081 s; to server: 0.138 s; zero hard seeks.
- Remote pause: 944 ms; remote play: 1047 ms.
- Verified entry, seating, opening, selection, pause/resume, seek, simultaneous and duplicate commands, chat/reactions, expanded/fullscreen views, refresh, autoplay sound recovery, five-second network loss, leave/late join, popcorn, end/replay, direct HTTPS link with local range-serving test fixture, empty-room pause.
- Unauthenticated, malformed, outside-room, and disallowed URLs rejected. Existing fixture world rows and journal preserved; midnight target unchanged; no added tables. No page errors.
- Isolated demo tested on desktop and mobile viewport with actual 120-second file playing and pausing.

External YouTube video playback, physical phones on two different networks, and production Netlify are not established by these tests. No real player data was touched.

Reproduce: generate test reel with node scripts/make-test-reel.mjs if missing, npm ci, npm run build, then run tests/integration/cinema-browser.mjs with a disposable localhost arena_test PostgreSQL database and Playwright installed, as described in the test file.
