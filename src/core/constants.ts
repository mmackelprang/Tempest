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

/** Scoring */
export const SCORE_FLIPPER = 150;
export const SCORE_TANKER = 250;
export const SCORE_SPIKER = 50;
export const SCORE_FUSEBALL = 750;
export const SCORE_PULSAR = 200;
export const SCORE_EXTRA_LIFE = 20000;
