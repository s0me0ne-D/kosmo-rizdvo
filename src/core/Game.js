import { Renderer } from '../render/Renderer.js';
import { Camera } from '../render/Camera.js';
import { Snow } from '../render/Snow.js';
import { Sky } from '../render/Sky.js';
import { Grid } from '../world/Grid.js';
import { buildLevel } from '../world/LevelBuilder.js';
import { Overlay } from '../ui/Overlay.js';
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
  }

  #addStates() {
    const { overlay } = this;
    this.fsm
      .add(STATES.MENU, {
        enter: () => {
          this.level.visible = false;
          overlay.show('Космо-Різдво', 'Натисни будь-яку клавішу', { blink: true });
        },
      })
      .add(STATES.PLAYING, {
        enter: () => {
          this.level.visible = true;
          overlay.hide();
        },
        update: () => {
          // Game logic will be added here in the next steps.
        },
      })
      .add(STATES.PAUSED, {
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
