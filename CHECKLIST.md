# Step checklist

Plan: [Step-by-step tasks](https://claude.ai/artifact/6LDrSXYp9WnDFmxCxYDVKw) · [Design plan](https://claude.ai/artifact/TbP7NEZ5am8yqBaUJBrteu)

## Stage A. Foundation

- [x] **Step 1. Repository, Vite and auto-deploy** (2026-12-15)
  - Vite 8 + three.js 0.187, `base: '/kosmo-rizdvo/'`.
  - `index.html`: fullscreen `<canvas id="game">` with `<div id="ui">` on top, non-scalable viewport.
  - `src/main.js`: dark blue background, rotating red cube, window resize, pixelRatio ≤ 2.
  - Folders `src/core, world, entities, systems, render, input, audio, ui, net` (with `.gitkeep`).
  - `.github/workflows/deploy.yml` from the Vite template (npm ci → build → upload-pages-artifact → deploy-pages on push to `main`).
  - Fix: deploy split into `build` and `deploy` jobs, pinned to `upload-pages-artifact@v4` + `deploy-pages@v4` (v5 pair failed with "No artifacts named github-pages").
  - `README.md`, `CREDITS.md`, `.gitignore`, this `CHECKLIST.md`.
- [ ] Step 2. Isometric camera, lighting, snow
- [ ] Step 3. Grid and text-based map
- [ ] Step 4. Game loop and game states

## Stage B. Player and collectibles

- [ ] Step 5. Rocket and keyboard controls
- [ ] Step 6. Candies, baubles, score and HUD
- [ ] Step 7. Christmas tree, round win and lives

## Stage C. Enemies and boss

- [ ] Step 8. First Koliuchka and collisions
- [ ] Step 9. Three Koliuchka types and behavior phases
- [ ] Step 10. Boss Svarliuk

## Stage D. Power-ups and rockets

- [ ] Step 11. Stars and three power-ups
- [ ] Step 12. Rocket launcher

## Stage E. Mobile controls, sound, menus

- [ ] Step 13. Phone controls
- [ ] Step 14. Sound and music
- [ ] Step 15. Menu, pause, game over

## Stage F. Supabase leaderboard

- [ ] Step 16. Database and leaderboard client
- [ ] Step 17. Name entry, top 10 and offline mode

## Stage G. Visuals and levels

- [ ] Step 18. Real world and rocket models
- [ ] Step 19. Svarliuk and Koliuchky models
- [ ] Step 20. Festive effects
- [ ] Step 21. Five levels, endless cycles and balance

## Stage H. Release

- [ ] Step 22. Final check and deploy
