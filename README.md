# Piñata

A 3D piñata game. It runs in the browser. It uses React, three.js, TanStack Start and Vite.

The game code lives in `src/pinata`. Each page is a route in `src/routes/prototype.*.tsx`.
This repo was split from the portfolio site (Garzafox/gggfox.com) with the full git history of the game.

## Run the game on your computer

1. Install Node.js 22 or later.
2. Run `corepack enable`.
3. Run `pnpm install`.
4. Run `pnpm dev`.
5. Open http://localhost:3000. The page redirects to `/prototype`, the list of all pages.
6. Open http://localhost:3000/prototype/jardin to see the garden.

## Commands

| Command | Use |
|---|---|
| `pnpm dev` | Start the dev server on port 3000. |
| `pnpm jardin` | Start the dev server on port 3003 and open the garden. |
| `pnpm animales` | Start the dev server on port 3003 and open the animals page. |
| `pnpm typecheck` | Generate CSS types and run the TypeScript check. |
| `pnpm test` | Run the unit tests. |
| `pnpm pinata:bake` | Pre-bake the models into `public/pinata`. |

## Docs

- `docs/game-vision.md`: the goal of the game.
- `docs/reference`: reference images and models.
- `.claude/skills/pinata-*`: skills for the agents that make animals, humans, buildings and plants.

The game is local only. It has no deploy yet.
