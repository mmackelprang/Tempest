/** Tempest native resolution (vector display, approximated) */
export const NATIVE_WIDTH = 256;
export const NATIVE_HEIGHT = 342;

/** Render at 3x native for crisp display */
export const RENDER_SCALE = 3;
export const CANVAS_WIDTH = NATIVE_WIDTH * RENDER_SCALE;   // 768
export const CANVAS_HEIGHT = NATIVE_HEIGHT * RENDER_SCALE;  // 1026

/** Target frame rate */
export const TARGET_FPS = 60;
export const FRAME_TIME = 1000 / TARGET_FPS;

/** Tube geometry */
export const NUM_TUBE_SHAPES = 16;
export const MAX_SEGMENTS = 16;

/** Colors — Tempest blue level 1 palette */
export const COLORS = {
  background: '#000000',
  tubeBlue: '#0000FF',
  tubeYellow: '#FFFF00',
  tubeRed: '#FF0000',
  tubeCyan: '#00FFFF',
  player: '#FFFF00',
  bullet: '#FFFFFF',
  flipper: '#FF0000',
  tanker: '#00FF00',
  spiker: '#00FFFF',
  fuseball: '#FF00FF',
  pulsar: '#FFFF00',
  text: '#00FF00',
  scoreText: '#FFFFFF',
  hud: '#00FFFF',
};

/** Player */
export const MAX_PLAYER_SHOTS = 8;
export const PLAYER_SHOT_SPEED = 2.0;    // depth units per second (rim→pit in 0.5s)
export const SUPERZAPPER_USES = 2;        // uses per level

/** Enemy speeds (depth units per second) */
export const FLIPPER_SPEED = 0.25;
export const TANKER_SPEED = 0.20;
export const SPIKER_SPEED = 0.35;
export const FUSEBALL_SPEED = 0.40;
export const PULSAR_SPEED = 0.15;

/** Enemy behavior timing */
export const FLIPPER_FLIP_SPEED = 0.3;    // seconds to complete one flip
export const PULSAR_CYCLE_TIME = 2.0;     // seconds between pulses
export const PULSAR_PULSE_DURATION = 0.5; // seconds a pulse lasts

/** Enemy projectiles */
export const ENEMY_SHOT_SPEED = 1.2;      // depth units per second (pit→rim)

/** Scoring */
export const SCORE_FLIPPER = 150;
export const SCORE_TANKER = 250;
export const SCORE_SPIKER = 50;
export const SCORE_FUSEBALL = 750;
export const SCORE_PULSAR = 200;
export const SCORE_EXTRA_LIFE = 20000;
