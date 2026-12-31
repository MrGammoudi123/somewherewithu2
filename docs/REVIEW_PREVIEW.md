# M007.4 candidate review
Open `/rehearsal-preview` (Deploy Previews and explicit review builds only). It runs the real renderer, menus and rules with an in-memory stand-in for the server: no account, no database, nothing saved, no request to the game's API.

- **Panel, left:** *Watch a reaction*, *Play all*, *Maram asks you*, "Maram says yes when you ask" (untick it to see a refusal), places, cinema partner.
- **`?duo`:** both screens side by side, independent of each other, on one demo server. Click into a side to control it with the keyboard; on a phone, turn it upright to stack them.
- **Direct links:** `?react=hug|kiss|hands|dance|flower|comfort|laugh|five`, `?place=island|cafe|garden|home|pier|cinema|midnight`, `&hour=22`.

What the demo cannot show: a real network and two real devices. Those are covered by the two-session browser suite and still need two phones; see [results](M007_4_TEST_RESULTS.md).

# M007.2 candidate review
The draft deploy preview opens the actual candidate Phaser renderer, HUD, rooms and activity reducers. Its transport is an isolated in-memory simulation, not a second authenticated multiplayer service. It never calls the live journal, photo, login or activity APIs. No data is saved between reloads. It is intentionally only enabled on Deploy Preview builds (or explicit local visual preview builds). Production remains unchanged until the owner approves and merges.
Review map shortcuts jump to Island, Café, Garden, Home, Stars and Midnight. Midnight starts a 60-second rehearsal; after the show, enter the castle normally. A synthetic partner performs complementary demo tasks and follows the local player. Do not use the demo to certify real two-player synchronization.
English system menu, navigation, standard actions and controls; Tunisian story and creative world text. Package lock regenerated for the candidate's two new font dependencies.
Independent original-candidate build and 50 unit tests passed; two real test sessions logged in, hug, holding hands, dance and flower passed on retry. The café browser test stopped at guest presence after navigation; this requires investigation before release. No production database, private data or real credentials were accessed.
