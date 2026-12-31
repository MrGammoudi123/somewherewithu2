# M007.4 — Advanced Multiplayer Reactions

Branch `feature/m007-4-multiplayer-reactions`, created from `main` at `db329e6` (merged M007.3). `main` is untouched.
Evidence: [M007_4_TEST_RESULTS.md](M007_4_TEST_RESULTS.md) · moving pictures: [`docs/demos/m007.4`](demos/m007.4).

## What the two of you can do

One **Reactions** button (or **R**) opens one menu. *Together* needs a yes; *On my own* plays at once.

| Together | What happens | Length |
|---|---|---|
| **Hug** | Open arms, a step in, she tucks her head under his chin, two pats on the back, a slow sway, then they let go holding hands | 5.4 s |
| **Kiss** | Hands meet, she goes up on tiptoe, eyes close, lips meet, one foot leaves the ground, one heart beats; then forehead to forehead | 5.2 s |
| **Hold Hands** | A hand is offered and taken, then they walk in step until somebody lets go. *Either* leads by walking. A door takes both through | open |
| **Slow Dance** | Sway, a few steps to the side, a full turn around each other, a twirl under the arm, a close slow part, a dip. Original music-box song (optional) | 19.2 s |
| **Give a Flower** | A rose hidden behind the back, one knee, her surprise, the hand-over, she smells it and puts it in her hair. **It stays there for ten minutes**, on both screens | 6.8 s |
| **Comfort** | They sit down next to each other, an arm around the shoulders, her head on his shoulder, soft pats, sadness turning into a smile. **They stay sitting** until somebody walks | 8.3 s |
| **Laugh Together** | A whispered joke, a silent beat, then both lose it: doubled over, holding on to each other, wiping a tear. `hhh` | 5.4 s |
| **High Five** | Wind up, jump, clap, fist pump | 1.9 s |

On my own: **Wave, Blow a Kiss** (the heart flies to the other one and lands), **Laugh, Cheer, Petals, Shy, Sad, Sleepy**. They work standing and seated.

Two small loops tie this together: when one of you shows **Sad**, the other sees a gentle line and a *Comfort* button; and a flower given is still being worn while you walk around.

Keys: `R` menu · `1`–`8` pick · `Y` / `N` answer · `Esc` close. The `E` key never answers an invitation, so a yes is always meant.

## Audit: what was there, and what limited it

| Before (M007.2/3) | Problem | Now |
|---|---|---|
| Hug, hands, flower were one or two still frames per person | No approach, no contact, no release | A posable rig with key poses, easing and overlap |
| A 320 ms slide to a shared point | People slid across the floor, sometimes through things | Both *walk* there on a route planned around walls and furniture |
| Each client started its own timer when the answer arrived | Two screens could be up to ~0.9 s apart | One server start time; every frame is a function of the server clock |
| No cancel, no stop, no interruption | You had to wait it out | Cancel, Stop, or simply walk away; either player, at any time |
| Refresh or late arrival lost the animation; the other one hugged the air | One-sided states | The running reaction is stored; a refresh joins at the right beat |
| Distance checked only when asking; "one pending" was check-then-insert | Reactions across rooms; two simultaneous invitations | Checked again at the answer, serialized under a lock; the same wish at the same time is a yes |
| Four unlabelled icons and a separate emoji row; emoji floating over a still body | Hard to read on a phone, generic | One labelled menu; every emote is acted out |

The old code paths (`playCouple`, `danceAt`, one-piece sprites) were removed, not kept beside the new ones.

## How it works

```
"yes" ─► /api/world/interact ─► applyReaction()  (pure rules, one locked transaction)
                                  └─ planReaction()  where they stand, how each of them walks there
         world_state row  m0074:reaction  { ask, duet: { startAt, endAt, stage }, bloom, rev }
              │  carried by the ordinary sync, only when its revision changes
              ▼
         ReactionStage.frame(serverNow) ─► perform(kind, t)  ─► two poses ─► painted live, arm in arm
```

