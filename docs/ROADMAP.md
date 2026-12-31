# Roadmap — Somewhere With You

Release target: **Dec 31 2026**. Rule: every mission ships *working functionality plus evidence*. If something threatens the finale, it is cut.

Legend: ✅ done & evidenced · 🟡 partly done · ⬜ not started · ❌ cut

## Current status — 23 December 2026

**Built:** everything from M001–M007.1 plus **M007.2**: English system UI and Tunisian Arabizi narrative, redrawn pixel art and lighting, café, shared garden, furnished home, starry pier, walking hand in hand, dancing, flower gifts, and an in-game editor for the private letter, photos and captions. No database migration. See [how to play, run and integrate](M007_2_PERSONAL_WORLD.md), [observed results](M007_2_TEST_RESULTS.md) and the [changelog](../CHANGELOG.md).

**M007.3:** Multiplayer cinema selected by owner on Dec 23; local production tests passed. See [cinema guide](M007_3_MIDNIGHT_CINEMA.md) and [observed results](M007_3_TEST_RESULTS.md).

**M007.4:** Advanced multiplayer reactions, built on 23 December from `main` at `db329e6` and **approved, merged and deployed** (main fe539d8). Eight shared and eight solo reactions, a server-authoritative interaction engine, one reaction menu. No database migration. See [guide](M007_4_REACTIONS.md) and [observed results](M007_4_TEST_RESULTS.md).

**Next, in order:**
0. **Review M007.5** in its isolated bookshop preview; confirm creative approval before merging.
1. **Read the Arabizi in the game** and adjust `src/i18n/tn.ts` where it does not sound like you two.
2. **Real devices:** two phones/computers on two networks (release checklist 1, 2, 7, 8). Listen to the music once.
3. **Add the private letter and photos** from the host menu.
4. **Full 60-second rehearsal** on a disposable database, then freeze changes until after New Year.

M007.2–M007.4 are merged. M007.5 is an isolated review candidate; no production merge without owner approval.

## Priority tiers
- **P0 (must ship):** invitation access, two players moving together, bridge meeting, plaza, Midnight Hill finale w/ countdown + fireworks + personal message + replay, persistence, mobile+desktop controls, hug/hold hands/sit/wave, chat.
- **P1:** café questions, shared tree, journal, scheduled letters, synced cinema, home decoration, gifts, dancing.
- **P2:** voice chat, drawing game, sleeping, carrying, more seasons.

## Missions

### M001 — Project foundation (Dec 22) ✅
- [x] Repository structure, docs set (design, art bible, architecture, security, release checklist)
- [x] Stack decision records (ADR-001 … ADR-003)
- [x] CI workflow (typecheck, unit tests, build) — `.github/workflows/ci.yml`
- [x] Database schema + auth foundation
- [ ] Hosting smoke test on a verified free, private target

### M002 — Core engine (Dec 23) 🟡 *(pulled forward)*
- [x] Rendering, camera follow + zoom per device, depth sorting
- [x] Tile collision (feet hitbox), reachability unit tests for all 7 locations
- [x] Map loading (deterministic map module; Tiled JSON import still to do)
- [x] Mobile joystick + keyboard controls
- [ ] Real-device performance pass (low-end Android, iPad)

### M003 — Multiplayer (Dec 24) 🟡 *(pulled forward)*
- [x] Private two-person world, invitation auth, persistent sessions
- [x] Player sync (position, direction, pose, zone), partner presence, timeouts
- [x] Reconnect with back-off, state restored after refresh
- [ ] Prove with two real devices on two networks (checklist items 1, 2, 7)
- [ ] Decide whether to move transport to Colyseus (ADR-002 triggers)

### M004 — Visual world (Dec 25) 🟡
- [x] Original procedural pixel-art set: terrain, 11 prop types, 3 buildings, animated water, lighting
- [x] Character sheet generator with 3 hair styles + colours, 4-direction walk
- [x] Second art pass: interiors, facades, furniture, characters, UI kit, light map (M007.2)
- [ ] Screenshot-based visual regression (`tests/visual`)

### M005 — Couple interactions (Dec 26) 🟡
- [x] Consent-based hug + hold hands with synchronized aligned poses
- [x] Sit, wave, emotes, chat bubbles
- [x] Flower gift, synchronized dance, walking hand in hand (M007.2)
- [x] Acted reactions with contact, kiss, comfort, shared laughter, high five; cancel, stop, refresh and disconnect handled (M007.4)

### M006 — Activities & persistence (Dec 27) 🟡
- [x] Shared journal (PostgreSQL)
- [x] Café: two-seat table, editable question deck, cooperative pizza and coffee (M007.2)
- [x] Secret Garden: shared tree that grows by real Tunis dates (M007.2)
- [ ] Hidden letters + scheduled unlock (needs her/him private content file)
- [x] Home interior + persistent decoration (M007.2)
- [x] Synced cinema (video URL + server playback clock; M007.3 local tests)
- [ ] One co-op mini game (memory match)

