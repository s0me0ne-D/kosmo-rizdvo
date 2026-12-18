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
    GIFT: 'o',
    TREE: 'T',
    NEST: 'N',
    PLAYER: 'P',
    EMPTY: ' ',
  },

  colors: {
    background: 0x0a1030,
    snow: 0xf4f8ff, // snow walls, drifts, the edge of the square
    snowShade: 0xcfdcf5,
    cobble: 0x8d8f9c, // old-town paving stones under a dusting of snow
    lantern: 0xffd28a,
    tree: 0x1f8a5b,
    treeTrunk: 0x6b3f22,
    nest: 0x2b1f3a,
    koliuchka: 0x3fae4a,
    scarfChaser: 0xe8384f,
    scarfAmbusher: 0x3b82f6,
    scarfWanderer: 0xffc94a,
    rocketBody: 0xf3f1ea,
    rocketAccent: 0xe8384f,
    rocketFlame: 0xffa531,
  },

  round: {
    winPause: 3, // seconds on the "round complete" screen
  },

  // The square grows every few rounds (11×11 → 13×13 → 15×15 → 17×17, then
  // stays). The view keeps the 11×11 scale and follows the rocket.
  growth: {
    everyRounds: 3,
  },

  // --- Balance (used from later steps) ---
  player: {
    // Cells per second while gliding one step. Like classic maze-chase games,
    // both the rocket and the enemies start slow and speed up a little every
    // round, with a cap, and the rocket always stays clearly faster.
    speed: 4.8,
    speedPerRound: 0.1,
    maxSpeed: 5.6,
    repeatDelay: 0.3, // seconds a key counts as "held" (Input.held; not used for movement)
    startLives: 3,
    extraLifeEvery: 10000, // points for +1 life
    maxLives: 5,
    invulnerableTime: 2, // seconds of blinking after losing a life
  },
  score: {
    candy: 5,
    gift: 10,
    comboWindow: 1, // seconds between pickups to keep the combo
    comboMax: 4, // x2, x3, x4
    star: 50, // picking up a star
    boss: 1000, // for defeating Svarliuk
    secretGift: 10000, // easter egg: the gift under the info page's snow, once per game
  },
  enemies: {
    // Cells per second. Round 1 is gentle (about half the rocket's speed); every
    // round adds speedPerRound up to maxSpeed (about 2/3 of the rocket's top
    // speed), so the game gets harder gradually without becoming unfair.
    speed: 2.3,
    speedPerRound: 0.15,
    maxSpeed: 3.6,
    hitDistance: 0.45, // cells between centres that count as a touch (models are smaller now)
    firstExitDelay: 3, // seconds in the nest at the start of a round / after a hit
    releaseInterval: 5, // seconds between nest exits…
    releaseWindow: 18, // …but with many Koliuchky they all leave within this many seconds of the first
    scatterTime: 7, // seconds each enemy heads to its own corner
    chaseTime: 20, // seconds of chasing between scatters
    ambushAhead: 4, // the ambusher aims this many cells ahead of the player
    wandererChaseRange: 5, // the wanderer only chases when this close (maze steps)
    // Enemies per round: index = round - 1. After the list ends one more
    // Koliuchka joins every extraEveryRounds rounds, up to maxCount.
    // Round 1: 2, 2-3: 3, 4-6: 4, 7-9: 5, 10-12: 6, 13-15: 7, 16-18: 8…
    countByRound: [2, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7, 7],
    extraEveryRounds: 3,
    maxCount: 10,
  },
  powerUps: {
    starEveryMin: 20, // seconds between stars (random in min..max)
    starEveryMax: 25,
    starLifetime: 10, // a star disappears after this many seconds…
    starBlinkTime: 3, // …blinking during the last ones
    starMinDistance: 3, // maze steps from the player
    turbo: { time: 6, speedFactor: 1.6 },
    spirit: {
      time: 7,
      enemySpeedFactor: 0.6, // frightened enemies are slower
      knockPoints: 200, // first knock; doubles for each next one (200, 400, 800…)
      knockPointsMax: 1600,
      respawnDelay: 4, // seconds a knocked Koliuchka stays in the nest
      blinkTime: 2, // frightened enemies blink during the last seconds
    },
    magnet: { time: 8, radius: 2, pullTime: 0.25 }, // radius in cells; pullTime = seconds to fly to the rocket
    launcher: {
      time: 10, // the launcher lasts 10 s or 3 shots, whichever ends first
      shots: 3,
      speedFactor: 3, // projectile speed = player speed × 3
      hitDistance: 0.5, // cells between projectile and enemy centres
      stunTime: 3, // a hit Koliuchka is stunned, then vanishes…
      returnAfter: 8, // …and is back out of the nest this many seconds after the hit
      hitPoints: 100, // points for hitting a Koliuchka (the boss gives 1000 when defeated)
    },
  },
  boss: {
    health: 3, // hits to defeat Svarliuk in cycle 1
    healthPerCycle: 1, // +1 health every later cycle (cycles: step 21)
    maxHealth: 6,
    speedFactor: 0.7, // × the round's Koliuchka speed
    hitDistance: 0.65, // he is bigger than a Koliuchka
    spawnRound: 2, // first round with the boss
    spawnDelay: 20, // seconds into the round before he jumps out of the nest
    dashEvery: 15, // seconds between dashes
    dashTime: 2,
    dashFactor: 1.5, // speed multiplier while dashing
    stealCooldown: 8, // seconds chasing the player between two thefts
    stunTime: 1.5, // seconds he stands still after a hit (harmless meanwhile)
    returnDelay: 3, // seconds in the nest after he catches the player
  },

  // Player names for the world leaderboard (step 17).
  names: {
    // Rude word stems, checked as parts of the name after lower-casing and
    // dropping everything but letters (so "Х у й" or "x_u_y" spellings of the
    // same stem still match; Latin look-alikes are mapped to Cyrillic first).
    // Keep stems specific enough not to hit ordinary words.
    banned: [
      'хуй', 'хуя', 'хує', 'хуе', 'хуї', 'пизд', 'ебат', 'ебан', 'єбан', 'їбан', 'йоба', 'заеб', 'заїб',
      'бляд', 'блят', 'сука', 'суки', 'сучк', 'мудак', 'мудил', 'підар', 'підор', 'пидор', 'пидар', 'гандон',
      'дроч', 'шлюх', 'курва', 'залуп',
      'fuck', 'shit', 'bitch', 'cunt', 'dick', 'cock', 'pussy', 'whore', 'nigg', 'fag', 'porn',
      'hitler', 'nazi', 'xyй', 'xyu',
    ],
  },
};
