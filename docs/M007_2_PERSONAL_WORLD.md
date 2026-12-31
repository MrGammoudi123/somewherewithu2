# M007.2 — Personal world: play, run, integrate

## Creative direction
The same twilight pixel island, now unmistakably *theirs*: white walls and studded blue doors, jasmine, bougainvillea, zellige around the fountain, a village glowing across the bay. The rule for every place: **it remembers what the two of you did there**.

## Where things are
| Place | How to get there | What you do |
|---|---|---|
| 9ahwet Noss el Lil | west road, blue door | stand left / right at the counter and cook; sit at the table for the cards |
| El Jnina el M5abbya | north of the café | plant and water the tree |
| Darna | north-east | chest = decoration, fireplace, vase |
| El Ponton | south-east, end of the pier | sit together under the stars |
| Maktabet el 9asr | east of the hill, after midnight | frames and the Book of the Island |

Desktop: WASD/arrows, **E** for the highlighted action, Enter to chat, Escape to close. Phone: joystick and buttons. When you are close to each other, four buttons appear: hug, hands, dance, flower.

The cinema is a facade with an honest "closed" notice. It was cut rather than shipped half-finished.

## Private content (never in Git)
1. Log in as **host** → menu → **Prepare surprise**.
2. Write the midnight letter; add a photo and caption to any of the three frames.
3. Photos are shrunk on your device, then saved in your own PostgreSQL. Nothing goes to any other service.

Before midnight the server answers the guest with 403 for this content, and the normal sync never mentions it. After midnight both of you can edit captions and photos; only the host can edit the letter. If no letter is saved, the finale simply shows its neutral line.

## Change the words
Edit `src/i18n/tn.ts`. Quick phrases in `chat.quick` only fill the input box; the player still presses send. `npx vitest run` checks for leftover English and hard-coded text.

## Run locally on Windows (disposable database)
PowerShell, in the project folder. Node 22.18 or newer. Never point this at your real database.

```powershell
npm ci
createdb -h 127.0.0.1 -U postgres swy_rehearsal     # or create it in pgAdmin
$env:DATABASE_URL = "postgresql://LOCAL_USER:LOCAL_PASSWORD@127.0.0.1:5432/swy_rehearsal"
$env:SESSION_SECRET = node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
$env:INVITE_CODE_HOST = node -e "console.log(require('crypto').randomBytes(8).toString('hex'))"
$env:INVITE_CODE_GUEST = node -e "console.log(require('crypto').randomBytes(8).toString('hex'))"
$env:PLAYER_HOST_NAME = "Iheb"; $env:PLAYER_GUEST_NAME = "Maram"
$env:COOKIE_SECURE = "false"
$env:MIDNIGHT_REHEARSAL = "true"        # 60-second finale rehearsal; "false" for the real clock
npx drizzle-kit push --dialect=postgresql --schema=./src/db/schema.ts --url "$env:DATABASE_URL"   # new empty DB only
npm run build
npm run start -- --hostname 127.0.0.1
```
Open http://127.0.0.1:3000 in two different browser profiles. Print a code in your own terminal with `$env:INVITE_CODE_HOST`. Restarting the server resets the rehearsal. `/?hour=22` previews night lighting.

## Put it in your repository
The ZIP contains one folder, `somewhere-with-you`. This mirrors it over your clone, including the three deleted files, without touching Git history, secrets or private folders:

```powershell
cd C:\path\to\your\somewhere-with-you
git switch main; git pull; git status            # must be clean
git switch -c feature/m007-2-personal-world
robocopy C:\path\to\unzipped\somewhere-with-you . /MIR /XD .git node_modules .next .netlify private personal /XF .env .env.local
npm ci
npx next typegen; npx tsc --noEmit; npx vitest run
git add -A; git status                           # review: no .env, no photos
git commit -m "M007.2: personal world and creative experience"
git push -u origin feature/m007-2-personal-world
```
(`robocopy` exit codes 0–7 mean success.) Open a pull request and test the deploy preview before merging.

## Netlify
- Nothing new to configure: same build, same Netlify Database, same variables (`SESSION_SECRET`, `INVITE_CODE_HOST`, `INVITE_CODE_GUEST`, `COOKIE_SECURE=true`, optional names). Keep `MIDNIGHT_REHEARSAL` unset or `false`. **Keep the current `SESSION_SECRET`**, or both sessions and invitation hashes change.
- No migration to apply. Do not run `drizzle-kit push` against production.
- Check whether deploy previews share the production database in your setup. If they do, activity in a preview is real activity.
- Free credits: each sync is one function call. While you both stand still that is about 2 per second for the pair; walking uses up to roughly 10 per second each. Close the tab when you leave. A hidden tab still checks every 3 seconds.
- Rollback: publish the previous deploy. The old version ignores the `m0072:*` rows. Leave the new rooms first so your saved positions are on the island.

## Continue from here
Physical phones and two real networks (release checklist 1, 2, 7, 8), the real letter and photos, and a full rehearsal before 31 December. See [observed results](M007_2_TEST_RESULTS.md).