- `src/game/rig.ts` — a character as numbers (lean, head, hands, feet…), so any two poses blend. `rig-art.ts` paints it with the *same brushes* as the walking sheet: at rest it is pixel-identical to the idle sprite.
- **Three layers per person** (far arm, body, near arm). Drawn as far–far–body–body–near–near, an arm really goes around somebody instead of clipping.
- `src/game/choreography.ts` — each reaction as key poses for two parts, plus its sounds and sparks. Pure functions: no timers, no randomness that could differ between screens.
- `src/game/reaction-plan.ts` — picks the place and both routes (small A*). A place is accepted only if *every* step of that choreography stands on free floor. Comfort looks for a bench, sofa or the pier first; the dance stays on the spot when there is no room to turn.
- `src/lib/reactions.ts` — invitation and performance rules. `reactions-server.ts` runs them under an advisory lock; retries carry the same id and change nothing.
- `src/game/reaction-stage.ts` — asks "what time is it on the server?" every frame. It has no state that could get stuck: when the time is over, both are ordinary walkers again.

**No schema change and no migration.** One additive `world_state` row; the existing `interactions` table receives one line per answered, cancelled or expired invitation. No new dependency, no new service, no paid feature.

**Network cost.** Nothing extra while idle. While somebody waits for an answer or a timed reaction runs, the client syncs every 350 ms, so a *Stop* arrives quickly.

### When things go wrong

| Situation | Result |
|---|---|
| Both press the same thing at once | It starts immediately |
| Both press different things | The first one asks; the other is told to answer first |
| Declined / cancelled / no answer for 30 s | Card disappears on both screens, a short line for whoever asked |
| Too far, or in another room, when answering | Explained; the invitation stays open for its 30 s |
| No space (tight corner) | The nearest suitable place, or a clear message |
| Walking away or *Stop* | Both are released, the body eases back to rest |
| Refresh / second tab / short network gap | Rejoins at the current beat; past sounds are not replayed |
| Partner gone for 8 s | The one who stays is released and told why. The one who is offline is released on their own screen too |
| Sleeping tab | Wakes at the current moment, or free if it is over |

## Sound

All synthesized in the browser (`audio.ts`): cloth and a warm chord for the hug, a small kiss, two different laughs (his and hers), a clap, a sigh. The dance has an original six-bar song written against the choreography: the run belongs to the twirl, the held note to the dip. *Dance music* has its own switch and is remembered per device. No files, no licences.

## Language

Names, buttons and system messages are English. What you say to each other stays in Tunisian Arabizi (`ask`, `react.sad` in `src/i18n/tn.ts`). **Please read these new lines once — they were not checked by another native speaker:**
`Bousa sghira mn 3and …?` · `Ija o93od b7dheya chwaya.` · `… 3andha nokta, tesma3ha?` · `Hét kaffek!` · `… 7zina chwaya… o93od b7dheha.`

## Review it

- **Isolated demo:** `/rehearsal-preview` — no account, no database, nothing saved. The panel plays any reaction, *Play all*, lets Maram invite you, or makes her say no. `?react=kiss` starts one directly, `?place=pier` changes the place.
- **Both screens at once:** `/rehearsal-preview?duo` — two independent frames, one demo server. Click into a side to control it.
- The demo exists only in Deploy Previews and explicit review builds (`SWY_VISUAL_PREVIEW=true`). A normal production build answers 404.

## Integrate it

```bash
git checkout main && git pull
git checkout -b feature/m007-4-multiplayer-reactions
# unzip the source package over the working tree, then:
npm ci && npx next typegen && npx tsc --noEmit && npx eslint . && npx vitest run && npm run build
git add -A && git commit -m "M007.4: advanced multiplayer reactions" && git push -u origin HEAD
```

Open a pull request; Netlify builds its Deploy Preview with the demo enabled. Nothing needs to be run against the database. After a production deploy, refresh both devices once, so no old tab stays open.

## Known limits

- Both characters have the same height; "taller" is acted (he bows, she goes on tiptoe).
- Whoever *asks* plays the giver, the comforter and the joke teller. In hug, kiss and dance, Iheb and Maram keep their own parts whoever asked.
- The server trusts reported positions between two known people, as before; only shared poses are checked.
