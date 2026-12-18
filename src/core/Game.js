import { Renderer } from '../render/Renderer.js';
import { Camera } from '../render/Camera.js';
import { Snow } from '../render/Snow.js';
import { SnowField } from '../render/SnowField.js';
import { InfoScene } from '../render/InfoScene.js';
import { InfoButtons } from '../ui/InfoButtons.js';
import { Grid } from '../world/Grid.js';
import { buildLevel } from '../world/LevelBuilder.js';
import { PlayerView, buildHero } from '../render/PlayerView.js';
import { heroById, DEFAULT_HERO, HEROES } from '../render/heroes/index.js';
import { Storage } from './Storage.js';
import { Player } from '../entities/Player.js';
import { Input } from '../input/Input.js';
import { Keyboard } from '../input/Keyboard.js';
import { Touch } from '../input/Touch.js';
import { TouchControls, isTouchDevice } from '../ui/TouchControls.js';
import { Sound } from '../audio/Sound.js';
import { SoundButton } from '../ui/SoundButton.js';
import { CONFIG } from '../config.js';
import { Overlay } from '../ui/Overlay.js';
import { Hud, POWER_INFO } from '../ui/Hud.js';
import { Collectibles } from '../systems/Collectibles.js';
import { Score } from '../systems/Score.js';
import { CollectiblesView } from '../render/CollectiblesView.js';
import { TreeView } from '../render/TreeView.js';
import { EnemyView, SCARF } from '../render/EnemyView.js';
import { Enemy } from '../entities/Enemy.js';
import { Boss, bossHealth } from '../entities/Boss.js';
import { BossView } from '../render/BossView.js';
import { touchingEnemies } from '../systems/Collisions.js';
import { PowerUps, POWER } from '../systems/PowerUps.js';
import { StarView } from '../render/StarView.js';
import { Projectile } from '../entities/Projectile.js';
import { ProjectilesView } from '../render/ProjectilesView.js';
import { EnemyPhases, SPAWN_ORDER, cornerCells } from '../systems/AI.js';
import { DebugTargets } from '../render/DebugTargets.js';
import { ITEM } from '../systems/Collectibles.js';
import { Menu } from '../ui/Menu.js';
import { localRecords, addLocalRecord } from '../systems/Records.js';
import { startRun, submitResult, fetchTop10, pendingCount, leaderboardEnabled } from '../net/Leaderboard.js';
import * as THREE from 'three';
import { FpsCounter } from '../ui/FpsCounter.js';
import { Loop } from './Loop.js';
import { StateMachine } from './StateMachine.js';
import { bus } from './EventBus.js';
import level1 from '../world/levels/level1.txt?raw';
import arena13 from '../world/levels/arena13.txt?raw';
import arena15 from '../world/levels/arena15.txt?raw';
import arena17 from '../world/levels/arena17.txt?raw';
import { EnemyArrows } from '../ui/EnemyArrows.js';

// The square grows every CONFIG.growth.everyRounds rounds; the last one stays.
const MAPS = [level1, arena13, arena15, arena17];

/** Which of MAPS a round is played on. */
export function mapIndex(round) {
  return Math.min(Math.floor((round - 1) / CONFIG.growth.everyRounds), MAPS.length - 1);
}

export const STATES = {
  MENU: 'menu',
  PLAYING: 'playing',
  PAUSED: 'paused',
  ROUND_WIN: 'roundWin',
  GAME_OVER: 'gameOver',
  INFO: 'info', // the how-to-play page; the game is paused
};

/**
 * Top-level game object: owns the loop, the state machine and the view.
 * Logic updates run only in the "playing" state; the scene (snow, sky)
 * keeps rendering in every state.
 */
/** Rocket speed for a round: grows a little each round up to CONFIG.player.maxSpeed. */
export function playerSpeed(round) {
  const p = CONFIG.player;
  return Math.min(p.speed + (round - 1) * p.speedPerRound, p.maxSpeed);
}

/** Koliuchka speed for a round: starts slow and grows up to CONFIG.enemies.maxSpeed. */
export function enemySpeed(round) {
  const e = CONFIG.enemies;
  return Math.min(e.speed + (round - 1) * e.speedPerRound, e.maxSpeed);
}

