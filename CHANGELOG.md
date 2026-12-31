# M008 — Reliability and hosting efficiency

- Adaptive multiplayer transport, tab handoff, reconnect and idle/background suspension.
- Lower presence-write frequency, shared bookshop transaction and deduplication fixes.
- Invitation throttling, cross-site protection, midnight letter retry and accessibility options.
- No migrations or runtime dependency changes; Vercel production review guard.

# Changelog

## M014 — A Night Made For Maram (candidate, not released)

- Added: sky anticipation in the last ten minutes; stars, names, heart, petals and reflections over the existing finale.
- Added: guide butterfly, seven-flower garden, constellation, seven gifts, a private island reached by boat, dated letters and wishes.
- Changed: new things appear only after the letter is closed (or 15 minutes after midnight).
- Changed: the sunrise has a new default last line and a closing title.
- Data: three `m014:*` rows in the existing `world_state` table. No migration and no new dependency.
- Unchanged: the midnight letter, release time and the authenticated restore workflow.

## M012 — The Little Things We Remember (candidate, not released)

- **Our Story**: illustrated scrapbook with relationship-inspired pages, server-recorded island moments and photographs.
- **The flower and the butterfly**: a garden corner that answers to each of them, with a shared, skippable moment.
- **The first morning of 2027**: a replayable sunrise on Midnight Hill, only after the server confirms the New Year.
- **Little acts of care**: coffee, pizza or a note left on the Darna table, found later; welcome home.
- **Study corner** with a server-anchored timer and a quiet, battery-saving mode.
- **In-game camera**: canvas only, speech bubbles removed, local download, 24-photo private album.
- **Fixed** (from M010): on narrow phones the bed menu covered the fireplace and other action buttons.
- No schema change, new dependency or new polling. Set `SWY_M012_PRIVATE_LINES`. See [docs/M012.md](docs/M012.md).

## M007.4 — Advanced Multiplayer Reactions (23 December 2026, awaiting approval)

### Added
- **Kiss, Comfort, Laugh Together, High Five**, and full versions of Hug, Hold Hands, Slow Dance and Give a Flower: approach, anticipation, contact, release.
- A posable pixel rig painted with the same brushes as the characters, in three layers, so arms go around people.
- A server-authoritative interaction engine (`m0074:reaction`, no migration): one start time for both screens, planned walking routes, cancel, stop, expiry, simultaneous wishes, disconnect, refresh and late arrival.
- One **Reactions** menu (R, 1–8, Y/N) with labelled, touch-sized buttons. Solo reactions are acted by the character: wave, blow a kiss, laugh, cheer, petals, shy, sad, sleepy.
- The rose stays in the hair for ten minutes. A sad face offers *Comfort* to the other one. Doors take both through when walking hand in hand, and either one can lead.
- Original sounds and an optional music-box song for the dance.
- Review preview: a simulated partner who walks, answers and invites, and a side-by-side mode with both screens.

### Changed
- `Dance` is now **Slow Dance**, `Flower` is **Give a Flower**; the emotes `Heart` and `Sparkle` became *Blow a Kiss* and *Cheer*.
- Shared poses are only accepted by the server while that reaction is really running.
- The client reconnects as soon as the browser reports a network, instead of waiting for the next attempt.
- Walking in line hand in hand leaves one more step of distance.

### Fixed
- Two invitations sent at the same moment could both become pending.
- A reaction could start for one player only when the other had left the room before answering.
- A refresh in the middle of a reaction left the other one alone in it.

## M007.3 — Our Midnight Cinema (23 December 2026)

- Added the pixel-art cinema, shared film shelf, original two-minute test film, curtain opening and seating.
- Added server-authoritative playback, command deduplication, stale-command checks, reconnect, drift correction and per-device sound.
- No database migration. Existing game interactions and midnight event preserved.
- Local production and two-browser cinema tests passed. External YouTube playback remains to be verified.

## M007.2 — Personal World & Creative Experience (23 December 2026)

### Added
- **Café** interior: pizza or coffee made by two people (two different jobs per step, then one press together), a table for two, question cards whose answers are revealed together, an editable deck, and an explicit "keep as a memory" button that writes to the Journal.
- **Secret Garden**: one shared almond tree. One person digs, the other plants. Each person waters once per Tunis day, and watering on the same day grows it faster. A flower appears for every ten minutes spent online together.
- **Darna**: a furnished home with five shared decoration slots, a fireplace, and a vase that fills with the flowers you give each other.
- **Pier under the stars**: a quiet scene for two with shared shooting stars and a constellation that draws itself while you sit side by side.
- **Couple interactions**: hand-in-hand walking (until either lets go), a synchronized dance and a flower gift. All need consent.
- **Private content, in-game**: the host can prepare the midnight letter, photos and captions before midnight. They are stored only in your database, and the server refuses them to the guest until the event.
- Seats on benches, chairs, sofas and cushions; the Book of the Island (shared statistics); original synthesized music, ambience and effects (music is off by default).
- `curly` hair and an optional accessory. Existing saved looks remain valid.
- 25 new unit tests and a two-browser suite for all new activities.

### Changed
- System UI is English; in-world narration is Tunisian Arabizi, in one file: `src/i18n/tn.ts`.
- All art redrawn in code at the same 16 px scale: terrain, water, props, facades, interiors, characters, UI, icons. The palette and island layout are kept.
- Night uses a light map: lamps reveal colour instead of fogging it.
- The finale: the camera tilts up, a night sky opens, a longer firework programme ends with "2027" and hearts, and you can still walk, hug and dance during it.
- Network: one adaptive sync carries everything, including the midnight clock. Both clients idle together: 22 requests per 10 s (one idle client alone used 58 before).
- The server corrects positions inside walls and furniture, and picks couple anchors where both people fit.

### Fixed
- The golden trail was drawn over players' faces.
- The finale card covered the fireworks.
- Walking speed no longer depends on frame rate.
- Double-tapping an answer to a request can no longer resolve it twice.
- Refreshing while seated no longer leaves you inside the furniture.
- A configuration or database problem shows a calm message instead of an error page. Login still fails closed.

### Database
- **No migration.** The new state uses namespaced rows (`m0072:*`) in the existing `world_state` table. No existing row is modified or removed.

### Removed
- `src/game/art.ts`, `src/game/gallery-art.ts`, `src/components/MemoryGallery.tsx` (replaced).

## M013 — Mobile experience and visual quality (candidate)

- Shop balance and study shortcuts open scrollable panels. The server timer stays visible during play.
- Safe-area spacing, visual viewport resizing, 44px buttons, touch ownership and queued dialog notices.
- Local graphics choices, adaptive particles and lighting, readable speech and smoother camera transitions.
- Mobile and shared-study regression tests. Gallery tests use the existing room coordinates.
- No production rollout, transport change, new dependency or migration.
