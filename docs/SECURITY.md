# Security & privacy

## Access
- No registration. Exactly two players exist: `host` and `guest`.
- Login requires an **invitation code**; only a salted SHA-256 hash is stored. Codes come from `INVITE_CODE_HOST` / `INVITE_CODE_GUEST`.
- Sessions: 256-bit random token, stored hashed, `httpOnly`, `SameSite=Lax`, `Secure` when `COOKIE_SECURE=true`, 120-day lifetime (world stays open through 2027).
- 8 failed attempts / 10 min / IP → 429.
- Every API route checks the session; unauthenticated requests get 401 (covered by the release checklist).

## Before launch (blocking)
1. Set `SESSION_SECRET`, `INVITE_CODE_HOST`, `INVITE_CODE_GUEST` to long random values. The public fallback and example codes are rejected; missing, invalid, or identical invitations fail closed.
2. Set `COOKIE_SECURE=true` and serve only over HTTPS.
3. Rotate codes after the rehearsal. Keep the existing session secret constant so active sessions survive. Restart all preview servers; the next request atomically reconciles invitation hashes by role. Send each invitation over a private channel.
4. Make sure the GitHub repo is **private**.

## Personal content
Instagram conversation exports, photos, letters and the midnight message are **never committed**. They live in `private/` (git-ignored) or in private object storage and are loaded by a seed script into the database at deploy time. See PERSONAL_CONTENT.md.

## Threat notes
- Position spoofing: irrelevant for 2 trusted players; clamped server-side to map bounds.
- Input length caps on chat (240), journal (2000), names (20); all React-rendered (no `dangerouslySetInnerHTML`).
- `robots: noindex` on the site.
