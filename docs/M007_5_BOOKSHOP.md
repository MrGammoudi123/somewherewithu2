# M007.5 — Maktabet Maram (review candidate)
A walkable castle bookshop with animated NPCs, shelf picking, gift wrapping, order drop-off, cashier
change, fictional DT balance, decor upgrades and Biscuit the cat. Existing gallery memories remain.
The direct Arena demo was adapted to the existing Netlify Deploy Preview-only route: production root
still requires invitations; real shop is guarded by the original midnight clock.
The original Netlify database adapter, dependency manifest, migrations, CI, lockfile and cinema films
are retained. No live data was accessed or migrated. Production release requires owner's approval.

## Review
On the deploy preview, open /rehearsal-preview?place=gallery. Start as Maram, move to stationery,
welcome Sami, select his order (Fountain Pen), wrap at the wrapping table, then take it to the
counter. The simulated Iheb handles checkout. Select Iheb or Duo to test the cashier.
Preview is local simulated state; no production database.
 
## Evidence
Candidate: 134 unit tests, lint and production build passed. On a desktop Chromium demo the reviewer
walked to the shelves, picked the pen, tied a ribbon, walked to the counter, and saw 1 sale, 17 DT
(up from 6 DT), plus the next customer. Mobile 390×844 showed no horizontal overflow or page errors,
with the camera following the local character. Real two-network play still unverified.
The review branch additionally routes NPCs around furniture, and tests continuous collision-free
routes between every shop waypoint. All 135 unit tests passed after this patch.
