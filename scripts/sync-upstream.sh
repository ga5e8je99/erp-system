#!/usr/bin/env bash
#
# Merge upstream fixes and features into a client instance.
#
#   npm run sync:upstream              # merge the latest upstream main
#   npm run sync:upstream -- v1.4.0    # merge a tag or branch instead
#
# What it does:
#   1. refuses to run on a dirty working tree
#   2. fetches the `upstream` remote (adds it if it is missing)
#   3. creates a dated sync branch off the current branch
#   4. merges upstream in with --no-ff
#   5. runs typecheck, lint and the branding guard
#   6. prints what to do next
#
# It never pushes, never deploys, and never touches your production database.
set -euo pipefail

UPSTREAM_REMOTE="${UPSTREAM_REMOTE:-upstream}"
UPSTREAM_URL="${UPSTREAM_URL:-https://github.com/ga5e8je99/erp-system.git}"
TARGET="${1:-main}"

step() { printf '\n\033[1m==> %s\033[0m\n' "$1"; }
fail() { printf '\n\033[31m%s\033[0m\n' "$1" >&2; exit 1; }

step "Checking the working tree"
if [ -n "$(git status --porcelain)" ]; then
  fail "Working tree is dirty. Commit or stash your changes first."
fi

CURRENT_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
[ "$CURRENT_BRANCH" != "HEAD" ] || fail "You are in a detached HEAD. Check out a branch first."

step "Checking the upstream remote"
if ! git remote get-url "$UPSTREAM_REMOTE" >/dev/null 2>&1; then
  echo "No '$UPSTREAM_REMOTE' remote yet, adding $UPSTREAM_URL"
  git remote add "$UPSTREAM_REMOTE" "$UPSTREAM_URL"
fi

step "Fetching $UPSTREAM_REMOTE"
git fetch "$UPSTREAM_REMOTE" --prune --tags

SYNC_BRANCH="sync/upstream-$(date +%Y%m%d-%H%M)"
step "Creating $SYNC_BRANCH from $CURRENT_BRANCH"
git switch -c "$SYNC_BRANCH"

step "Merging $UPSTREAM_REMOTE/$TARGET"
if ! git merge --no-ff --no-edit "$UPSTREAM_REMOTE/$TARGET" -m "chore: sync with $UPSTREAM_REMOTE/$TARGET"; then
  CONFLICTS="$(git diff --name-only --diff-filter=U || true)"
  printf '\n\033[33mMerge stopped on conflicts in these files:\033[0m\n%s\n' "$CONFLICTS"
  cat <<'EOF'

Almost always these are branding files, because upstream renamed something the
brand layer owns:

  src/branding/brand.config.ts     keep YOUR client's values
  src/branding/demo-dataset.ts     keep YOUR client's catalogue
  public/brand/*                   keep YOUR client's logo and icons
  .env                             not in git, untouched

For those, take upstream's structure and re-apply your values:

  git checkout --ours src/branding/brand.config.ts
  git checkout --theirs <the file that upstream restructured>

Anything else (services, pages, schema) is a real code conflict: resolve it
normally, then run `npm run typecheck` before continuing.

Then finish the merge with:
  git add <files>
  git commit
  npm run sync:upstream:check
EOF
  exit 1
fi

step "Checking the merged result"
npm run typecheck
npm run lint
npm run brand:check

if [ -n "${DATABASE_URL:-}" ] && [ -f .env ]; then
  echo "DATABASE_URL found, running the full test suite"
  npm test
else
  echo "No DATABASE_URL in this shell, skipping the DB-backed tests."
  echo "Run 'npm test' after loading .env if you want the full suite."
fi

step "Done"
cat <<EOF
Merged $UPSTREAM_REMOTE/$TARGET into $SYNC_BRANCH.

Next:
  1. Skim the diff, especially anything that touches invoices, tax or documents:
       git diff $CURRENT_BRANCH..$SYNC_BRANCH --stat
  2. Open a pull request and review it, or merge locally:
       git switch $CURRENT_BRANCH && git merge --no-ff $SYNC_BRANCH
  3. Deploy, then check one printed invoice and one report.
  4. Delete the sync branch once it is merged.

If you only want one specific fix instead of everything, skip this script and use:
  git fetch $UPSTREAM_REMOTE
  git cherry-pick <commit-sha>
EOF
