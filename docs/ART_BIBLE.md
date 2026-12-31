# Art bible — decision record

**Chosen visual identity:** High-quality 2D **pixel art**, top-down / 2.5D, set on a **private magical island** at perpetual twilight-leaning light, with a real-time day/night cycle.

Why: pixel art is the only option that is (a) producible by us at quality in 9 days, (b) crisp and light on phones, (c) consistent across generated and hand-drawn pieces, and (d) cozy. A private island makes the "only two of us" fantasy literal, and the sakura gives the New Year / spring promise.

## M007.2 refinements
Sidi-Bou-Saïd accents (white lime, `#1f5a97`/`#2f78bd` doors, zellige, bougainvillea, jasmine); one-pixel dark contour on characters and props; ordered dithering for soft tones; 20×28 character frames; light revealed by a banded light map; Jersey 15 for pixel text because every Arabizi digit stays distinct. All art and sound is original and generated in code. Fonts: Jersey 15 and Nunito, SIL Open Font License, self-hosted via Fontsource.

## M007.4 refinements
Reactions are posed on a rig that uses the walking sheet's own brushes, so proportions, clothes and faces never change. Rules: poses change at 20 drawings per second and always land on whole pixels; faces lead the movement; arms in front of somebody get a deep tone of their own colour as contour, never black; one light side per limb (top or left); hearts, tears and `hhh` are drawn, not emoji. Subtle beats loud: a kiss has one heart.

## Palette
| Role | Colours |
|---|---|
| Grass | `#5aa874` `#4a9567` `#74c088` |
| Stone path | `#e9dcc0` `#d2c19b` |
| Water | `#3b6fb5` `#79b4ea` |
| Sakura | `#f4a6c6` `#ffc9de` `#d97ba4` |
| Lantern light | `#ffd27a` `#fff1b8` |
| Night | `#343e78` multiply overlay |
| UI | Ink `#1b1740`, rose `#ff8fb8`, gold `#ffd27a` |

## Rules
- Native tile 16×16; characters 16×24; camera zoom is always an integer (2–4×) with nearest-neighbour sampling.
- Light from top-left; 2–3 tone shading per material; no pure black outlines (use darkened hue).
- Night = multiply overlay + additive lantern glows + fireflies. Day = petals only.
- Every location has one signature light colour: café amber, cinema crimson, garden pink, home teal, hill gold.

## Pipeline
concept → palette check → generate/paint → extract & transparency clean → atlas → register texture key → in-game screenshot review → approve.
Current stage: procedural generators (`src/game/art.ts`). Next: hand-painted atlases in `assets/` that override texture keys.

## Audio direction
Soft felt-piano + music-box ambient loop, water and wind beds, wood footsteps on bridge, gentle chime for interactions; midnight track builds from silence to full fireworks. Original or CC0/licensed only; licence log in `assets/audio/LICENSES.md`.
