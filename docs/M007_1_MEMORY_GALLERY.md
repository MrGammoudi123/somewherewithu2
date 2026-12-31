# M007.1 — Castle Library / Memory Gallery

> Since M007.2 the interface is in Tunisian Arabizi. Button names below are the original English ones: Start rehearsal = *Abda er répétition*, Light my half = *Ach3el nossek*, Return to island = *Arja3 lel jzira*, Replay finale = *3awed choufha*, Enter Castle Library = *Od5el lel maktba*. Current instructions: [M007.2](M007_2_PERSONAL_WORLD.md).

## What to play

On Midnight Hill, follow the golden trail east to the small crenellated castle.
Walk close to its door. Before the server-confirmed event it shows **Locked
until midnight**. The real event is 1 January 2027, 00:00 Africa/Tunis
(31 December, 23:00 UTC). Either player can use the keepsake key after the
server confirms the time: no lantern requirement, no partner requirement,
no replay requirement.

Dismiss the finale with Return to island / Back to the island if it is
displayed. At the castle door press **E** or **Enter Castle Library** (touch
button). Inside, walk past the chess table to the three empty frames. Press
**E** or tap the nearby **Open …** button to view the individual card.
**Escape** or **Close frame** closes it. The three labels are placeholders:
Our Library, Our Pizza Recipe, Five Months, Five Years (an old joke, not a
counter). There are no photos, approved captions, uploads or new private
messages. The existing midnight message is unchanged.

The south arch is the exit: approach and press E or tap **Exit to Midnight
Hill**. Both avatars share the same room and normal sync but only each
player's own card/replay appears on their device.

The existing presence rows store coordinates in a disjoint room region.
No schema migration, new player ID, journal reset or separate unlock row.
The server rejects attempted gallery coordinates before midnight, including
after a rehearsal restart. A refresh in the room checks the server again.
The rehearsal timer is shared by the midnight and sync routes and stays
process-local; all regular saves in a rehearsal must use the disposable DB.

## Exact Windows local rehearsal

1. In PowerShell, from your existing private clone (clean working tree):
   ```powershell
   git fetch origin
   git switch feature/m007-memory-gallery
   npm ci
   ```
   If the branch is not yet local: `git switch --track origin/feature/m007-memory-gallery`.
2. In your **local** PostgreSQL installation create a **new, empty,
   disposable** database named `swy_rehearsal` (or `arena_test`). Do not
   point these steps at your existing game database. For example, use pgAdmin
   to create the database, or `createdb -h 127.0.0.1 -U postgres swy_rehearsal`
   if the PostgreSQL CLI is on PATH. If the database already exists, verify
   it is disposable and empty or use the other allowed name; don't reset it.
3. In the same PowerShell from the repo root, substitute your local
   database username/password and choose synthetic test names:
   ```powershell
   $env:DATABASE_URL = "postgresql://LOCAL_USER:LOCAL_PASSWORD@127.0.0.1:5432/swy_rehearsal"
   $env:SESSION_SECRET = node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   $env:INVITE_CODE_HOST = node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
   $env:INVITE_CODE_GUEST = node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
   $env:PLAYER_HOST_NAME = "Test Host"
   $env:PLAYER_GUEST_NAME = "Test Guest"
   $env:COOKIE_SECURE = "false"
   $env:MIDNIGHT_REHEARSAL = "true"
   # ONLY on the new empty disposable database:
   npx drizzle-kit push --dialect=postgresql --schema=./src/db/schema.ts --url "$env:DATABASE_URL"
   npm run build
   npm run start -- --hostname 127.0.0.1
   ```
4. Open `http://127.0.0.1:3000` in two separate browser profiles; sign in
   with each generated invitation privately (the values are available in
   your own PowerShell environment; do not paste them into chat).
5. Walk both to the hill and east to the castle door **before pressing
   Start rehearsal**. Check it is locked. Host presses Start rehearsal.
   You can leave Guest disconnected across midnight and reconnect afterward.
   The door unlocks only when the server confirms 60 seconds have elapsed.
6. Enter, open the frames, close them, exit, refresh, and try independent
   replay. For a new rehearsal, stop the server and restart it; the prior
   rehearsal target is discarded and the door locks again. If someone was
   inside, they will be returned outside on the next connection.
7. To disable rehearsal: stop the local server, set
   `$env:MIDNIGHT_REHEARSAL = "false"` and restart. Do not connect this
   rehearsal to the real Arena database. No deployment or publish script.

## Verification commands

`npm run typecheck`, `npx vitest run`, `npm run build`.

For browser QA, after a production build, install Playwright locally with
`npm install --no-save --package-lock=false playwright` and
`npx playwright install chromium`. Set `SWY_TEST_DATABASE_URL` to an empty,
dedicated local database named `arena_test`; run
`node tests/integration/gallery-browser.mjs`. The harness creates and drops
only its own randomly named schema, and uses synthetic accounts. Optional
`SWY_PLAYWRIGHT_MODULE`, `SWY_CHROMIUM_PATH`, `SWY_SCREENSHOT_DIR` and
`SWY_TEST_PORT` support local QA tooling. Existing M007 and invitation
integration scripts remain available.
