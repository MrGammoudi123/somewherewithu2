# Independent test world

This clone uses a fresh database, test-only invitations and its own session secret. With SWY_INDEPENDENT_COPY=1, the original encrypted personal chapter is not restored; public-world functionality is retained. Do not reuse production environment variables or keys. Without this explicit setting, the original production fail-closed checks remain intact.

The new world has its own recipient, fresh invitation configuration, neutral story copy, and no original encrypted personal payload in the current tree.
