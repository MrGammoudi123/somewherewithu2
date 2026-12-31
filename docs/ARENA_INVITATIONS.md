# Private Arena Preview — invitation recovery

## Root cause

The original `ensureSeeded()` queried for any existing player and returned
immediately if one existed. Consequently, new `INVITE_CODE_HOST` and
`INVITE_CODE_GUEST` values did not affect existing rows. The login endpoint
compared the supplied code's hash to those old stored hashes. The attached
source confirms this behavior; the live Arena database and environment were
not available for inspection.

## What the recovery changes

On the first page or valid-length login request after the server starts, it
validates the server-only invitation environment. A PostgreSQL transaction
serializes initialization across concurrent workers and matches players by
their unique `role` (host/guest). An existing player's **only changed column**
is `invite_hash`, and only if it differs. New players and initial presence are
inserted only for genuinely absent roles. Both changes commit together or
roll back together. No schema migration, reset, deletion, or session rewrite
is part of recovery.

The previous hashing format, code normalization, session cookie protections,
and failed-attempt limits are retained. Missing, empty, invalid, public
fallback/example, and identical (after normalization) invitation settings fail
closed. There is no public administration endpoint.

## Apply to the existing private Arena preview

1. Stop the running preview, including any old server workers. If Arena allows
   database backups/snapshots, take one of the existing database first. Do not
   reset, recreate or replace it.
2. Apply this ZIP's source files to the **same existing private Arena project**
   (the local copy of the arena-specific repo), not the original
   `somewhere-with-you` repository. Keep the existing database association,
   environment settings, and any private files. Do not import as a new
   isolated project if that would provision a new database. If Arena cannot
   replace source in place, use its file editor to apply the changed files
   listed below; leave all saved data where it is.
3. In Arena's **server runtime** environment settings:
   - Keep the existing `DATABASE_URL` exactly as it is.
   - Keep the existing `SESSION_SECRET` exactly as it is, provided it is a
     private non-placeholder value. Changing it makes existing session cookies
     invalid because the legacy hashing uses that secret; it does not erase
     player data. If you previously used the public fallback/default, explicitly
     configure a new private random secret and plan to log in again.
   - Set `INVITE_CODE_HOST` to the intended private host code.
   - Set `INVITE_CODE_GUEST` to a different private guest code.
   - Both codes must be 4–80 characters after trimming and normalizing; choose
     long, unpredictable codes. Do not use the old public defaults or values
     from .env.example. Enter raw values in the environment UI, without literal
     surrounding quotes or a variable reference. Case is ignored at login.
   - Keep `COOKIE_SECURE=true` for an HTTPS preview. Use false only for local HTTP.
   - Leave saved names and appearance untouched; PLAYER_HOST_NAME and
     PLAYER_GUEST_NAME are only used for newly created player rows.
   - Do not use NEXT_PUBLIC_ prefixes for secrets.
4. In the preview workspace terminal, in the source root, run:
   ```bash
   npm ci
   npm run build
   ```
   Do **not** run drizzle-kit push/reset, SQL truncate/delete, the bundled
   publish script, or any deploy/publish action. There is no schema change.
5. Restart the existing preview using its usual run command, e.g. `npm run dev`
   (or `npm run start` if it uses the built production server). Restart **all**
   workers after environment changes so none runs with old configuration.
   Open the existing preview URL, triggering server-side reconciliation.
6. In Arena's server logs look for both messages:
   ```text
   [invitations] runtime configuration
   [invitations] reconciliation complete
   ```
   The first reports only booleans: host.configured/valid,
   guest.configured/valid, sessionSecret.configured/valid, distinct.
   They should all be true. The second reports host/guest status:
   `rotated` (stale stored hash was changed), `matched` (already current), or
   `created` (row was absent). If existing player data was expected, **stop**
   and verify the database connection if either status says created. Never
   print process.env, hashes, DB URLs, codes, or cookies. If the first status
   is false or reconciliation fails, fix the runtime settings or DB connection,
   then restart; do not reset.
7. Test with two clean, independent browser sessions (e.g., normal profile
   and separate incognito profile; two incognito tabs in the same profile may
   share cookies). In session A use the host invitation; in session B use the
   guest invitation. Confirm each sees their original profile and position,
   and the shared journal and chat. If needed, use browser developer tools
   to inspect GET /api/me for player IDs/roles, but do not copy session cookies
   or invitation request bodies into logs or screenshots.
8. In a third clean session use a known-invalid code, then try the old codes
   if the invitations were rotated; all must be rejected. Do not exceed the
   existing eight-failure rate limit in ten minutes. Verify both valid sessions
   still work and no onboarding reset occurred.

## Changed files (for an in-place source update)

- `src/lib/invitation-config.ts` (new)
- `src/lib/auth.ts`
- `src/app/api/auth/login/route.ts`
- `package-lock.json` (new; generated by npm)
- `tests/unit/invitation-config.test.ts` (new)
- `tests/integration/invitation-login.mjs` (new)
- `README.md`, `docs/SECURITY.md`, `docs/ARENA_INVITATIONS.md`

The game scenes, map, artwork, UI, schema, and existing API data shapes are unchanged.

## Repeat local tests (optional; NOT against Arena)

```bash
npm ci
npm run typecheck
npx vitest run
npm run build
```

For build, provide a disposable local DATABASE_URL. For full integration,
create a disposable local PostgreSQL database named `arena_test`, run
`npm run build`, then set `SWY_TEST_DATABASE_URL` to that dedicated local
database in your shell and run:

```bash
node tests/integration/invitation-login.mjs
```

The harness creates and removes only its own uniquely named schema in that
disposable local database. It starts private localhost production Next.js
servers with generated synthetic invitations. It never accepts a remote DB
host or uses Arena's DATABASE_URL. Do not run it using live data.
