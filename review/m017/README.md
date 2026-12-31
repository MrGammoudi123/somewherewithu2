# M017 · Living character review

Based on main 33c3febc8c5a4b7140faefaf2c8e7d773c825d71. This branch changes only review/m017. The game still builds its approved M016 release. No restored code, secret, new route, database change or live client import is included.

## Play the rehearsal

Use the self-contained HTML in a browser or run these commands at the repository root with Node 24.

```sh
npm ci
SWY_VISUAL_PREVIEW=true node review/m017/build.mjs
python3 -m http.server 4173 --directory m017-out --bind 127.0.0.1
```

Open http://127.0.0.1:4173/rehearsal-preview/ and keep the static output off the live website. A fresh tab starts at 00:12 on Midnight Hill. The rail clock simulates Tunis time. Press 30× for a six-second wait, then the clock runs normally. You can walk away before the reveal. The rehearsal joins you wherever you stand. The top controls allow replay, reconnect, restarting, playing as the other adult and solo play. Reloading restores a session checkpoint. To start over select Restart 00:12.

After 00:15 press Moments and select an adult. Follow lets her choose what to do. Try waving from the existing reactions tray or showing a sad face. Hold hands and Carry move with the chosen person. For Copy me use the original reaction tray again. Tap the spark above her in Catch a star. Bring a bloom sends her to fetch a fallen flower. Choose Follow to end a nap, a carry or a handhold. The M017 button switches to the approved M016 art in place. Both use the same motion, lighting and camera to isolate the sprite changes.

## Scope

The rehearsal compiles the repository's React GameView, Phaser createGame, GameBridge, island, collision map, adults, demo network, normal controls and M010/M012/M014 hooks. Its separate entry injects the review hook in memory. Its simulated midnight is already twelve minutes past, so the automatic letter is treated as seen here. The existing replay remains available. The story provider stays synthetic. Requests use the local DemoServer. The HTML content policy blocks outgoing connections. No production API, live login or real player pair is used. The system controls for this review are English. Existing game text is retained.

The demo renderer runs the approved paintKid first. New pixel clusters are composited before the single outline pass. Animation uses action age, distance travelled, gaze and a finite pose cache. Contact follows the selected adult's feet. The simulation checks the actual map, reuses walkPath and bounds each movement substep to 1.5 pixels. The adaptive light travels with the child. In Canvas mode the review corrects Phaser's fallback blend lookup only after checking multiply support. The external game logic is unchanged.

## Private integration boundary

1. Start with a trusted isolated restore of exactly the matching chapter. Leave the original server route, credentials, encrypted release, authorization, UTC instant 2026-12-31T23:15:00Z, story commands, age and persistence intact. Never authorize the chapter from the rail, local storage, URL, client time or a calculated offset. The release endpoint must withhold the entire chapter until the server accepts the authenticated request.
2. In the staging workspace run the existing release hooks through scripts/apply-m016.mjs, then run `node review/m017/attach-after-restore.mjs` **before** compiling the protected chapter. It accepts only the M016 wrapper and both exact known calls. Only the protected art import changes. It fails on unexpected signatures. The M016 marker remains in the texture key. Run scripts/verify-m016.mjs after the build. Also check for living17 outside the protected bundle. Do not include any rehearsal files in public assets.
3. For behavior use one companion() from contract.ts per authorized scene. Call its returned update(scene, snapshot, command) with the existing server clock and accepted activity start. On null hide the child. For a scripted activity pass chapter.pose, chapter.dir and an optional synchronized action and accent. Use the returned texture key/flip at the **original** chapter anchor. When chapter is omitted the result supplies a free-roam intent. Only the existing movement authority should accept intents and replicate positions. Never have two clients commit autonomous movement. Use an accepted command ID once, preserve normal consent rules and discard the adapter at logout. Hand and arm overlays in stage.ts use the synthetic pair's positions and are illustrative. Bind contact to the real chapter's accepted anchors in the trusted checkout.
4. The private choreography and action schema were unavailable. The import patch connects art only. The typed behavior adapter has no automatic production wiring. Port the visual cues onto existing private beats after verifying timings. The staged hello, wave, approach and embrace here are review choreography with no invented story lines. Keep the original start, name, duration, skip, return and late-join conditions. Never copy the synthetic entry, demo clock, preview flags or session checkpoint into a release.
5. Before approval run a trusted two-session test of authentication, sync, growth stages, inactivity, offline return, existing activities and midnight. Confirm public HTML, chunks, maps, replay and all server responses withhold the character until unlock. Do not merge or deploy this branch.
