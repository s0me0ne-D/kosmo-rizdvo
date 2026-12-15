// Single source of truth for sizes, colours and game balance.
// Numbers marked "later" are placeholders for upcoming steps (see CHECKLIST.md).

export const CONFIG = {
  grid: {
    cellSize: 1, // world units per grid cell
  },

  // Characters used in level files (src/world/levels/*.txt).
  tiles: {
    WALL: '#',
    CANDY: '.',
    BAUBLE: 'o',
    TREE: 'T',
    NEST: 'N',
    PLAYER: 'P',
    EMPTY: ' ',
  },

  colors: {
    background: 0x0a1030,
    ground: 0xf4f8ff,
    groundEdge: 0xcfdcf5,
    wall: 0x8a93a8,
    tree: 0x1f8a5b,
    treeTrunk: 0x6b3f22,
    nest: 0x2b1f3a,
    koliuchka: 0x3fae4a,
    scarfChaser: 0xe8384f,
    rocketBody: 0xf3f1ea,
    rocketAccent: 0xe8384f,
    rocketFlame: 0xffa531,
  },

  round: {
    winPause: 3, // seconds on the "round complete" screen
  },

  // --- Balance (used from later steps) ---
  player: {
    speed: 6, // cells per second while gliding one step
    holdToRepeat: true, // holding a direction key keeps stepping cell by cell
    repeatDelay: 0.3, // seconds a key must be held before steps repeat
    startLives: 3,
    extraLifeEvery: 10000, // points for +1 life
    maxLives: 5,
    invulnerableTime: 2, // seconds of blinking after losing a life
  },
  score: {
    candy: 5,
    bauble: 10,
    comboWindow: 1, // seconds between pickups to keep the combo
    comboMax: 4, // x2, x3, x4
    star: 50, // later: step 11
    boss: 1000, // later: step 10
  },
  enemies: {
    // Cells per second. The player steps one cell per key press (6 cells/s while
    // a key is held), so enemies are clearly slower than a running player but
    // still catch a hesitant one.
    speed: 3.4,
    hitDistance: 0.5, // cells between centres that count as a touch
    firstExitDelay: 2, // seconds in the nest at the start of a round / after a hit
    releaseInterval: 3, // seconds between nest exits (later: step 9)
    scatterTime: 7,
    chaseTime: 20,
  },
  boss: {
    health: 3, // later: step 10
    speedFactor: 0.7,
    spawnRound: 2,
    spawnDelay: 20, // seconds into the round
  },
};
