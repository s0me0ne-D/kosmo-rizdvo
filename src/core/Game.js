import { Renderer } from '../render/Renderer.js';
import { Camera } from '../render/Camera.js';
import { Snow } from '../render/Snow.js';
import { Sky } from '../render/Sky.js';
import { Grid } from '../world/Grid.js';
import { buildLevel } from '../world/LevelBuilder.js';
import { PlayerView } from '../render/PlayerView.js';
import { Player } from '../entities/Player.js';
import { Input } from '../input/Input.js';
import { Keyboard } from '../input/Keyboard.js';
import { CONFIG } from '../config.js';
import { Overlay } from '../ui/Overlay.js';
import { Hud } from '../ui/Hud.js';
import { Collectibles } from '../systems/Collectibles.js';
import { Score } from '../systems/Score.js';
import { CollectiblesView } from '../render/CollectiblesView.js';
import * as THREE from 'three';
import { FpsCounter } from '../ui/FpsCounter.js';
import { Loop } from './Loop.js';
import { StateMachine } from './StateMachine.js';
import { bus } from './EventBus.js';
import level1 from '../world/levels/level1.txt?raw';

export const STATES = {
  MENU: 'menu',
  PLAYING: 'playing',
  PAUSED: 'paused',
  ROUND_WIN: 'roundWin',
  GAME_OVER: 'gameOver',
};

/**
 * Top-level game object: owns the loop, the state machine and the view.
 * Logic updates run only in the "playing" state; the scene (snow, sky)
 * keeps rendering in every state.
 */
export class Game {
  constructor({ canvas, ui }) {
    this.bus = bus;
    this.renderer = new Renderer(canvas);
    this.camera = new Camera();
    this.sky = new Sky(this.renderer.scene, this.camera.dir);
    this.snow = new Snow(this.renderer.scene);
    this.overlay = new Overlay(ui);
    this.fps = import.meta.env.DEV ? new FpsCounter(ui) : null;

    this.input = new Input();
    new Keyboard(this.input);
    this.score = new Score(bus);
    this.hud = new Hud(ui, bus, () => this.rocketScreenPos());
    this.lives = CONFIG.player.startLives;
    this.roundNumber = 1;

    this.loadLevel(level1);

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

  loadLevel(text) {
    if (this.level) this.renderer.scene.remove(this.level);
    this.grid = new Grid(text);
    this.level = buildLevel(this.grid);
    this.renderer.scene.add(this.level);
    this.renderer.fitShadow(Math.max(this.grid.worldWidth, this.grid.worldDepth));
    this.camera.fitToBoard(this.grid.worldWidth, this.grid.worldDepth);

    if (this.playerView) this.renderer.scene.remove(this.playerView.root);
    this.startCell = this.grid.find(CONFIG.tiles.PLAYER) ?? { x: 1, y: 1 };
    this.player = new Player(this.grid, this.startCell);
    this.playerView = new PlayerView(this.renderer.scene, this.grid);
    this.playerView.snap(this.player);

    this.items = new Collectibles(this.grid, bus);
    if (this.itemsView) this.renderer.scene.remove(this.itemsView.group);
    this.itemsView = new CollectiblesView(this.renderer.scene, this.grid, this.items);
  }

  set worldVisible(v) {
    this.level.visible = v;
    this.playerView.visible = v;
    this.itemsView.visible = v;
    this.hud.visible = v;
  }

  /** Start a fresh game: full map, score 0, starting lives. */
  newGame() {
    this.player.reset(this.startCell);
    this.playerView.snap(this.player);
    this.items.reset();
    this.itemsView.build();
    this.score.reset();
    this.lives = CONFIG.player.startLives;
    this.roundNumber = 1;
    this.hud.setLives(this.lives);
    this.hud.setRound(this.roundNumber);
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
    this.fsm
      .add(STATES.MENU, {
        enter: () => {
          this.worldVisible = false;
          overlay.show('Космо-Різдво', 'Натисни будь-яку клавішу', { blink: true });
        },
      })
      .add(STATES.PLAYING, {
        enter: (prev) => {
          this.worldVisible = true;
          overlay.hide();
          // The key that started or resumed the game must not move the rocket.
          this.input.clear();
          if (prev !== STATES.PAUSED) this.newGame();
        },
        update: (dt) => {
          const cmd = this.input.consume();
          this.player.request(cmd.direction);
          this.player.update(dt, this.input.held);
          this.score.update(dt);
          this.items.collectAt(this.player.x, this.player.y);
        },
        render: (alpha, frameDt) => {
          this.playerView.render(this.player, alpha, frameDt);
          this.itemsView.render(frameDt);
        },
      })
      .add(STATES.PAUSED, {
        render: (alpha, frameDt) => this.playerView.render(this.player, alpha, frameDt),
        enter: () => overlay.show('Пауза', 'Натисни Esc або P, щоб продовжити'),
      })
      .add(STATES.ROUND_WIN, {
        enter: () => overlay.show('Раунд пройдено!'),
      })
      .add(STATES.GAME_OVER, {
        enter: () => overlay.show('Кінець гри', 'Натисни будь-яку клавішу'),
      });
  }

  #bindInput() {
    const startFromScreen = () => {
      if (this.fsm.is(STATES.MENU) || this.fsm.is(STATES.GAME_OVER)) {
        this.fsm.set(STATES.PLAYING);
        return true;
      }
      return false;
    };

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (startFromScreen()) return;
      if (e.code === 'Escape' || e.code === 'KeyP') this.togglePause();
    });

    this.overlay.onClick(() => {
      if (startFromScreen()) return;
      if (this.fsm.is(STATES.PAUSED)) this.togglePause();
    });

    // Leaving the tab pauses the game.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.fsm.is(STATES.PLAYING)) this.fsm.set(STATES.PAUSED);
    });
  }

  togglePause() {
    if (this.fsm.is(STATES.PLAYING)) this.fsm.set(STATES.PAUSED);
    else if (this.fsm.is(STATES.PAUSED)) this.fsm.set(STATES.PLAYING);
  }

  start() {
    this.fsm.set(STATES.MENU);
    this.loop.start();
  }

  render(alpha, frameDt) {
    // Ambient effects move even on menu and pause screens.
    this.snow.update(frameDt);
    this.sky.update(frameDt);
    this.fsm.render(alpha, frameDt);
    this.renderer.render(this.camera.camera);
    this.fps?.tick(frameDt);
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.resize(w, h);
    this.camera.resize(w, h);
    this.sky.fit(this.camera.viewRadius, this.renderer.pixelRatio);
    this.snow.fit(this.camera.viewRadius, this.renderer.pixelRatio);
  }
}
