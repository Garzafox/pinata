# CLAUDE.md

This file tells an agent how to work in this repository. The `README.md` explains the game and how to run it.

## Commands

Node 22 or later and pnpm 10 (`packageManager` in `package.json`) are required. CI runs the first four commands.

| Command | Use |
|---|---|
| `pnpm install --frozen-lockfile` | Install the locked dependencies. |
| `pnpm typecheck` | Generate the CSS types, then run `tsc --noEmit`. |
| `pnpm build` | Run `vite build`. |
| `pnpm test` | Run the unit tests with `node --test`. They need no browser and no GPU. |
| `pnpm dev` | Start the dev server on port 3000. |
| `pnpm pinata:bake` | Pre-bake the models into `public/pinata`. Do not run it in CI. |

The repo has no lint script.

## Repo map

| Path | Content |
|---|---|
| `src/pinata/` | Game code. Each page is a route in `src/routes/prototype.*.tsx`. |
| `scripts/` | Tools: bake (`scripts/pinata/`), perf gates (`scripts/perf/`), shot and check scripts. |
| `docs/` | Game vision, guides for animals, humans, buildings and flora, perf reviews, reference images. |
| `.claude/skills/pinata-*` | Skills for animals, humans, buildings and flora. Read the skill before you change that kind of model. |

## How to measure performance

1. Start a dev server for the tree that you measure.
2. Run `node scripts/perf/views.mjs <base-url> --tree <path>`. It compares draw calls, triangles and GL objects with `scripts/perf/baseline.json`.
3. Never edit the numbers in `scripts/perf/baseline.json` by hand. Read the header of `views.mjs` for `--update`.
4. The perf scripts need a browser. CI does not run them.

## Rules for agents

1. Open one issue for each unit of work. One pull request closes one issue. Put `Closes #<n>` in the description.
2. A pull request that does only part of an issue opens a follow-up issue for the remaining part before it merges.
3. A performance pull request shows numbers before and after. Name the command and the machine.
4. A refactor of a model shows an identical bake hash before and after.
5. A bug fix adds a test that fails before the fix.
6. Never push to `main`. Work on a feature branch in a worktree under `.claude/worktrees/<name>`.
7. After you open a pull request, watch its checks. Fix each failure. Do not report the pull request as done while a check is red or running.
8. Write docs, commits and pull request text in ASD-STE100 Simplified Technical English.

## Merge rule

Decision of the owner, 2026-12-06.

1. An agent may merge its own pull request with `gh pr merge <n> --squash --delete-branch`. All checks must be green. The pull request must not have the `owner-merge` label.
2. If the change touches an owner path, add the `owner-merge` label and do not merge. The owner merges.
3. Never use `--admin`. Never remove the `owner-merge` label.

Owner paths (first version, the owner confirms the list):

1. `.github/`, including workflows and CODEOWNERS.
2. Deploy config.
3. Secrets and the files that handle them.