function isEditable(node) {
  return node instanceof HTMLElement && (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA' || node.isContentEditable);
}

/** How many Koliuchky play in a round (see CONFIG.enemies.countByRound). */
function enemyCount(round) {
  const { countByRound: list, extraEveryRounds, maxCount } = CONFIG.enemies;
  if (round <= list.length) return list[round - 1];
  const extra = Math.floor((round - list.length - 1) / extraEveryRounds) + 1;
  return Math.min(list[list.length - 1] + extra, maxCount);
}

/** Offset (in cells) of a waiting Koliuchka inside the nest: 1, 2 side by side, 3-4 in a 2×2 block, then 3 or 4 columns. */
function nestSlotOffset(slot, count) {
  const gap = 0.44;
  const cols = count <= 1 ? 1 : count <= 4 ? 2 : count <= 9 ? 3 : 4;
  const rows = Math.ceil(count / cols);
  const x = ((slot % cols) - (cols - 1) / 2) * gap * (cols > 3 ? 0.6 : cols > 2 ? 0.8 : 1);
  const z = (Math.floor(slot / cols) - (rows - 1) / 2) * gap;
  return { x, z };
}

export class Game {
  constructor({ canvas, ui }) {
    this.bus = bus;
    this.renderer = new Renderer(canvas);
    this.camera = new Camera();
    this.snowField = new SnowField(this.renderer.scene);
    this.snow = new Snow(this.renderer.scene);
    this.overlay = new Overlay(ui);
    this.fps = import.meta.env.DEV ? new FpsCounter(ui) : null;
    this.info = new InfoScene(this.renderer.scene, this.camera, canvas);
    this.infoButtons = new InfoButtons(ui, { onOpen: () => this.openInfo(), onClose: () => this.closeInfo() });

    this.input = new Input();
    new Keyboard(this.input);
    this.score = new Score(bus);
    this.hud = new Hud(ui, bus, () => this.rocketScreenPos());
    this.sound = new Sound(bus);
    this.soundButton = new SoundButton(ui, this.sound, () => this.menu?.refresh());
    // Phones and tablets: swipes on the canvas plus on-screen buttons.
    this.touch = isTouchDevice();
    document.body.classList.toggle('touch', this.touch);
    if (this.touch) {
      // No pinch or double-tap zoom (iOS Safari ignores user-scalable=no).
      for (const type of ['gesturestart', 'dblclick']) {
        document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
      }
      new Touch(canvas, this.input, () => this.fsm.is(STATES.PLAYING));
      this.touchControls = new TouchControls(ui, this.input, {
        onPause: () => this.togglePause(),
        onLayout: () => this.#fitCamera(),
      });
    }
    this.menu = new Menu(ui, {
      onPlay: () => this.play(),
      hero: () => this.heroId,
      setHero: (id) => this.setHero(id),
      onResume: () => this.togglePause(),
      onRestart: () => this.restart(),
      onMenu: () => this.fsm.set(STATES.MENU),
      onInfo: () => this.#menuToInfo(),
      isMuted: () => this.sound.muted,
      toggleMute: () => this.soundButton.toggle(this.sound),
      isDpad: this.touchControls ? () => this.touchControls.dpad : null,
      toggleDpad: () => this.touchControls?.toggleDpad(),
      touch: this.touch,
      records: () => localRecords(),
      leaderboard: {
        enabled: leaderboardEnabled,
        top: fetchTop10,
        submit: (name) =>
          this.lastResult ? submitResult({ name, ...this.lastResult }) : Promise.resolve({ ok: false, error: 'no_run' }),
        pendingCount,
      },
    });
    this.lives = CONFIG.player.startLives;
    this.nextLifeAt = CONFIG.player.extraLifeEvery;
    this.roundNumber = 1;
    this.knocks = 0; // enemies knocked during the current Festive spirit
    this.secretShown = false; // the easter egg gift: once per page load (not kept in localStorage)

    // The view is always fitted to the first (smallest) square; bigger ones scroll.
    this.heroId = heroById(Storage.get('hero', DEFAULT_HERO)).id;
    this.viewGrid = new Grid(level1);
    this.arrows = new EnemyArrows(ui);
    this.loadLevel(0);

    this.fsm = new StateMachine(bus);
    this.#addStates();

    this.loop = new Loop({
      update: (dt) => this.fsm.update(dt),
      render: (alpha, frameDt) => this.render(alpha, frameDt),
    });

    this.#bindInput();
    this.onResize = this.onResize.bind(this);
    window.addEventListener('resize', this.onResize);
    this.onResize();
  }

  /** Builds map MAPS[index] (the square, rocket, items, enemies…). */
  loadLevel(index) {
    this.mapIndex = index;
    if (this.level) this.renderer.scene.remove(this.level);
    this.grid = new Grid(MAPS[index]);
    this.level = buildLevel(this.grid);
    this.renderer.scene.add(this.level);
    this.renderer.fitShadow(Math.max(this.grid.worldWidth, this.grid.worldDepth));
    this.camera.fitToBoard(this.viewGrid.worldWidth, this.viewGrid.worldDepth);
    this.camera.setArea(this.grid.worldWidth, this.grid.worldDepth);

    this.playerView?.dispose();
    this.startCell = this.grid.find(CONFIG.tiles.PLAYER) ?? { x: 1, y: 1 };
    this.player = new Player(this.grid, this.startCell);
    this.playerView = new PlayerView(this.renderer.scene, this.grid, this.heroId);
    this.playerView.snap(this.player);

    this.items = new Collectibles(this.grid, bus);
    if (this.itemsView) this.renderer.scene.remove(this.itemsView.group);
    this.itemsView = new CollectiblesView(this.renderer.scene, this.grid, this.items);

    this.nestCell = this.grid.find(CONFIG.tiles.NEST) ?? this.startCell;
    this.corners = cornerCells(this.grid);
    this.phases ??= new EnemyPhases(bus);
    const tree = this.grid.find(CONFIG.tiles.TREE);
    this.treeCells = tree ? this.grid.neighbors(tree.x, tree.y) : [];
    this.edgeCells = this.#edgeCells();
    this.#spawnEnemies(1);
    this.#spawnBoss(1);
    this.debugTargets?.dispose();
    this.debugTargets = import.meta.env.DEV ? new DebugTargets(this.renderer.scene, this.grid) : null;

    this.powerUps = new PowerUps(this.grid, bus);
    this.starView?.dispose(this.renderer.scene);
    this.starView = new StarView(this.renderer.scene, this.grid, this.powerUps);
    this.itemsView.magnetTarget = () => this.playerView.root.position;
    this.projectiles = [];
    this.projectilesView?.dispose();
    this.projectilesView = new ProjectilesView(this.renderer.scene, this.grid);

    this.treeView?.dispose();
    this.treeView = new TreeView(this.renderer.scene, this.grid, this.level, bus);
    this.treeView.reset(this.items.count(ITEM.GIFT));
  }

  set worldVisible(v) {
    this.level.visible = v;
    this.playerView.visible = v;
    this.itemsView.visible = v;
    for (const ev of this.enemyViews) ev.visible = v;
    if (this.bossView) this.bossView.visible = v;
    this.starView.visible = v;
    this.projectilesView.visible = v;
    this.hud.visible = v;
  }

  /** Start a fresh game: full map, score 0, starting lives, round 1. */
  newGame() {
    this.score.reset();
    this.lives = CONFIG.player.startLives;
    this.nextLifeAt = CONFIG.player.extraLifeEvery;
    this.roundNumber = 1;
    this.playTime = 0; // seconds of real play (pauses and the info page excluded), for the leaderboard
    this.run?.finish(); // a game left half-way (restart, menu) gets no result
    this.run = null; // the server-side clock of this game (startRun), set when play begins
    this.hud.setLives(this.lives);
    this.startRound();
  }

  /** Reset the map for the current round number (score and lives stay). */
  startRound() {
    const index = mapIndex(this.roundNumber);
    if (index !== this.mapIndex) this.loadLevel(index);
    this.player.reset(this.startCell);
    this.playerView.snap(this.player);
    this.camera.track(this.playerView.root.position, 0, true);
    this.items.reset();
    this.itemsView.build();
    this.treeView.reset(this.items.count(ITEM.GIFT));
    this.#spawnEnemies(this.roundNumber);
    this.#spawnBoss(this.roundNumber);
    this.powerUps.reset();
    this.projectiles = [];
    this.phases.reset();
    this.hud.setRound(this.roundNumber);
    this.hud.hideBanner();
  }

  /** Create the round's Koliuchky: types in SPAWN_ORDER, leaving the nest one by one. */
  #spawnEnemies(round) {
    for (const v of this.enemyViews ?? []) v.dispose(this.renderer.scene);
    const count = enemyCount(round);
    const { releaseInterval, releaseWindow } = CONFIG.enemies;
    const interval = count > 1 ? Math.min(releaseInterval, releaseWindow / (count - 1)) : releaseInterval;
    const speed = enemySpeed(round);
    this.enemies = Array.from({ length: count }, (_, i) => {
      const type = SPAWN_ORDER[i % SPAWN_ORDER.length];
      return new Enemy(this.grid, this.nestCell, {
        type,
        corner: this.corners[i % this.corners.length],
        speed,
        delay: CONFIG.enemies.firstExitDelay + i * interval,
      });
    });
    this.enemyViews = this.enemies.map((e) => new EnemyView(this.renderer.scene, this.grid, e));
    if (this.level) for (const ev of this.enemyViews) ev.visible = this.level.visible;
  }

  /** Walkable cells on the outer ring of the maze, where Svarliuk drops stolen gifts. */
  #edgeCells() {
    const g = this.grid;
    const cells = [];
    for (let y = 0; y < g.height; y++) {
      for (let x = 0; x < g.width; x++) {
        const edge = x === 1 || y === 1 || x === g.width - 2 || y === g.height - 2;
        const special = (x === this.nestCell.x && y === this.nestCell.y) || (x === this.startCell.x && y === this.startCell.y);
        if (edge && !special && g.isWalkable(x, y)) cells.push({ x, y });
      }
    }
    return cells;
  }

  /** From CONFIG.boss.spawnRound on, Svarliuk waits in the nest and jumps out after spawnDelay. */
  #spawnBoss(round) {
    this.bossView?.dispose();
    this.boss = null;
    this.bossView = null;
    if (round < CONFIG.boss.spawnRound) return;
    const cycle = Math.floor((round - 1) / 5) + 1; // 5 maps per cycle (step 21)
    this.boss = new Boss(this.grid, this.nestCell, {
      bus,
      treeCells: this.treeCells,
      edgeCells: this.edgeCells,
      health: bossHealth(cycle),
      speed: enemySpeed(round) * CONFIG.boss.speedFactor,
      delay: CONFIG.boss.spawnDelay,
    });
    this.bossView = new BossView(this.renderer.scene, this.grid, this.boss, this.camera.persp);
    this.bossView.visible = this.level.visible;
  }

  /** Everything that moves on the grid and must not overlap: Koliuchky and the boss. */
  get actors() {
    return this.boss && !this.boss.defeated ? [...this.enemies, this.boss] : this.enemies;
  }

  #resetEnemies() {
    this.enemies.forEach((e, i) => {
      e.reset();
      this.enemyViews[i].snap();
    });
    this.phases.reset();
  }

  /** +1 life for every CONFIG.player.extraLifeEvery points (up to maxLives). */
  #checkExtraLife(total) {
    while (total >= this.nextLifeAt) {
      this.nextLifeAt += CONFIG.player.extraLifeEvery;
      if (this.lives < CONFIG.player.maxLives) {
        this.lives++;
        this.hud.setLives(this.lives);
        this.hud.floatText('+1 життя', true);
        bus.emit('lifeGained', this.lives);
      }
    }
  }

  /** Lose a life: back to the start with a short invulnerability, or game over. */
  loseLife() {
    if (!this.fsm.is(STATES.PLAYING) || this.player.invulnerable > 0) return;
    this.lives--;
    this.hud.setLives(this.lives);
    bus.emit('loseLife', this.lives);
    if (this.lives <= 0) {
      this.fsm.set(STATES.GAME_OVER);
      return;
    }
    this.powerUps.end(); // a power-up does not survive losing a life
    this.items.releasePull(); // candies flying to the rocket fall back to their cells
    this.player.reset(this.startCell);
    this.player.invulnerable = CONFIG.player.invulnerableTime;
    this.playerView.snap(this.player);
    this.#resetEnemies(); // Koliuchky go back to the nest
    // Svarliuk too (once he is out); a gift in his sack returns to the tree.
    if (this.boss?.announced && !this.boss.defeated) {
      this.boss.reset(CONFIG.boss.returnDelay);
      this.bossView.snap();
    }
  }

  /** Apply the active power-up to the rocket and the enemies (every logic step). */
  #applyPowerUps() {
    const pu = this.powerUps;
    this.player.speed = playerSpeed(this.roundNumber) * (pu.is(POWER.TURBO) ? CONFIG.powerUps.turbo.speedFactor : 1);
    const spirit = pu.is(POWER.SPIRIT);
    const ending = spirit && pu.active.time < CONFIG.powerUps.spirit.blinkTime;
    for (const e of this.actors) {
      e.setFrightened(spirit && !e.recovered && !e.inNest);
      e.frightEnding = ending;
    }
  }

  /** Launcher: fire a candy-cane rocket the way the rocket faces (if a shot is left and the way is open). */
  #fire() {
    const p = this.player;
    if (!this.powerUps.shots) return;
    if (!p.moving && !p.canGo(p.facing)) return; // facing a wall: keep the shot
    this.powerUps.useShot();
    const speed = playerSpeed(this.roundNumber) * CONFIG.powerUps.launcher.speedFactor;
    this.projectiles.push(new Projectile(this.grid, p.pos, p.facing, speed));
    bus.emit('shoot', { dir: p.facing });
  }

  /** Move projectiles; a hit stuns a Koliuchka (it then vanishes for a while) or costs Svarliuk 1 health. */
  #updateProjectiles(dt) {
    const l = CONFIG.powerUps.launcher;
    for (const pr of this.projectiles) {
      pr.update(dt);
      const e = pr.hitTest(this.actors);
      if (!e) continue;
      pr.alive = false;
      if (e === this.boss) {
        e.hit();
      } else {
        e.knockOut(l.stunTime, l.returnAfter);
        this.score.add(l.hitPoints);
      }
      bus.emit('enemyHit', { enemy: e });
    }
    this.projectiles = this.projectiles.filter((pr) => pr.alive);
  }

  /** Every gift is on the tree (none left on the field or in Svarliuk's sack). */
  #roundCleared() {
    return this.items.count(ITEM.GIFT) === 0 && !this.boss?.carrying;
  }

  /** Festive spirit: the rocket knocks a frightened enemy (200, 400, 800… points). */
  #knock(e) {
    const sp = CONFIG.powerUps.spirit;
    const points = Math.min(sp.knockPoints * 2 ** this.knocks, sp.knockPointsMax);
    this.knocks++;
    this.score.add(points);
    e.setFrightened(false);
    if (e === this.boss) {
      e.hit(); // −1 health (and +1000 via bossDefeated when it was the last one)
    } else {
      const i = this.enemies.indexOf(e);
      e.reset(sp.respawnDelay); // back to the nest
      this.enemyViews[i]?.snap();
    }
    e.recovered = true; // not frightened again during this spirit
    bus.emit('knock', { enemy: e, points });
  }

  /** Screen position (px) slightly above the rocket, for floating labels. */
  rocketScreenPos() {
    const v = new THREE.Vector3();
    this.playerView.root.getWorldPosition(v);
    v.y += 0.6;
    v.project(this.camera.camera);
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
  }

  #addStates() {
    const { overlay } = this;
    const renderWorld = (alpha, frameDt) => {
      this.playerView.power = this.powerUps.type;
      this.playerView.render(this.player, alpha, frameDt);
      this.starView.render(frameDt);
      this.hud.setPower(this.powerUps.type, this.powerUps.remaining, this.powerUps.shots);
      this.touchControls?.setShots(this.powerUps.shots);
      this.projectilesView.render(this.projectiles, alpha, frameDt);
      this.itemsView.render(frameDt);
      this.treeView.render(frameDt);
      // Koliuchky waiting in the nest sit side by side instead of in one spot.
      const waiting = this.enemies.filter((e) => e.inNest).sort((a, b) => a.wait - b.wait);
      this.enemyViews.forEach((ev, i) => {
        const slot = waiting.indexOf(this.enemies[i]);
        ev.nestOffset = slot < 0 ? null : nestSlotOffset(slot, waiting.length);
        ev.render(alpha, frameDt);
      });
      this.bossView?.render(alpha, frameDt);
      this.debugTargets?.render(this.enemies);
    };

    this.fsm
      .add(STATES.MENU, {
        // The menu sits on top of a fresh board while the view circles it.
        enter: () => {
          overlay.hide();
          this.leavingMenu = false;
          this.newGame();
          this.worldVisible = true;
          this.hud.visible = false;
          this.camera.startOrbit();
          this.menu.show('main');
        },
        exit: () => this.menu.hide(),
        render: renderWorld,
      })
      .add(STATES.PLAYING, {
        enter: (prev) => {
          this.worldVisible = true;
          overlay.hide();
          // The key that started or resumed the game must not move the rocket.
          this.input.clear();
          if (prev === STATES.MENU) this.newGame();
        },
        update: (dt) => {
          // The first moment of play: the server notes the start (anti-cheat clock).
          if (this.playTime === 0) this.run = startRun();
          this.playTime += dt;
          const cmd = this.input.consume();
          this.#applyPowerUps();
          this.player.request(cmd.direction);
          if (cmd.fire) this.#fire();
          this.player.update(dt);
          this.score.update(dt);
          this.items.collectAt(this.player.x, this.player.y);
          // Magnet: pull items in. When it runs out, items already in flight still
          // arrive (otherwise they would hang half-way, stuck to the rocket).
          const m = CONFIG.powerUps.magnet;
          this.items.attract(this.player.pos, this.powerUps.is(POWER.MAGNET) ? m.radius : -1, dt, m.pullTime);
          this.powerUps.update(dt, {
            player: this.player,
            items: this.items,
            blocked: (x, y) => x === this.nestCell.x && y === this.nestCell.y,
          });
          // A star taken this step works at once (a spirit star frightens the
          // enemy that touches the rocket in the same step).
          this.#applyPowerUps();
          // The last gift wins the round even if an enemy touches the rocket in the same step.
          if (this.#roundCleared()) return this.fsm.set(STATES.ROUND_WIN);
          this.phases.update(dt);
          this.#updateProjectiles(dt);
          const actors = this.actors;
          const ctx = { grid: this.grid, player: this.player, phase: this.phases.phase, enemies: actors, items: this.items };
          for (const e of actors) e.update(dt, ctx);
          // Several enemies can reach the rocket in one step: every frightened one is
          // knocked, and any other one costs a life.
          const touched = touchingEnemies(this.player, actors);
          for (const e of touched) if (e.frightened) this.#knock(e);
          const hit = touched.find((e) => !e.harmless); // knocked ones are back in the nest or stunned
          if (hit && this.player.invulnerable <= 0) {
            bus.emit('hit', hit);
            this.loseLife();
            return;
          }
          // The round is won when every gift is on the tree (none left in Svarliuk's sack).
          if (this.#roundCleared()) this.fsm.set(STATES.ROUND_WIN);
        },
        render: renderWorld,
      })
      .add(STATES.PAUSED, {
        enter: () => this.menu.show('pause'),
        exit: () => this.menu.hide(),
        render: renderWorld,
      })
      .add(STATES.ROUND_WIN, {
        enter: () => {
          this.roundTimer = CONFIG.round.winPause;
          overlay.show('Раунд пройдено!', `Далі раунд ${this.roundNumber + 1}`);
          bus.emit('roundWin', this.roundNumber);
        },
        update: (dt) => {
          this.playTime += dt; // the "round complete" screen is part of the run
          this.roundTimer -= dt;
          if (this.roundTimer <= 0) {
            this.roundNumber++;
            this.startRound(); // endless: the next round starts on the same map for now
            this.fsm.set(STATES.PLAYING);
          }
        },
        render: renderWorld,
      })
      .add(STATES.INFO, {
        enter: () => {
          overlay.hide();
          this.hud.visible = false;
          this.infoButtons.mode = 'none';
          this.infoButtons.back.textContent = this.infoReturn === STATES.MENU ? '← До меню' : '← До гри';
          this.info.open(Math.max(this.grid.worldWidth, this.grid.worldDepth), () => {
            if (this.fsm.is(STATES.INFO)) this.infoButtons.mode = 'info';
          });
        },
        render: renderWorld,
      })
      .add(STATES.GAME_OVER, {
        enter: () => {
          const score = this.score.total;
          const round = this.roundNumber;
          const best = addLocalRecord(score, round);
          const isRecord = score > best;
          this.hud.visible = false;
          // A short look at the board where it ended, then the screen fades in.
          clearTimeout(this.gameOverTimer);
          this.gameOverTimer = setTimeout(() => {
            if (this.fsm.is(STATES.GAME_OVER)) this.menu.show('gameover', { score, round, best: Math.max(best, score), isRecord });
          }, 700);
          this.run?.finish();
          const durationMs = Math.round(this.playTime * 1000);
          this.lastResult = { score, round, durationMs, run: this.run };
          bus.emit('gameOver', { score, round, durationMs });
        },
        exit: () => {
          clearTimeout(this.gameOverTimer);
          this.menu.hide();
        },
        render: renderWorld,
      });
  }

  #bindInput() {
    window.addEventListener('keydown', (e) => {
      // Typing a name: only the menu sees the key (no M for mute, no pause).
      if (isEditable(e.target)) {
        this.menu.handleKey(e);
        return;
      }
      if (e.repeat) return;
      if (this.fsm.is(STATES.INFO)) {
        if (e.code === 'Escape' || e.code === 'KeyI' || e.code === 'KeyP') this.closeInfo();
        return;
      }
      if (e.code === 'KeyM') {
        this.soundButton.toggle(this.sound);
        return;
      }
      if (this.menu.handleKey(e)) return;
      if (this.leavingMenu || !this.fsm.is(STATES.PLAYING)) return;
      if (e.code === 'KeyI' && this.openInfo()) return;
      if (e.code === 'Escape' || e.code === 'KeyP') this.togglePause();
      // DEV only: show where each Koliuchka is heading.
      if (import.meta.env.DEV && e.code === 'KeyG') this.debugTargets?.toggle();
      // DEV only: the launcher right away.
      if (import.meta.env.DEV && e.code === 'KeyL' && this.fsm.is(STATES.PLAYING)) this.powerUps.activate(POWER.LAUNCHER);
      // DEV only: jump to the next bigger square.
      if (import.meta.env.DEV && e.code === 'KeyN' && this.fsm.is(STATES.PLAYING)) {
        this.roundNumber += CONFIG.growth.everyRounds;
        this.startRound();
      }
      // DEV only: a star appears right away.
      if (import.meta.env.DEV && e.code === 'KeyX' && this.fsm.is(STATES.PLAYING) && !this.powerUps.star) this.powerUps.timer = 0;
    });

    bus.on('score', ({ total }) => this.#checkExtraLife(total));
    // The "i" button is there on the menu, in the game and on pause.
    bus.on('stateChange', ({ to }) => {
      if (to !== STATES.INFO) this.infoButtons.mode = [STATES.PLAYING, STATES.PAUSED].includes(to) ? 'game' : 'none';
      if (this.touchControls) this.touchControls.active = to === STATES.PLAYING;
    });

    // Svarliuk's moments.
    bus.on('bossSpawn', () => {
      this.bossView?.spawn();
      this.camera.pulse();
      this.hud.banner('Сварлюк йде по свято!', 2.5);
    });
    // Stars and power-ups.
    bus.on('starPickup', () => {
      this.score.add(CONFIG.score.star);
      vibrate(40);
    });
    bus.on('loseLife', () => vibrate([120, 60, 180]));
    bus.on('powerUp', ({ type }) => {
      this.knocks = 0;
      for (const e of this.actors) e.recovered = false;
      this.hud.banner(`${POWER_INFO[type].icon} ${POWER_INFO[type].label}!`, 1.4);
    });
    bus.on('powerUpEnd', () => {
      for (const e of this.actors) {
        e.recovered = false;
        e.setFrightened(false);
      }
    });

    // Easter egg: the gift under the info page's snow is worth points once per game.
    // It adds to the current game's score (sent to the leaderboard with it at game over).
    bus.on('secretGift', () => {
      const points = CONFIG.score.secretGift;
      this.score.add(points);
      this.infoButtons.say(`+${points.toLocaleString('uk-UA')} очок!`, 'Сварлюк розтопив сніг, а під ним був подарунок.');
    });
    bus.on('bossSteal', () => this.hud.banner('Сварлюк вкрав подарунок!', 1.6));
    bus.on('bossDefeated', () => {
      this.score.add(CONFIG.score.boss);
      this.hud.banner('Сварлюка переможено!', 2.5);
    });

    // Leaving the tab pauses the game.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.fsm.is(STATES.PLAYING)) this.fsm.set(STATES.PAUSED);
    });
  }

  /** Opens the how-to-play page (from the menu, the game or the pause). */
  openInfo() {
    if (this.info.isOpen || this.closingInfo) return false;
    const from = this.fsm.name;
    if (![STATES.MENU, STATES.PLAYING, STATES.PAUSED].includes(from)) return false;
    this.infoReturn = from;
    // The buried gift: only when the page is opened from a game, and only the
    // first such time after the page was loaded (a reload brings it back).
    const fromGame = from === STATES.PLAYING || from === STATES.PAUSED;
    this.info.secretEnabled = fromGame && !this.secretShown;
    if (this.info.secretEnabled) this.secretShown = true;
    this.fsm.set(STATES.INFO);
    return true;
  }

  /** Slides back from the how-to-play page and returns to where we were. */
  closeInfo() {
    if (!this.fsm.is(STATES.INFO) || !this.info.isOpen || this.camera.pan) return;
    this.closingInfo = true;
    this.infoButtons.mode = 'none';
    this.info.close(() => {
      this.closingInfo = false;
      if (this.infoReturn !== STATES.MENU) this.hud.visible = true;
      this.fsm.set(this.infoReturn);
    });
  }

  /** "Грати" in the main menu: the view glides back over the board, then the game starts. */
  play() {
    this.#leaveMenu(() => this.fsm.set(STATES.PLAYING));
  }

  /** Hides the menu and waits for the fly-around to settle before `then`. */
  #leaveMenu(then) {
    if (!this.fsm.is(STATES.MENU) || this.leavingMenu) return;
    this.leavingMenu = true;
    this.menu.hide();
    this.camera.stopOrbit(() => {
      this.leavingMenu = false;
      if (this.fsm.is(STATES.MENU)) then();
    });
  }

  /**
   * "Як грати" in the main menu: one continuous move from the circling view
   * straight to the rules page. The fly-around winds down while the camera is
   * already sliding over, instead of first returning to the game view.
   */
  #menuToInfo() {
    if (!this.fsm.is(STATES.MENU) || this.leavingMenu) return;
    this.menu.hide();
    this.camera.stopOrbit();
    this.openInfo();
  }

  /** The hero picker: swaps the player's model (on the board behind the menu too) and remembers it. */
  setHero(id) {
    id = heroById(id).id;
    if (id === this.heroId) return;
    this.heroId = id;
    Storage.set('hero', id);
    const visible = this.playerView.root.visible;
    this.playerView.dispose();
    this.playerView = new PlayerView(this.renderer.scene, this.grid, id);
    this.playerView.snap(this.player);
    this.playerView.visible = visible;
  }

  /** "Заново" on pause and "Ще раз" after game over: a new game right away. */
  restart() {
    this.newGame();
    this.hud.visible = true;
    this.fsm.set(STATES.PLAYING);
  }

  togglePause() {
    if (this.fsm.is(STATES.PLAYING)) this.fsm.set(STATES.PAUSED);
    else if (this.fsm.is(STATES.PAUSED)) this.fsm.set(STATES.PLAYING);
  }

  start() {
    this.fsm.set(STATES.MENU);
    this.loop.start();
    this.#warmHeroes();
  }

  /**
   * Builds the other heroes and compiles their shaders in the background a few
   * seconds after the start, so picking one later doesn't freeze the game.
   */
  #warmHeroes() {
    const r = this.renderer.renderer;
    const scene = this.renderer.scene;
    const queue = HEROES.map((h) => h.id).filter((id) => id !== this.heroId);
    const next = () => {
      const id = queue.shift();
      if (!id) return;
      const hero = buildHero(id, this.grid.cellSize);
      if (hero.model.parent) return next(); // already on screen
      const holder = new THREE.Group();
      holder.add(hero.model);
      holder.position.copy(this.playerView.root.position);
      Promise.resolve(r.compileAsync(holder, this.camera.camera, scene))
        .catch(() => {})
        .finally(() => {
          // Still not shown (the player might have picked it meanwhile): let go of it.
          if (hero.model.parent === holder) holder.remove(hero.model);
          setTimeout(next, 400);
        });
    };
    setTimeout(next, 2500);
  }

  render(alpha, frameDt) {
    // Ambient effects move even on menu and pause screens.
    this.snow.update(frameDt);
    this.camera.update(frameDt);
    this.info.update(frameDt);
    // Falling snow goes along with the view when it slides to the info page.
    this.fsm.render(alpha, frameDt);
    // On a square bigger than the view, the camera follows the rocket.
    const following = this.fsm.is(STATES.PLAYING) || this.fsm.is(STATES.ROUND_WIN);
    if (following) this.camera.track(this.playerView.root.position, frameDt);
    this.snow.points.position.copy(this.camera.offset).add(this.camera.follow);
    // Arrows at the screen edge to Koliuchky and Svarliuk out of view.
    this.arrows.update(following ? this.#arrowTargets() : [], this.camera.camera, this.camera.insets);
    this.renderer.render(this.camera.camera);
    this.fps?.tick(frameDt);
  }

  /** Enemies the arrows point to: out of the nest and not knocked out. */
  #arrowTargets() {
    const out = [];
    this.enemies.forEach((e, i) => {
      if (e.harmless) return;
      out.push({ pos: this.enemyViews[i].root.position, color: e.frightened ? '#5b8cff' : SCARF[e.type], boss: false });
    });
    if (this.boss && this.bossView && !this.boss.harmless) {
      out.push({ pos: this.bossView.root.position, color: this.boss.frightened ? '#5b8cff' : '#9bdc3c', boss: true });
    }
    return out;
  }

  /**
   * Keeps the board clear of the HUD at the top and, on portrait touch
   * screens, of the D-pad at the bottom.
   */
  #fitCamera() {
    const portrait = window.innerHeight > window.innerWidth;
    const top = this.hud.bar.getBoundingClientRect().bottom + 4;
    const bottom = this.touch && portrait ? this.touchControls.bottomInset : 0;
    this.camera.setInsets(top, bottom);
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.resize(w, h);
    this.camera.resize(w, h);
    this.#fitCamera();
    this.snow.fit(this.camera.viewRadius, this.renderer.pixelRatio);
    this.info.resize();
  }
}

/** Short buzz on phones that support it (ignored everywhere else). */
function vibrate(pattern) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Some browsers throw when vibration is blocked.
  }
}
