import './ui/ui.css';
import './ui/hud.css';
import { Game } from './core/Game.js';

const game = new Game({
  canvas: document.getElementById('game'),
  ui: document.getElementById('ui'),
});
game.start();

// Handy for debugging in the browser console during development.
if (import.meta.env.DEV) window.game = game;
