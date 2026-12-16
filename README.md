# Kosmo-Rizdvo (Космо-Різдво)

An isometric browser game for a Christmas hackathon: on a snowy old-town market square, an astronaut on a
rocket collects candies and gifts, piles the gifts under the Christmas tree, and escapes the boss Svarliuk
and his Koliuchky minions.
The game is endless: it ends only when you run out of lives.

Stack: Vite + vanilla JS + three.js.

## Run locally

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev      # dev server, open the link printed in the terminal
npm run build    # production build into dist/
npm run preview  # preview the production build
```

## Deploy

Every push to `main` builds the game and publishes it to GitHub Pages
(`.github/workflows/deploy.yml`). One-time setup:
**Settings → Pages → Source: GitHub Actions**.

The game will be available at: https://s0me0ne-d.github.io/kosmo-rizdvo/

## World leaderboard (Supabase)

The top 10 is stored in [Supabase](https://supabase.com). Players don't sign up: the game reads the
public `scores` table and writes only through the validated `submit_score` function.

1. In the Supabase dashboard open **SQL Editor → New query**, paste [`supabase/schema.sql`](supabase/schema.sql)
   and press **Run** (safe to run again).
2. Local development: copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY` (Project Settings → API; the **anon/publishable** key only).
3. GitHub Pages: add the same two names as **Settings → Secrets and variables → Actions → Variables**
   (variables, not secrets: both values are public by design). The deploy workflow passes them to the build.

Without these values the game still works; the leaderboard simply stays offline.
In dev builds the console has a temporary helper: `await lb.top()`, `await lb.submitLast('Name')`.

## Structure

```
src/
  core/      game loop, states, EventBus
  world/     grid, levels, map building
  entities/  player, enemies, boss, projectiles
  systems/   AI, collisions, score, power-ups
  render/    renderer, camera, effects
  input/     keyboard, touch
  audio/     sound and music
  ui/        HUD, menus
  net/       leaderboard
```

## Security

This repository is public.

- Never commit secrets: `.env*` files are git-ignored (only `.env.example` with empty values is tracked).
- The Supabase **anon/publishable** key is the only key the game uses; it is passed at build time from GitHub Actions variables. The `service_role` key is never used in this project.
- The leaderboard database relies on Row Level Security: the public can only read, and writes go through one validated RPC function.
- Player names are validated and filtered before they are sent.
- The deploy workflow uses least-privilege permissions per job.

Step progress: [CHECKLIST.md](CHECKLIST.md). Assets and licenses: [CREDITS.md](CREDITS.md).
