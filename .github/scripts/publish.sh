#!/usr/bin/env bash
# Publish only the staged dataset. A concurrent update can advance main
# after fetch. Retry fast-forward pushes without ever forcing a ref.
set -euo pipefail
if [[ $GITHUB_REF != refs/heads/main ]]; then
  echo "Skipping publication outside main"
  exit 0
fi
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
message=$1
shift
git add -- "$@"
git diff --cached --quiet && exit 0
git commit -qm "$message"
for attempt in 1 2 3 4 5; do
  git fetch origin main
  git rebase FETCH_HEAD
  if git push origin HEAD:main; then exit 0; fi
  sleep "$((attempt * 2))"
done
exit 1
