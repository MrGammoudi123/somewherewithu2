# Invitation recovery — local verification

Source: user-supplied `somewhere-with-you-game-development.zip` (not a verified
GitHub checkout). No GitHub push, deployment, publication, or live database
operation was performed. Test data and secrets were synthetic and generated
locally; all HTTP requests used a private localhost Next.js server and a
disposable PostgreSQL 16.16 database.

## Actual checks

| Check | Result |
| --- | --- |
| npm install --package-lock-only --ignore-scripts | PASS; generated lockfile v3 |
| npm ci | PASS; 419 packages installed |
| npm run typecheck | PASS |
| npx vitest run | PASS; 17 tests in 2 files |
| npm run build | PASS; Next.js 16.4.6 |
| Targeted ESLint for changed source and tests | PASS |
| npm run lint (whole project) | FAIL; three pre-existing React hook errors in unchanged GameView.tsx (lines 91, 241) and Journal.tsx (line 17) |
| HTTP integration, local real PostgreSQL 16.16 | PASS; ten checks below |

Node.js 24.24.0; npm 11.21.3. No dependencies were changed in package.json.
Whole-project lint issues were left alone to keep the game design and unrelated
code unchanged. The unit tests also covered prior normalized hashing and
missing/duplicate/example invitation configuration.

## HTTP integration output

```text
Database engine: 16.16
PASS duplicate configuration fails closed; no data or hash changes
PASS database failure on second role rolls back the first hash update
PASS both stale hashes rotated by role; all seven tables preserve preexisting data (except invite_hash)
PASS preexisting session still authenticates with unchanged SESSION_SECRET
PASS host and guest log in separately with correct IDs and distinct protected cookies
PASS both sessions can read saved journal with correct authorship
PASS both old invitations and invalid code rejected; no session; unauthenticated profile rejected
PASS profiles, positions, chat, interactions, journal, world state and existing session unchanged after login tests
PASS restart with same configuration is idempotent and logs only safe status
PASS eight-failure rate limit retained (ninth attempt returns 429)
ALL INVITATION HTTP INTEGRATION CHECKS PASSED
```

The integration test seeded host ID 17 and guest ID 29 with distinct customized
appearance and names, nondefault positions, chat, journal entries, interaction
history, shared progression and a prior authenticated session. It asserted
exact preservation of all unchanged columns and rows, verified that the old
session still worked (same secret), and independently logged in with both new
invitations and distinct cookies. It confirmed the stored hashes changed,
without printing them; log checks also ensured synthetic secrets and hashes
did not appear. An injected failure on the guest update proved atomic rollback
of the host update. Invalid and retired invitations returned HTTP 401 without
a new cookie, and the per-IP rate limit returned 429 after eight failures.
The test used localhost HTTP, so Secure cookie behavior in Arena's HTTPS
preview was not tested; the existing COOKIE_SECURE behavior was retained.

## Not verified

The live Arena preview URL, server runtime variables, real player rows,
actual stored invitation hashes, user's existing saved data, UI/browser
sessions in Arena, and equivalence of this uploaded ZIP to main at 1f09cf8
could not be verified. Follow ARENA_INVITATIONS.md on the original private
Arena preview and retain its existing database. No real invitation credentials
are included in the delivered ZIP.
