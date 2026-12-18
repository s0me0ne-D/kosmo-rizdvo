# Step checklist

Plan: [Step-by-step tasks](https://claude.ai/artifact/6LDrSXYp9WnDFmxCxYDVKw) · [Design plan](https://claude.ai/artifact/TbP7NEZ5am8yqBaUJBrteu)

## Stage A. Foundation

- [x] **Step 1. Repository, Vite and auto-deploy** (2026-12-15, PR #1, #2)
  - Vite 8 + three.js 0.187, `base: '/kosmo-rizdvo/'`.
  - `index.html`: fullscreen `<canvas id="game">` with `<div id="ui">` on top, non-scalable viewport.
  - `src/main.js`: dark blue background, rotating red cube, window resize, pixelRatio ≤ 2.
  - Folders `src/core, world, entities, systems, render, input, audio, ui, net` (with `.gitkeep`).
  - `.github/workflows/deploy.yml` from the Vite template (npm ci → build → upload-pages-artifact → deploy-pages on push to `main`).
  - Fix: deploy split into `build` and `deploy` jobs, pinned to `upload-pages-artifact@v4` + `deploy-pages@v4` (v5 pair failed with "No artifacts named github-pages").
  - `README.md`, `CREDITS.md`, `.gitignore`, this `CHECKLIST.md`.
- [x] **Step 2. Isometric camera, lighting, snow** (2026-12-15, PR #3)
  - `src/render/Renderer.js`: WebGL renderer, scene, shadows (moonlight DirectionalLight + HemisphereLight), fog.
  - `src/render/Camera.js`: OrthographicCamera at 45°/45°, `fitToBoard(width, height)` fits the board on landscape and portrait screens.
  - `src/render/Snow.js`: ~2500 falling flakes on `THREE.Points`, respawn at the top; volume scales with the view.
  - `src/render/Sky.js`: starry sky (points on a large sphere, only behind the board).
  - Temporary white 11×11 snow slab as the ground; `main.js` uses these modules instead of the cube.
- [x] **Step 3. Grid and text-based map** (2026-12-15, PR #4)
  - `src/world/levels/level1.txt`: 11×11 maze (`#` wall, `.` candy, `o` bauble, `T` tree, `N` nest, `P` player start); no dead ends, every open cell reachable.
  - `src/world/Grid.js` (no three.js): parsing, `isWalkable`, `neighbors`, `find`/`findAll`, `toWorld`.
  - `src/world/LevelBuilder.js`: ground slab sized to the map, walls as one `InstancedMesh`, cone tree, half-dome nest; shadows.
  - `src/config.js`: cell size, tile symbols, colours and balance placeholders for later steps.
  - Camera and shadow area fit the map size; level loaded with Vite `?raw`.
- [x] **Step 4. Game loop and game states** (2026-12-15, PR #5)
  - `src/core/Loop.js`: fixed 60 Hz logic step (accumulator), render every frame with interpolation alpha; long frames clamped.
  - `src/core/EventBus.js`: `on` / `off` / `emit` (+ shared `bus`).
  - `src/core/StateMachine.js`, `src/core/Game.js`: states `menu`, `playing`, `paused`, `roundWin`, `gameOver`; menu shows "Натисни будь-яку клавішу", map appears in `playing`.
  - Pause on Esc/P (or click), auto-pause on tab switch (`visibilitychange`).
  - FPS counter in the corner in dev builds only (`import.meta.env.DEV`); `src/ui/Overlay.js`, `ui.css`.
  - Security hardening (repo is public): `.env*` and keys git-ignored, least-privilege deploy workflow, README security section.

## Pending tweaks

- [x] Camera: show the field with a side (not a corner) facing the player and make it fill more of the screen (Denis, 2026-12-15; done 2026-12-16, PR #28).
  - The camera looks straight up the level from ~55° above, so screen directions match the arrow keys; smaller margin; the board stays clear of the HUD on every screen.
  - Fewer and smaller falling snowflakes (900 instead of 2500, 4 px instead of 7 px).
  - Follow-up (PR #29, Denis's 3D reference): a real perspective camera (42° field of view, 48° down) that fits the board tightly, so near walls look bigger and the far side recedes like a 3D game. The info page switches to an orthographic twin of the same scale once the camera arrives there, so its layout stays the same.
- [x] **Cosmonaut with the team logo** (2026-12-16, PR #32, Denis's request): a cosmonaut sits in an open cockpit in the rocket's hull, visible from the waist up (`render/Astronaut.js`). The hatch has a steel collar, a gold lip, rivets and a curved windscreen. His fabric-textured suit has shoulder pads, a flag patch, a chest control unit with a screen and buttons, a neck ring, folded sleeves, steel cuffs and gloves with thumbs. The helmet has a gold reflective visor in a frame, side lamps and a top camera. On his back is a life-support pack with a vent grille, oxygen tanks with valves, hoses to the chest unit and an antenna with a glowing star. The team logo (white open ring + yellow four-point star on navy, drawn on a canvas) is on the pack, so it shows whenever the rocket flies away from the camera. Fins are turned so none hides his back, and the launcher tube moved to the hull's side.
- [x] **Info page stays tilted** (2026-12-16, PR #31, Denis's request): no switch to a flat view on arrival. The rules, legs and stream are placed by casting rays from the tilted camera, so the snow page is seen in the same 3D perspective as the game.
- [x] **Continuous rocket movement again** (2026-12-16, PR #30, Denis's request; replaces one press = one cell)
  - A direction press sets the way the rocket flies; it keeps going cell after cell until a wall or a new direction. An early turn is remembered and taken at the first opening; turning back is instant. Swipes and the D-pad work the same way. The rules on the info page say so.

## Stage B. Player and collectibles

- [x] **Step 5. Rocket and keyboard controls** (2026-12-15, PR #6)
  - `src/input/Keyboard.js`, `src/input/Input.js`: WASD/arrows → `up/down/left/right`, Space → `fire`; one command stream for all sources; arrows don't scroll the page.
  - `src/entities/Player.js` (no three.js): cell-to-cell movement at `CONFIG.player.speed`, buffered turn at the next possible cell, instant U-turn, stops in front of walls; starts on `P`.
  - `src/render/PlayerView.js`: placeholder rocket (cone + cylinder + fins + flame), turns to the heading, hover bob and banking on turns, interpolated between logic steps.
  - Walls lowered to 0.6 so the rocket stays visible in corridors.
  - Change (PR #7, requested): step movement: one key press = one cell (smooth 6 cells/s glide); one press during a glide is queued; pressing into a wall only turns the rocket; holding a key for 0.3 s repeats steps (`holdToRepeat`, `repeatDelay` in config).
- [x] **Step 6. Candies, baubles, score and HUD** (2026-12-15, PR #8)
  - `src/systems/Collectibles.js` (no three.js): candies `.` = 5, baubles `o` = 10, collected on entering the cell, `collect` event.
  - `src/systems/Score.js`: combo for pickups within 1 s: ×2, ×3, ×4 (`config.js`), `score` / `comboEnd` events.
  - `src/render/CollectiblesView.js`: striped red-white candy canes (PR #9, were rings) and coloured baubles (InstancedMesh), slowly spinning and bobbing.
  - `src/ui/Hud.js` + `hud.css`: "Життя / Раунд / Очки" pills, combo label, floating "+N" above the rocket; Rubik font with Cyrillic.
- [x] **Step 7. Christmas tree, round win and lives** (2026-12-15, PR #10)
  - `src/render/TreeView.js`: each collected bauble flies to the tree in an arc and hangs there; tree, star and a warm light glow brighter with progress.
  - All baubles collected → `roundWin` screen "Раунд пройдено!" → after 3 s the next round (same map for now); score and lives carry over.
  - Lives: 3 at start, +1 every 10 000 points (max 5); `loseLife()` returns the rocket to the start with 2 s of blinking invulnerability (DEV key K for testing).
  - The game ends ONLY at 0 lives: game over screen with score, round, personal best and "Ще раз"; best score in localStorage (`src/core/Storage.js`, safe if storage is unavailable).

## Stage C. Enemies and boss

- [x] **Step 8. First Koliuchka and collisions** (2026-12-15, PR #11)
  - `src/systems/AI.js` (no three.js): BFS distance map over the grid; at each cell the enemy takes the step that is closest to the target, never turning back 180° unless it's a dead end.
  - `src/entities/Enemy.js`: grid movement at `CONFIG.enemies.speed` = 3.4 cells/s (the player steps per key press, up to 6 cells/s while holding), waits 2 s in the nest.
  - `src/systems/Collisions.js`: touch (< 0.5 cell between centres) → `hit` → `loseLife()`; Koliuchky return to the nest; rocket blinks 2 s.
  - `src/render/EnemyView.js`: placeholder Koliuchka: green spiky ball, one big eye, red scarf, hops while moving.
  - DEV key K removed.
- [x] **Step 9. Three Koliuchka types and behavior phases** (2026-12-15, PR #12)
  - Types (`src/systems/AI.js`): chaser (red scarf, target = player), ambusher (blue, up to 4 cells ahead of the player), wanderer (yellow, random turns, chases within 5 maze steps).
  - Phases: scatter 7 s (each heads to its own corner) ↔ chase 20 s, shared timer, `enemyPhase` event; timers in `config.js`.
  - Nest: Koliuchky leave one by one every 3 s; count per round from `CONFIG.enemies.countByRound` (3, 3, then 4).
  - DEV key G: coloured rings on each enemy's target cell (`src/render/DebugTargets.js`).
  - Fix (PR #13): Koliuchky never overlap. A cell an enemy stands on or moves into is taken; others pick another way (a 180° turn is allowed if it is the only free one) or wait. They leave the nest only when its cell is free, and waiting ones sit side by side in the nest.
- [x] **Step 10. Boss Svarliuk** (2026-12-15, PR #14)
  - `src/entities/Boss.js` (extends Enemy): health 3 (+1 per cycle, max 6), 70% speed, a 2 s dash at ×1.5 every 15 s. Takes part in the no-overlap rule.
  - Theft loop: walks to the tree, takes one bauble (tree progress drops), carries it in his sack to a free edge cell far from the tree and drops it there, hunts the player for 8 s, then steals again. A hit stuns him for 1.5 s and sends a carried bauble back to the tree. The round is won only when no bauble is in his sack.
  - Appears from round 2, 20 s into the round: jumps out of the nest, the camera zooms in briefly, banner "Сварлюк йде по свято!". Catching the player sends him back to the nest for 3 s.
  - Placeholder look (`src/render/BossView.js`): big lime fur ball, two amber eyes with sly brows, a grin, red-green striped scarf, sack (shows the stolen bauble), health bar above the head, stun stars. No Santa hat.
  - Defeat = +1000 points. DEV key B deals one hit until rockets exist (step 12).
  - Tuning (PR #15, Denis: round 1 was too hard): Koliuchky drawn at 72% size; round 1 has 2 Koliuchky at 2.6 cells/s, +0.2 cells/s per round up to 3.8; counts per round 2, 3, 3, then 4; they leave the nest 3 s after the start and every 5 s; touch distance 0.45. The boss uses 70% of the round's speed.

## Stage D. Power-ups and rockets

- [x] **Step 11. Stars and three power-ups** (2026-12-16, PR #16)
  - `src/systems/PowerUps.js`: a star every 20–25 s on a random cell at least 3 maze steps from the rocket (never in the nest); it vanishes after 10 s, blinking for the last 3 s. Pickup = +50 and a random effect; one effect at a time, a new one replaces the old; losing a life or a new round ends it.
  - Turbo-engine 6 s: rocket glide speed ×1.6 (longer blue flame).
  - Festive spirit 7 s: Koliuchky and Svarliuk turn blue, flee from the rocket at 60% speed (blink white for the last 2 s). Touching one knocks it: 200, 400, 800… (max 1600) points; a Koliuchka goes to the nest for 4 s, Svarliuk loses 1 health. Knocked ones are not frightened again in the same spirit.
  - Magnet 8 s: items within 2 cells fly to the rocket and are collected (pulsing golden ring).
  - HUD: icon with a circular timer (top right) and a short banner with the effect name. Star = golden ExtrudeGeometry star that spins and glows (`src/render/StarView.js`).
  - DEV key X: a star appears right away.
- [x] **Step 12. Rocket launcher** (2026-12-16, PR #17)
  - Fourth power-up in `PowerUps.js`: 3 shots or 10 s, whichever ends first; HUD shows "Ракетниця ×N".
  - `src/entities/Projectile.js`: Space fires a candy-cane rocket the way the rocket faces (3× player speed) until the first wall. No shot is used when facing a wall.
  - A hit Koliuchka is stunned for 3 s (stars, harmless), then vanishes to the nest and is back 8 s after the hit; +100 points. Svarliuk loses 1 health (3 hits defeat him, +1000). Events `shoot` and `enemyHit`.
  - Look: spinning striped candy cane with a sparkly trail (`src/render/ProjectilesView.js`), a small red launcher on the rocket.
  - DEV key B removed; DEV key L gives the launcher right away.
  - Speed tuning (PR #18, Denis: everything too fast): rocket 4.8 cells/s in round 1 (+0.1 per round, max 5.6; was a flat 6); Koliuchky 2.3 cells/s (+0.15 per round, max 3.6; was 2.6 → 3.8). Enemies go from ~48% to ~64% of the rocket's speed, like the gradual per-level ramp of classic maze-chase games.

## Design update

- [x] **Snowy old-town square** (2026-12-16, PR #19, Denis's request)
  - The board is a market square of an old city under snow: paving stones dusted with snow (canvas texture), snow drifts all around it, four old street lamps.
  - Maze walls are rounded blocks of packed snow with joints between neighbours, so they read as continuous snow walls.
  - Gifts instead of baubles (`ITEM.GIFT`, tile `o`): wrapped boxes with a ribbon and bow. Collected gifts fly to a pile under the tree; the tree's little lights, glow and star brighten as the pile grows. Svarliuk steals gifts from the pile and carries one in his sack.
  - Follow-up (PR #20): inner maze blocks are little old-town houses (pastel facades, lit windows, snowy gable roofs along the row); the outer ring stays a snow wall. Calmer paving: low-contrast stones and an even dusting of snow, so it does not flicker.
- [x] **Snow everywhere and the how-to-play page** (2026-12-16, PR #22, Denis's request)
  - The whole ground around the square is snow (a large snow field), so there is no empty space on screen; snowflakes land on it.
  - An "i" button (or the I key) pauses the game and slides the camera to the left, where the rules are written in the snow. "← До гри" (or Esc / I) slides back and resumes.
  - On that page Svarliuk stands over the view: only his fluffy lime legs (shell fur: separate hairs, darker roots, light tips) in red Christmas boots (white cuffs, a golden bell) are seen at the screen edges, the camera is behind him. Clicking (or dragging) on the snow leaves a yellow mark there. A joke, no anatomy shown.
- [x] **Melting snow on the how-to-play page** (2026-12-16, PR #23, Denis's request)
  - The page's snow is a fresh layer (a dense grid) that really melts: where the stream lands the snow sinks into a soft-edged hollow, turns wet yellow (darker at the bottom) and the hollow spreads unevenly; a little steam rises while it is warm. Replaces the flat yellow spots.
- [x] **Rules pressed into the snow, instant melt** (2026-12-16, PR #25, Denis's request)
  - The rules are laid out like a sign in the snow: a title between two snowflakes, a dotted divider with a star, and one row per rule with an icon (arrow keys, gift, Koliuchka, hat, star, space bar), a bold heading and the text, plus a playful footer.
  - Every letter and icon is engraved: a shaded groove with an inner shadow along the upper edge and a bright rim of packed snow along the lower edge; coloured icons get a faint tint (`render/SnowWriting.js`).
  - The snow melts as soon as the stream lands (an instant first hollow, then it keeps spreading); the stream reaches the snow faster. On narrow screens the legs stand half off the screen to give the rules more room.
  - Follow-up (PR #26): the melted snow and the stream are a pale, light lemon now, never dark or murky (Denis: the old colour looked a bit gross).
- [x] **New look for Svarliuk on the board** (2026-12-16, PR #24, Denis's request)
  - He runs on his legs instead of hovering: legs and arms swing with each step, a small bounce, he leans into the run (more while dashing).
  - Outfit: a red Christmas hat with a long floppy tip, a wide fluffy white band and a fluffy pompom (Denis's reference), a cranberry puffer jacket with a white fluffy hem and golden buttons, the striped scarf, and red Christmas boots with white cuffs. Furry lime head with tufty ears, hands and legs (shell fur, shared with the info page in `Fur.js`).
  - Still carries the sack with a stolen gift, turns blue in Festive spirit, shows stun stars and the health bar (the bar's red fill now draws correctly over its background).

## Stage E. Mobile controls, sound, menus

- [x] Step 13. Phone controls (2026-12-16, PR #27)
  - Swipes anywhere on the board (`input/Touch.js`, 30 px threshold): one swipe = one cell, like a key press; keeping the finger down after a swipe repeats steps like a held key; a new swipe can start without lifting the finger. Swipes count only while playing (the info page keeps its own finger controls).
  - Optional D-pad at the bottom left (`input/Joystick.js`): tap = one cell, hold = repeat. Turned on and off by the ✥ button; the choice is kept in localStorage. Off by default.
  - Round red "Вогонь" button at the bottom right, shown only while the launcher has rockets; pause button at the top left (`ui/TouchControls.js`). All buttons are at least 48 px.
  - Everything touch-only appears only on `(pointer: coarse)` screens (`body.touch`); menu and pause texts say "Торкнись…" there.
  - No scroll, pinch or double-tap zoom; short vibration on a star pickup and a longer one on losing a life (where the browser supports it).
  - Portrait screens: the camera keeps the whole board between the HUD and the D-pad (`Camera.setInsets`); HUD and buttons respect the safe area.
- [x] Step 14. Sound and music (2026-12-16, PR #33)
  - Deviation from the plan: no Howler and no audio files. Everything is synthesized with the Web Audio API (`audio/Synth.js`: tones with envelopes and pitch slides, three-partial bells, filtered noise, a compressor on the master bus), so there is nothing to download or license.
  - `audio/Sound.js` listens to the EventBus: a collect chime that climbs a pentatonic scale with the combo (gifts ring brighter), a star sparkle, power-up start/end, a candy-rocket whoosh, pops for knocked Koliuchky, a thud for boss hits, a falling phrase on losing a life, a jingle for an extra life, a round-win fanfare, a low rumble on the boss's arrival, a sneaky motif on a steal, a victory run on defeating him, and a game-over phrase.
  - `audio/Music.js`: a look-ahead note scheduler with two tracks and 1 s crossfades. The main track is "Shchedryk" by Mykola Leontovych (public domain), arranged for bells over the ostinato with the descending bass and sleigh bells. The boss track is an original tense loop on the same motif with drums. The boss music plays while Svarliuk is on the board.
  - Audio starts after the first click, tap or key (browser rule). Music is quieter in the menu, on pause and on the info page, and stops at game over.
  - Follow-up (PR #34, Denis's request): the info page has a sound for Svarliuk's stream on the snow. Three looping noise layers with wobbling filters (`Synth.loop`) make the splashing stream, its low body and the hiss of melting snow. They start when the stream lands, and the hiss fades a moment after it stops. InfoScene reports `peeStart` and `peeStop` on the EventBus.
  - Follow-up (PR #35): the stream now plays Denis's own recording (`public/audio/pee.mp3`, 120 KB). It is a 10 s mono clip from his 30 s file, high-passed, loudness-normalized and cross-faded at the seam so it loops without a click. It loads after the first user gesture and loops while the mouse or finger is held, with a short fade on release. Until it has loaded, a synthesized trickle plays instead (`Synth.waterBuffer`: hundreds of bubble blips with rising pitch).
  - Mute button 🔊/🔇 at the top left (below the pause button on touch screens) and the M key; the choice is kept in localStorage.
- [x] Step 15. Menu, pause, game over (PR #36)
  - `src/ui/Menu.js`: main menu over the live board while the camera slowly circles it ("Грати", "Рекорди", "Як грати", "Налаштування"); "Грати" glides the view back and starts the game.
  - Records: local top 10 of this device (`src/systems/Records.js`, localStorage); the world table comes in step 17.
  - "Як грати" opens the snow page with the rules (the one with Svarliuk's legs); "← До меню" brings the menu back (PR #37). Follow-up (PR #43, Denis): from the menu the camera goes straight to the rules page; the fly-around winds down during the slide instead of first returning to the game view.
  - Follow-up (PR #44, Denis): candies pulled by the magnet drop back to their cells when the rocket is hit (they used to keep following it); the hidden mobile-only joystick toggle no longer shows as an empty button in desktop settings.
  - Follow-up (PR #45, Denis): same-step collisions. The last gift wins the round even if an enemy touches the rocket in that step; a star taken in a step works at once (a spirit star frightens the enemy that touches the rocket then); several enemies touching at once: every frightened one is knocked and any other one costs a life.
  - Settings: sound on/off and, on touch screens, the D-pad; both stay in sync with the corner buttons.
  - Pause: "Продовжити", "Заново", "В меню". Game over: score, round, personal record or "Новий рекорд!", "Ще раз", "В меню", and an empty slot for the name field (step 17).
  - Screens cross-fade; arrows/WASD move the focus, Enter presses, Esc goes back (or resumes from pause); taps work everywhere.

- [x] Growing square (Denis, 2026-12-17, PR #48): every 3 rounds the map gets bigger, 11×11 → 13×13 → 15×15 → 17×17 (then it stays); more Koliuchky as rounds go on: round 1: 2, rounds 2–3: 3, 4–6: 4, 7–9: 5, 10–12: 6, 13–15: 7, then one more every 3 rounds up to 10; with many of them they all leave the nest within 18 s (PR #53). The view keeps the 11×11 scale and glides after the rocket once it is about 3 cells from the edge of the screen; arrows at the screen edge point to enemies out of view. DEV: N jumps to the next bigger square.

- [x] Easter egg (Denis, 2026-12-17, PR #49): a gift is buried somewhere under the info page's snow (a new spot each visit). When Svarliuk's stream melts the snow over it, it shines and can be tapped: +10000 points added to the current game's score. It is buried only when the page is opened from a game (playing or paused), and only on the first such visit after the page loads; a reload brings it back (PR #50). `submit_score` allows that much more (applied to the Supabase project on 2026-12-17).

- [x] Site description (Denis, 2026-12-18): the page title is now "Космо-Різдво: новорічна 3D-гра в браузері" (no "гра на ракеті"); the meta and manifest descriptions tell the story: help the cosmonaut save Christmas from Svarliuk on the snowy old-town square.

- [x] Longer player names (Denis, 2026-12-18): 2–24 characters instead of 2–16, in the game and in `submit_score` + the `scores` table check (applied to the Supabase project on 2026-12-18). Long names in the top 10 end with "…".

## Stage F. Supabase leaderboard

- [x] Step 16. Database and leaderboard client (2026-12-16, PR #38, #39)
  - Supabase project `kosmo-rizdvo` (EU). `supabase/schema.sql` is applied there and can be re-run safely.
  - Table `scores` (name 2–24, score, round_reached with no upper bound, duration_ms up to 3 h, session_id, created_at). RLS on; the public can only read `id, name, score, round_reached, duration_ms, created_at` (never `session_id`); direct insert/update/delete are rejected.
  - `submit_score(name, score, round, duration_ms, session_id)` (security definer, fixed `search_path`) is the only way in. It trims the name and allows only Ukrainian/Latin letters, digits, space, `_`, `-` and the apostrophe. Anti-cheat caps from the current balance: at most 500 points/s plus 2000 per reached round, a new round no faster than every 8 s, one result per 3 s per session (was 30 s, PR #42) and 120 a minute overall. Returns `{id, rank}`. Step 21 must raise the caps for cycles.
  - `src/net/Leaderboard.js`: `fetchTop10()` (most points first, earlier wins a tie) and `submit({name, score, round, durationMs})`; supabase-js loads lazily; 5 s timeout; every failure becomes a short error code (`offline`, `timeout`, `rate_limited`, …) and never breaks the game; session id (`crypto.randomUUID`) in localStorage. Without keys it stays offline.
  - The game counts play time without pauses or the info page (`Game.playTime`); `gameOver` now carries `durationMs`.
  - Keys come from `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (`.env.local`, git-ignored; `.env.example` tracked); `deploy.yml` passes them from repository variables. README explains the setup.
  - Temporary DEV helper in the console: `await lb.top()`, `await lb.submitLast('Name')` (removed in step 17).
  - Security pass (Denis's request): one-time run ids (`start_run`) so the server checks the duration against its own clock; private `runs` table; new tables/functions in `public` get no API access by default; Content Security Policy in the production page; workflow actions pinned to SHAs and `npm ci --ignore-scripts`; `npm audit` clean; no secrets in git history.
- [x] Step 17. Name entry, top 10 and offline mode (2026-12-16, PR #40)
  - Game over (only after the last life): a "Твоє ім’я" field with the last used name, "Зберегти рекорд" (or Enter). Same rule as the server: 2–24 Ukrainian/Latin letters, digits, space, `_`, `-`, apostrophe; plus a small rude-word filter (`CONFIG.names.banned`, `systems/NameFilter.js`, catches Latin look-alikes). Then the world top 10 (most points first) with the player's row highlighted, or their place below it, and "Ти на N місці у світі!".
  - While the name field has focus, keys go to it (no mute on M, no game input); on phones the panel moves to the top so the keyboard doesn't cover it.
  - "Рекорди": tabs "Світ" (Supabase) and "Мої" (this device); a spinning snowflake while loading; without a connection "Немає з’єднання, показуємо твої рекорди". This device's results are highlighted in the world table.
  - Offline: every result is always kept locally. If sending fails on the network, it waits in `pendingScores` (localStorage) and goes out on the `online` event or the next start. A run id that could not be had at the start is retried every 15 s during the game; a game played entirely offline stays on the device only (the server can't time it).
  - Errors: rate limit → "Зачекай кілька секунд"; supabase-js retries turned off so the offline message shows at once. The DEV console helper is gone.
  - Fix (PR #41, Denis: the panel jumped and buttons flickered on a computer): the panel moves up for typing only on touch screens; hovering a button no longer steals focus from the name field; only one red button at a time ("Зберегти рекорд", then "Ще раз"); the status line isn't rebuilt on every key; menu buttons no longer grow on hover or focus (only colour and a ring), so neighbours don't flicker.
  - Fix (PR #42, Denis: a second short game couldn't be saved): the per-session limit was one result per 30 s, so a game shorter than that right after a saved one got "wait". Now 3 s (just a double click); each game still counts once (one-time run id). Names don't have to be unique. An empty name gets "Введи своє ім’я…". Checked: typing a name changes nothing in the DOM besides the field; the HUD and menus don't rewrite the DOM per frame.

## Stage G. Visuals and levels

- [ ] Step 18. Real world and rocket models
- [x] **Hero picker** (2026-12-18, Denis's request): "Грати" opens "Обери героя" with a turning 3D preview (its own small WebGL canvas, drawn only while open). Three flying heroes: the cosmonaut's rocket, Santa in a lacquered sleigh (gold-painted panels, gilded runners, velvet seat, lantern, sack of presents, waving arm, fur trims and beard), and Rudolph (shell fur with a cream mane and belly, velvet antlers, glowing red nose with a small red light, collar with bells, flying gallop). Santa and Rudolph leave twinkling magic dust; turbo changes its colour. The choice is kept in localStorage (`hero`). Models live in `src/render/heroes/`; PlayerView takes a hero id.
  - Fix (Denis: long freezes when switching heroes and when a star appears): lights never come or go any more. The star, the hero's lamp/nose/flame and the blinking after a lost life only dim their light to 0, because a change in the number of visible lights makes three.js recompile every material. Built heroes are cached, and the other heroes are built and their shaders compiled in the background (`compileAsync`) a few seconds after the start and when the picker opens.
- [ ] Step 19. Svarliuk and Koliuchky models
- [ ] Step 20. Festive effects
- [ ] Step 21. Five levels, endless cycles and balance

## Stage H. Release

- [x] **Share preview and icons** (2026-12-16, PR #46, Denis's request): Ukrainian title and description, Open Graph and Twitter card tags with absolute URLs, `og-image.jpg` (1200×630: a detailed cosmonaut bust: gold mirror visor reflecting a lit Christmas square, Santa hat, team logo and Ukrainian flag patches, floating baubles, with the game title; source `tools/og-image.html`), rocket favicon (`favicon.svg`, `favicon.ico` 16/32/48), `apple-touch-icon.png`, `site.webmanifest` with 192/512 icons, `theme-color`. Everything is same-origin, so the CSP is unchanged.
- [ ] Step 22. Final check and deploy
