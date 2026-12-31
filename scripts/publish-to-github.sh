#!/usr/bin/env bash
# One-time: create the private repo and push the foundation. Requires `gh auth login`.
set -euo pipefail
git init -b main
git add .
git commit -m "M001: project foundation — engine, auth, multiplayer slice, docs, CI"
gh repo create gammoudiiheeb-afk/somewhere-with-you --private --source . --push
