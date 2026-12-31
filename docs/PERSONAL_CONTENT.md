# Personal content pipeline (private)

The conversation export is used **only** to personalise: question decks, hidden letters, memory objects, the midnight message, and the way characters talk. It never enters git.

## How to provide it
1. Request the export from Instagram (JSON). Place it in `private/instagram/` locally, or send it to the developer in the chat — do **not** push it.
2. A script (`scripts/build-memories.ts`, M006) will extract candidate memories into `private/memories.json` for **your review**. Nothing is used unless you approve it.
3. `scripts/seed-private.ts` loads the approved file into PostgreSQL (letters, questions, unlock dates). The app reads it from the DB.

> **Since M007.2** the midnight letter, frame photos and captions can be entered inside the game by the host (menu → *Prepare surprise*). They go straight to the private database; no file or script is needed. Café questions are added at the table.

## Content types we will craft from it
| Content | Where it appears |
| --- | --- |
| "How we met" questions, inside jokes, nicknames | Midnight Café question deck |
| Hidden letters, unlock dates | Secret Garden, Home mailbox |
| Photos / voice notes | Journal, Home picture frames |
| The finale message | Midnight Hill, 00:00 |
| Character names, colours, personality | Creator defaults, emote flavour |

Delete-on-request: `scripts/purge-private.ts` removes seeded content.
