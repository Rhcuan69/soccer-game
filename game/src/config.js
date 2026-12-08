// Every tuning number and colour for Street Kings: Rooftop Cup, in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match lasts three minutes of game clock. */
export const MATCH_SECONDS = 180;

/** The pitch rectangle and the two goal mouths. Blue attacks the right goal. */
export const PITCH = { x: 96, y: 96, width: 1088, height: 528 };
export const GOAL = { depth: 26, halfHeight: 62 };

export const BALL = {
  radius: 9,
  friction: 0.55, // velocity lost per second while rolling
  maxSpeed: 980,
  kickSpeed: 620,
  shootSpeed: 880,
  passSpeed: 560,
  dribblePush: 340,
  controlRadius: 26,
};

export const PLAYER = {
  radius: 15,
  walkSpeed: 250,
  sprintSpeed: 335,
  accel: 2400,
  staminaMax: 100,
  sprintDrain: 32,
  staminaRegen: 16,
  tackleCooldown: 0.7,
  shotChargeTime: 0.9,
  passCooldown: 0.45,
};

export const TEAMS = {
  blue: { name: 'Rooftop Kings', short: 'KIN', colour: '#3fa7ff', dark: '#1d6fd1', kit: '#eaf4ff' },
  red: { name: 'Alley Cats', short: 'CAT', colour: '#ff5d47', dark: '#c22e1d', kit: '#fff0ec' },
};

/** Starting spots (x, y) for each side's four players: goalkeeper first. */
export const FORMATION = {
  blue: [
    { x: 150, y: 360 },
    { x: 380, y: 220 },
    { x: 380, y: 500 },
    { x: 520, y: 360 },
  ],
  red: [
    { x: 1130, y: 360 },
    { x: 900, y: 220 },
    { x: 900, y: 500 },
    { x: 760, y: 360 },
  ],
};

export const PALETTE = {
  backdrop: '#0d1526',
  standTop: '#1a2438',
  standBottom: '#141d2e',
  pitch: '#2f9e4f',
  pitchDark: '#2a8f47',
  pitchLine: 'rgba(255,255,255,0.85)',
  net: 'rgba(255,255,255,0.55)',
  post: '#f4f6f8',
  text: '#f2f5f8',
  muted: '#9aa7b8',
  panel: 'rgba(10, 18, 32, 0.82)',
  banner: '#ffd23e',
  confetti: ['#ffd23e', '#3fa7ff', '#ff5d47', '#7dff8a', '#ff9de2'],
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'street-kings-rooftop-cup.best';
