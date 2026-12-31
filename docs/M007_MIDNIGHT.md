# M007 — Multiplayer Midnight Finale

> Since M007.2 the interface is in Tunisian Arabizi. Button names below are the original English ones: Start rehearsal = *Abda er répétition*, Light my half = *Ach3el nossek*, Return to island = *Arja3 lel jzira*, Replay finale = *3awed choufha*, Enter Castle Library = *Od5el lel maktba*. Current instructions: [M007.2](M007_2_PERSONAL_WORLD.md).

## Play the sequence

Use the existing Host and Guest accounts and travel to the Arrival Bridge.
Each person lights their own half of the shared lantern. This is optional for
the event: neither another login nor both halves are required to reach midnight.
Follow the golden pixel lights north, around the west side of the plaza
fountain and onward to Midnight Hill. The existing controls, identity, chat and
journal are unchanged.

The fixed event is **2027-01-01 00:00 Africa/Tunis** (2026-12-31 23:00 UTC).
The authenticated midnight endpoint returns the actual server time and immutable
target. The HUD extrapolates from the latest sample using performance.now,
not the device's wall clock. If network contact is lost at zero, it waits for
server confirmation. Refresh/reconnect read the original target again.

At the hill the final minute shifts the lighting to night. At confirmed
midnight there is a 1.5-second quiet beat, then lanterns, deterministic pixel
fireworks and the same neutral message placeholder/keepsake key. The reveal
timeline is based on elapsed time since the original event; late players on the
hill see the memory and can replay it. The Replay finale button is also
available anywhere after midnight. Replay is local-only; it cannot modify
the event or the partner's screen. Returning to the island dismisses the
automatic reveal for that visit/session; refreshing can redisplay the memory.

## Private local rehearsal (off by default)

**Never link this rehearsal to the real Arena database.** Use a new disposable
PostgreSQL database named `swy_rehearsal` or `arena_test` on localhost only.
A rehearsal is enabled only with `MIDNIGHT_REHEARSAL=true`, an explicitly
allowed local database name and a loopback request URL. The rehearsal target
and lantern flags are process-memory only. The ordinary game APIs still save
movement/chat/journal into the explicitly disposable database; the live
M007 world_state keys are never written in rehearsal. Restarting the local
server resets the rehearsal, not the real event.

In PowerShell (Windows), create the empty disposable database in your local
PostgreSQL installation first; run the following in the repo root. Substitute
your local database login/URL, and choose private synthetic test invitations:

```powershell
npm ci
$env:DATABASE_URL = "postgresql://LOCAL_USER:LOCAL_PASSWORD@127.0.0.1:5432/swy_rehearsal"
$env:SESSION_SECRET = node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
$env:INVITE_CODE_HOST = node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
$env:INVITE_CODE_GUEST = node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
$env:PLAYER_HOST_NAME = "Test Host"
$env:PLAYER_GUEST_NAME = "Test Guest"
$env:COOKIE_SECURE = "false"
$env:MIDNIGHT_REHEARSAL = "true"
# Only on the NEW empty disposable database specified above:
npx drizzle-kit push --dialect=postgresql --schema=./src/db/schema.ts --url "$env:DATABASE_URL"
npm run build
npm run start -- --hostname 127.0.0.1
```

Open http://127.0.0.1:3000 in separate browser profiles. Use each generated
invitation privately (inspect it only in your own local terminal if needed).
Complete onboarding if necessary. Meet at the bridge (the default spawns are
on opposite sides). Host presses **Start rehearsal** once; Guest sees that
same target. Light each half and walk north via the golden lights. Both
should reach the hill well before 60 seconds. To replay the entire rehearsal,
stop and restart this local server. To view the real countdown, explicitly
set MIDNIGHT_REHEARSAL=false and restart. Never run a reset or schema push
against the existing Arena database; M007 uses the existing world_state table.

## Verification commands

```bash
npm ci
npm run typecheck
npx vitest run
npm run build
```

Build requires a DATABASE_URL (disposable local URL is sufficient). For the
disposable database integration run `node tests/integration/invitation-login.mjs`.
For browser QA install Playwright locally without changing project dependencies:
`npm install --no-save --package-lock=false playwright`, then
`npx playwright install chromium`. Set `SWY_TEST_DATABASE_URL` to an empty
local PostgreSQL database named `arena_test`. Run
`node tests/integration/midnight-browser.mjs` from the repo root after a production
build. It creates and removes only its own randomly named test schema. Optional
`SWY_PLAYWRIGHT_MODULE`, `SWY_CHROMIUM_PATH`, `SWY_SCREENSHOT_DIR` (existing
output directory) and `SWY_TEST_PORT` allow reuse of local QA tooling.

## Boundaries

No new schema, no new account, no personal message committed, no home/café/
cinema expansion, no deployment. Sound/music and actual housing unlock are
not included (no house unlock). M007.1 connects the keepsake key to the
[Castle Library](M007_1_MEMORY_GALLERY.md), not the home. Actual Arena, real-device
touch/performance and cross-network testing are separate checks.
