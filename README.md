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
After a game the player types a name; results that can't be sent wait on the device and go out when the
network is back. The "Рекорди" menu has a world tab and a this-device tab.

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
- The Supabase **anon/publishable** key is the only key the game uses; it is public by design and passed at
  build time from GitHub Actions variables. The `service_role` / secret key is never used in this project.
- Leaderboard database (`supabase/schema.sql`): Row Level Security on every table; the public can only read
  the safe columns of `scores`; writes go only through `start_run` / `submit_score`, which check the name,
  the numbers, rate limits and the real time since the game started on the server (one-time run id).
  New tables in `public` get no API access by default.
- Player names may contain only letters, digits, space, `_`, `-` and the apostrophe, and the UI renders
  them as text, never as HTML.
- The production page has a Content Security Policy: scripts only from this site, network only to this
  site and the Supabase project.
- The deploy workflow uses least-privilege permissions per job, actions pinned to commit SHAs, and
  `npm ci --ignore-scripts`.

Step progress: [CHECKLIST.md](CHECKLIST.md). Assets and licenses: [CREDITS.md](CREDITS.md).