### M007 — Midnight experience (Dec 28) 🟡 **← private review pending**
- [x] Fixed server-authoritative countdown to 2027-01-01T00:00 Africa/Tunis (23:00 UTC on Dec 31)
- [x] Bridge halves and lantern-guided route; absence does not block event
- [x] Hill nightfall, quiet beat, deterministic pixel fireworks and neutral placeholder reveal
- [x] Symbolic keepsake key (no house unlock or home work)
- [x] Late memory and local-only Replay finale button (no shared replay side effects)
- [x] Explicit 60-second loopback-only rehearsal with disposable DB; in-memory flags
- [x] Local production build, 21 unit tests, invitation regression and two-session browser rehearsal passed ([evidence](M007_TEST_RESULTS.md))
- [ ] Owner approval of real message; optional original music; real-device/cross-network and live Arena verification

### M007.1 — Castle Library / Memory Gallery 🟡 **← private review pending**
- [x] Server-gated keepsake key and castle door east of Midnight Hill; either player can enter independently
- [x] Shared pixel-art library with local-only frame cards, keyboard/touch controls and return arch
- [x] Three neutral placeholders: Our Library, Our Pizza Recipe, Five Months, Five Years
- [x] Existing presence coordinates; no schema change or private content import
- [ ] Owner approval of photos, captions and final midnight message; physical devices and live Arena QA
- [Local Windows rehearsal](M007_1_MEMORY_GALLERY.md) · [Observed test results](M007_1_TEST_RESULTS.md)

### M007.2 — Personal world & creative experience 🟡 **← owner review approved; physical-device QA remains**
- [x] Arabizi strings centralized and tested; art, light, sound and finale upgraded
- [x] Café, garden, home, pier, couple interactions, private-content editor
- [x] Adaptive sync: 22 requests per 10 s for both idle clients (one idle client alone used 58)
- [ ] Native-speaker read-through, physical devices, audio check, live Netlify verification
- Cinema interior implemented in M007.3; mini-game remains optional.

### M007.3 — Our Midnight Cinema 🟡
- [x] Pixel-art theater, seating, synchronized playback, in-game film picker and generated test reel
- [x] Production build and isolated two-browser tests against disposable PostgreSQL
- [ ] Verify external YouTube playback on real devices and complete the New Year rehearsal

### M007.4 — Advanced Multiplayer Reactions 🟡 **← owner approved; physical-device QA remains**
- [x] Audit of the couple engine; old one-frame poses and local timers replaced, not duplicated
- [x] Posable pixel rig, pixel-identical to the walking sheet at rest; three layers so arms go around people
- [x] Slow Dance, Hug, Hold Hands, Give a Flower, Kiss, Laugh Together, Comfort, High Five; eight acted solo reactions
- [x] Routes around walls and furniture; benches, sofas and the pier used for Comfort
- [x] Server-authoritative invitation and performance state: consent, simultaneous wishes, cancel, stop, expiry, distance, disconnect, refresh, late arrival
- [x] Original sounds and an optional dance song; one reaction menu for desktop, phone and landscape
- [x] Unit tests, two-session browser suite, isolated demo with a side-by-side mode
- [x] Owner approved and merged
- [ ] Five new Arabizi lines read by you two
- [ ] Two real devices on two networks; listening to the sounds once
- Not included: carrying / piggyback (P2), sitting reactions other than Comfort

### M007.5 — Maktabet Maram / Our Little Bookshop 🟡
- [x] Walkable castle shop, animated customers, shelves, wrapping, cashier and shop upgrades.
- [x] Preserve memory frames and server midnight gate; isolated demo for owner review.
- [x] Local demo sale, build, lint, 135 unit tests including continuous NPC paths.
- [ ] Owner review, live two-device QA and release integration.
- [Review guide](M007_5_BOOKSHOP.md).
 
### M008 — QA (Dec 29) ⬜  · M009 — Release candidate (Dec 30) ⬜  · M010 — Launch (Dec 31) ⬜
See [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md).

## Cut-line (if time runs short, in this order)
1. Voice chat → text + emotes only
2. Drawing game, dancing, sleeping
3. Synced cinema → in-world "memory slideshow"
4. Home customisation → fixed furnished home
**Never cut:** the bridge meeting, Midnight Hill, replay, persistence.

## Operating budget decision
**$0/month.** Netlify Free is the current hosting target. Avoid unnecessary production deploys; monitor the team credit allowance. The paid tier previously suggested in ADR-003 is not approved; do not start a paid service.
