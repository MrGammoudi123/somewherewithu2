# Somewhere With You

> Even when we're apart, we have somewhere to be together.

A private, persistent, real-time multiplayer pixel-art world for exactly two people.
Target: playable and deployed before **midnight, December 31 2026** — and kept alive throughout 2027.

**World:** the *Island of Lanterns* — a private magical island with sakura, a river, seven places that matter, and a hill that sees the first sunrise of the year.

## What exists today

A bridge, a plaza, a café where two people cook together, a shared garden, a home, a starry pier, a castle library that opens at midnight, and Midnight Hill. Invitation-only, two players, server-side clock, all in Tunisian Arabizi.

![Midnight on the hill](docs/screenshots/m007.2/15-finale-2027.png)

- **Play, run on Windows, integrate, Netlify:** [docs/M007_2_PERSONAL_WORLD.md](docs/M007_2_PERSONAL_WORLD.md)
- **What was tested, and what was not:** [docs/M007_2_TEST_RESULTS.md](docs/M007_2_TEST_RESULTS.md)
- **New in M007.4, awaiting approval — acted reactions for two:** [docs/M007_4_REACTIONS.md](docs/M007_4_REACTIONS.md)
- **Changes:** [CHANGELOG.md](CHANGELOG.md) · **Next steps:** [docs/ROADMAP.md](docs/ROADMAP.md)

## Run it

```bash
cp .env.example .env        # set real secrets
npm ci
# For a NEW empty local database only: npx drizzle-kit push
# Existing Arena database: do not reset or recreate tables.
npm run dev                 # http://localhost:3000
npx vitest run              # unit tests (map reachability, collision…)
```

Set both distinct invitation codes and an explicit session secret in the server environment. The previous public fallback/example values are rejected. See [Arena invitation recovery](docs/ARENA_INVITATIONS.md).

Debug the lighting: `/?hour=23` previews the world at 23:00.

## Repository map

```
src/app          Next.js app: pages + API routes (auth, sync, chat, interactions, journal)
src/game         Phaser scene, art generators, rooms and seats (pure data), couple choreography, audio, net client
src/i18n         every player-facing string (Tunisian Arabizi)
src/components   React UI: gate, intro, character creator, HUD, activities, memories, finale
src/db           Drizzle schema + client
src/lib          server-only auth/world helpers
docs/            GAME_DESIGN, ART_BIBLE, ARCHITECTURE (+ADRs), ROADMAP, SECURITY, RELEASE_CHECKLIST
tests/           unit (Vitest) · integration · multiplayer · visual
assets/ maps/    production asset folders (hand-painted sheets will override procedural textures)
.github/         CI workflow, mission issue template
```

## Private preview

This recovery package is for private Arena preview only. Do not run the bundled publish script.
