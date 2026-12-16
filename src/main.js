import './ui/ui.css';
import './ui/hud.css';
import { Game } from './core/Game.js';
import { initLeaderboard } from './net/Leaderboard.js';

const game = new Game({
  canvas: document.getElementById('game'),
  ui: document.getElementById('ui'),
});
game.start();

// Results that could not be sent earlier go out now or when the network is back.
initLeaderboard();

// Handy for debugging in the browser console during development.
if (import.meta.env.DEV) window.game = game;
