# M007.6 — Our time

The menu has an Our time card for both authenticated players, showing years, calendar months, remaining days and total elapsed calendar days. It uses Africa/Tunis and the existing synchronized server clock. It does not change the in-game time-together statistics, database schema, invitation codes or midnight finale.

## Configure privately

On the production hosting project add the server environment variable `RELATIONSHIP_START_DATE` in YYYY-MM-DD format. Set it before the next production deploy. Do not put the real date in GitHub, a public preview, or a NEXT_PUBLIC variable. Missing, invalid or future dates hide the card. Both players receive the date only after authentication.

## Preview

Open the isolated rehearsal preview, click the three-line menu, then Our time. The public review uses an explicitly labelled example date, not private data. The card updates from the existing world sync; it creates no extra polling.

No migrations are needed.
