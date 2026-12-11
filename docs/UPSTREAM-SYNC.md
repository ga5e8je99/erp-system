# Taking upstream fixes into a client instance

Each client has its own repository. You do not hand-merge three times: you keep
one upstream remote per client repo and merge it with a script.

## The model

```
ga5e8je99/erp-system        <- upstream (where you develop and fix things)
   |  fork/copy
   +--> masar-erp           <- his own instance
   +--> cgc-erp             <- client instance
   +--> ayman-erp           <- client instance
```

Every client repo keeps the original as a git remote called `upstream`. New work
lands in upstream's `main`. Each client pulls it when it wants it.

The reason this stays cheap is the branding layer: a client repo only ever
changes `src/branding/brand.config.ts`, `src/branding/demo-dataset.ts`,
`public/brand/*` and its own `.env`. Upstream changes the rest. Two people
editing different files merge without conflict.

## Day to day: take everything

```bash
cd cgc-erp
npm run sync:upstream              # merges upstream/main into sync/upstream-YYYYMMDD-HHMM
npm run sync:upstream -- v1.4.0    # or a specific tag/branch
```

`scripts/sync-upstream.sh` does, in order:

1. refuses to run on a dirty tree
2. adds the `upstream` remote if it is missing
3. fetches it
4. creates a dated sync branch off your current branch
5. merges `upstream/main` with `--no-ff`
6. if there are conflicts: lists them, tells you which ones are yours to keep,
   and stops (nothing is pushed, nothing is deployed)
7. if the merge succeeds: runs `typecheck`, `lint`, and the branding guard test
8. prints the diff command and the merge/deploy steps

Then you review, merge into your branch, deploy. The script never pushes and
never touches a database.

Set `UPSTREAM_URL` once if the repo moves:

```bash
export UPSTREAM_URL="https://github.com/ga5e8je99/erp-system.git"
```

## When you only want one fix

Do not merge the whole upstream. Cherry-pick the commit:

```bash
git fetch upstream
git cherry-pick <commit-sha>
```

This is the right move for a single bug fix or a small feature, and it is why
upstream commits should stay small and self-contained.

## What conflicts and what does not

| Path | Owner | On conflict |
| --- | --- | --- |
| `src/branding/brand.config.ts` | client | Keep the client's values. Take upstream's new fields. |
| `src/branding/demo-dataset.ts` | client | Keep the client's catalogue. |
| `public/brand/*` | client | Keep the client's files. |
| `prisma/migrations/*` | upstream | Never edit a migration that already ran. Add a new one. |
| everything else | upstream | Resolve normally, then run `npm run typecheck`. |

If upstream renames a `brand.config.ts` field, the merge will show it in one
file. Fix that file, run `npm run brand:check`, done.

## Rules that keep the merge cheap

1. **Client changes stay in the brand layer.** If a client needs a real code
   change, make it in upstream first (behind a brand flag if only some clients
   want it), then sync. Otherwise every client repo drifts and you are
   hand-merging three times, which is what this procedure exists to avoid.
2. **Never edit a migration that has already run** on a client. Add a new one.
3. **Do not change `package.json` dependencies in a client repo** unless you
   also change them upstream. Dependency diffs cause lockfile conflicts.
4. **Tag releases upstream** (`git tag v1.4.0 && git push --tags`). Then a client
   can merge a known-good tag instead of a moving `main`.

## Checking a client is still healthy after a sync

```bash
npm run typecheck
npm run lint
npm run brand:check     # fails if the product name leaked back into app code
npm test                # needs DATABASE_URL; DB-backed tests skip without it
```

Then, in the running app: open the dashboard, print one tax invoice, print one
purchase order, and open Settings → Company profile. Those are the screens that
carry brand and company data.
