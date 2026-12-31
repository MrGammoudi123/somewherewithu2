# Architecture

## Current (what is actually deployed from this repo)

```
Browser (React + Phaser 3)
  ├─ GameBridge  — shared mutable state between React HUD and Phaser scene (no React re-renders in the game loop)
  ├─ NetClient   — realtime transport (HTTPS sync loop, 100–250 ms, back-off reconnect)
  └─ Phaser WorldScene — map, collision, avatars, lighting, particles

Next.js (App Router, Node runtime)
  ├─ /api/auth/*       invitation login / logout   (sha256+pepper hashed codes, httpOnly cookie sessions)
  ├─ /api/world/sync   publish my state ⇄ receive partner, chat, interaction updates (single round trip)
  ├─ /api/world/chat   private messages
  ├─ /api/world/interact  consent flow for hug / hold hands
  ├─ /api/journal      shared memories
  └─ /api/me           profile + character creator

PostgreSQL (Drizzle): players, sessions, presence, messages, interactions, journal_entries, world_state
```

Shared, engine-free logic lives in `src/game/map.ts` (map data, collision, reachability) so the server can validate positions later and Vitest can test it without a browser.

## M007.2 additions

- `src/game/rooms.ts` — rooms, seats, spots and collision as pure data. Client and server use the same functions; rooms are disjoint coordinate regions, so presence rows are unchanged.
- `src/lib/activities.ts` — cooperative rules as pure reducers. `/api/world/act` runs them in a transaction under an advisory lock, after checking the player's stored position.
- Shared state lives in `world_state` under `m0072:*`. `/api/world/sync` returns it only when its revision changes, together with the midnight clock.
- `/api/world/memories` — private letter, photos, captions. Never part of sync; refused to the guest before midnight.
- `src/game/couple.ts` — dance, hand-holding and shooting stars as functions of the server clock, so both screens agree without extra traffic.
- `syncDelay` in `src/game/net.ts` — 100 ms while anyone moves, up to 0.9 s when both are still, 2 s alone, 3 s hidden. Local actions wake it at once.

## M007.4 additions

- `src/lib/reactions.ts` — invitation and performance rules as a pure reducer; `/api/world/interact` runs it under an advisory lock (735920, 4). State: one `world_state` row, `m0074:reaction`, with its own revision. `interactions` keeps one line per resolved invitation.
- `src/game/reaction-plan.ts` — the server plans place and routes once, at the "yes". While that plan runs, sync does not correct positions.
- `src/game/choreography.ts`, `rig.ts`, `rig-art.ts` — poses as functions of the server clock; painted into three layers per person (`puppet.ts`), at most 20 small texture updates per second and only while somebody is reacting.
- `src/game/reaction-stage.ts` — evaluates the current moment every frame. No timers, so refresh, late arrival and sleeping tabs need no special case.
- `src/lib/demo-request.ts` — the review preview runs the same reducers in memory. Side by side, two frames share one instance in the page around them.

### ADR-005 — One timeline instead of messages
Both screens evaluate the same pure function at the same server time, rather than exchanging animation events. Losing packets, refreshing or joining late cannot desynchronize them, and it costs no traffic. The price: a reaction starts 450 ms after the answer, so that both screens know about it in time.

## ADRs

### ADR-001 — Phaser 3 for rendering
Mature 2D engine, WebGL with canvas fallback, camera/tween/particle systems, runs on mobile Safari/Chrome. We use it in `pixelArt` mode with integer zoom (2×–4×) for crisp pixels. Assets are currently generated procedurally in code (`src/game/art.ts`) and registered under stable texture keys, so hand-painted atlases can replace them without gameplay changes.

### ADR-002 — Realtime transport: HTTP sync now, Colyseus when justified
The proposal named Colyseus. Colyseus needs a long-lived WebSocket server; the current deployment target is a Next.js + PostgreSQL runtime that serves short request/response handlers. For **exactly two players** a 100–250 ms sync loop is adequate, trivially private (cookie auth on every request) and has no extra infrastructure to fail on New Year's Eve.
**Swap triggers:** measured latency > 250 ms p95 on real devices, visible jitter during hug alignment, or the need for server-authoritative mini-games. The swap is isolated to `src/game/net.ts` (same handlers/bridge contract) plus a Colyseus room in `apps/server`.

### ADR-003 — Hosting & budget
$5–15/month tier: one Node host (Railway/Fly/Render) for Next.js, managed PostgreSQL (Supabase/Neon free→$5). Cloudflare in front for TLS/DNS if a custom domain is bought. Voice (LiveKit) deferred (P2) — it is the first thing cut.

### ADR-004 — Privacy model
Two fixed identities (`host`, `guest`) seeded from invitation codes held only in environment variables. No public sign-up. No personal media in git (see SECURITY.md, PERSONAL_CONTENT.md).

## Known limitations (honest list)
- Presence timeout is 8 s. The server corrects positions inside walls and gates the library, but does not check walking speed (two trusted players).
- Chat/journal are plaintext in the database (encrypted at rest by the host if enabled).
- Brute-force limiter is per-process memory — fine for one instance.
- Shared reactions are as precise as the clock estimate: a very asymmetric connection can shift one screen by half the difference.
