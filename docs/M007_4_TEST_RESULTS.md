# M007.4 independent review — 23 December 2026

Candidate: owner-supplied Opus 5.6 Max ZIP (SHA-256 b299f3fc183dc7e83537c01541aab656171b65653ba8acff49f9668e9ea4cfd7), against main db329e6. Existing package-lock and both cinema media assets were restored byte-for-byte from main because the archive omitted them. No production data or live server state was accessed.

- Typecheck, ESLint, 128/128 unit tests, production build: PASS.
- Two authenticated browser sessions (desktop 1000x640 and mobile 390x844, software-rendered Chromium, disposable local PostgreSQL): seven timed shared reactions (hug, kiss, flower, laugh, high five, comfort, dance), consent, cancellation, concurrent requests and retry deduplication passed. Measured 381 samples; median animation clock difference 1 ms, maximum 22 ms, largest position difference 0.6 px.
- Original integration script stopped at a click on an aria-disabled button; physical clicking an aria-disabled (not HTML-disabled) control is possible, and the distance check passed in a targeted rerun with a forced click. Walk-away and Stop passed (457 ms for Stop).
- First late-second-tab instantaneous clock check failed. Targeted rerun measured initial 6 ms and settled 0 ms; refresh, late tab, five-second offline recovery passed. This is not proof that every immediate tab join succeeds.
- Remaining targeted tests passed: both players can lead while holding hands and traverse the café door, long disconnect releases both, all solo reactions, sadness-to-comfort, comfort while seated, outfit change, earlier world rows and journal unchanged, unchanged midnight date/schema, zero page errors, 22 idle API requests across two clients in 10 seconds.
- The full original integration script did not pass in one uninterrupted run; the individual groups above passed across separate runs. No claim of real-phone/network quality, full prior-mission browser regression, or production approval.
- Screenshots were captured from actual browser runs. Live review is isolated and uses a simulated partner; it must not connect to the production database.

Awaiting owner visual review before merge. No production deployment authorized.
