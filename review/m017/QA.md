# M017 candidate verification

Base 33c3feb. All checks ran in isolated workspaces with synthetic identities. See README.md for the staging boundary and resume steps.

## Automated checks

- TypeScript passed with `tsc --noEmit --incremental false`.
- `vitest run --config review/m017/vitest.config.mts` passed 263 tests across 25 files, including ten M017 cases. These cover the millisecond boundary in Tunis, invalid and unauthorized snapshots, growth and pixel bounds, contact, carry while moving, following a winding hill path, exploration and returning with a flower.
- `node --test review/m017/hook.test.mjs` passed both synthetic wrapper checks. No restored chapter was used.
- The isolated HTML build passed. It refused Vercel production, Netlify production and absent opt-in (flag false). A separate Next.js webpack build of the available public source passed. Its static chunks contained none of the sampled M017 texture, action or checkpoint markers. The private output check explicitly skipped. This is not a release clearance.

## Actual Phaser rehearsal

Run `python review/m017/browser.py` with Python Playwright and Chromium after the isolated build. Set CHROMIUM_BIN for a custom executable. The test writes screenshots to qa17.

- Chromium Canvas at 390×844, 844×390 and 1366×768 passed. No outgoing HTTP requests or uncaught page errors observed. Review buttons met the 44 CSS pixel height check. Mobile joystick pointer drag and keyboard arrows moved the adult and the companion followed with zero reported blocked placements.
- Without acceleration at 390×844, the clock started at 00:12:00. At 00:14:55 the character state was empty and the comparison button hidden. At 00:15:00 the first visible state was Follow / Curious. The three-minute run produced no page or network errors.
- At 30× the child first appeared at 00:15:00 in all three views. Repeated the captures after adding the traveling light. Landscape M016 and M017 show the same Follow idle location (467, 134) at 00:15:10. The M016 switch compares art with common M017 behavior.
- Exercised both adult targets, switched playable role, tested solo hug and restored a nap through Reconnect. Selected all 15 choices in portrait. Checked the star tap counter in landscape. Recorded the entrance, hug, shy release, wave, peekaboo, flower return, handhold while moving, carry and sleep. The 28.77 second silent video is a real canvas capture before the last light adjustment. All 863 frames decoded. The comparison and final three-viewport captures include that adjustment.

## Remaining verification

The second player is simulated. Reconnect exercises session recovery in the demo. Phone sizes use emulation. Physical devices, WebGL performance, two authenticated clients, real persistence, server responses around the release instant and the restored story choreography remain unverified. Run the trusted staging checklist in README.md before considering a release. Keep this branch separate from main.
