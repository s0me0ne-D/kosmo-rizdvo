import './ui/ui.css';
import './ui/hud.css';
import { Game } from './core/Game.js';

const game = new Game({
  canvas: document.getElementById('game'),
  ui: document.getElementById('ui'),
});
game.start();

// Handy for debugging in the browser console during development.
if (import.meta.env.DEV) {
  window.game = game;
  // Temporary leaderboard test (step 16; removed in step 17 when the UI is in):
  //   await lb.top()                 → the world top 10
  //   await lb.submitLast('Денис')   → sends the last finished game
  //   await lb.submit({ name, score, round, durationMs })
  import('./net/Leaderboard.js').then((L) => {
    window.lb = {
      enabled: L.leaderboardEnabled,
      top: L.fetchTop10,
      submit: L.submit,
      submitLast: (name) =>
        game.lastResult ? L.submit({ name, ...game.lastResult }) : Promise.resolve({ ok: false, error: 'no game yet' }),
    };
  });
}
