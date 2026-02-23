import { EnemyType, TankerCargo } from '../core/types.js';
import {
  FLIPPER_SPEED, TANKER_SPEED, SPIKER_SPEED, FUSEBALL_SPEED, PULSAR_SPEED,
  PULSAR_CYCLE_TIME, PULSAR_PULSE_DURATION, FLIPPER_FLIP_SPEED,
} from '../core/constants.js';

/**
 * Unified enemy data structure. Optional fields are only present
 * for the enemy type that uses them (see per-type comments).
 */
export interface Enemy {
  type: EnemyType;
  segment: number;
  depth: number;        // 0.0 = pit, 1.0 = rim
  alive: boolean;
  atRim: boolean;       // true when reached the player's edge
  speed: number;        // depth/sec, scaled by level

  // Flipper-specific: flipping between adjacent segments at the rim
  flipping?: boolean;
  flipProgress?: number;
  flipTarget?: number;   // target segment when flipping

  // Tanker-specific: what it releases when destroyed
  cargo?: TankerCargo;

  // Spiker-specific: heading back to pit after laying spike
  returning?: boolean;

  // Fuseball-specific: bouncing along segment edges
  edgeSide?: number;    // -1 left edge, 1 right edge of segment
  bounceDir?: number;   // +1 toward rim, -1 toward pit

  // Pulsar-specific: periodic electric pulse
  pulsing?: boolean;
  pulseTimer?: number;
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

/** Create a new enemy at the pit end of a segment */
export function createEnemy(type: EnemyType, segment: number, level: number, cargo?: TankerCargo): Enemy {
  const speedMultiplier = 1 + level * 0.03; // 3% faster per level

  const baseProps: Enemy = {
    type,
    segment,
    depth: 0.0,
    alive: true,
    atRim: false,
    speed: 0,
  };

  switch (type) {
    case EnemyType.Flipper:
      return {
        ...baseProps,
        speed: FLIPPER_SPEED * speedMultiplier,
        flipping: false,
        flipProgress: 0,
        flipTarget: segment,
      };
    case EnemyType.Tanker:
      return {
        ...baseProps,
        speed: TANKER_SPEED * speedMultiplier,
        cargo: cargo ?? TankerCargo.Flippers,
      };
    case EnemyType.Spiker:
      return {
        ...baseProps,
        speed: SPIKER_SPEED * speedMultiplier,
        returning: false,
      };
    case EnemyType.Fuseball:
      return {
        ...baseProps,
        speed: FUSEBALL_SPEED * speedMultiplier,
        edgeSide: Math.random() < 0.5 ? -1 : 1,
        bounceDir: 1, // start heading toward rim
      };
    case EnemyType.Pulsar:
      return {
        ...baseProps,
        speed: PULSAR_SPEED * speedMultiplier,
        pulsing: false,
        pulseTimer: PULSAR_CYCLE_TIME,
      };
  }
}

// ---------------------------------------------------------------------------
// Top-level update dispatcher
// ---------------------------------------------------------------------------

/** Update enemy movement for one frame */
export function updateEnemy(
  enemy: Enemy,
  dt: number,
  numSegments: number,
  closed: boolean,
  playerSegment: number,
): void {
  if (!enemy.alive) return;
  const dtSec = dt / 1000;

  switch (enemy.type) {
    case EnemyType.Flipper:
      updateFlipper(enemy, dtSec, numSegments, closed, playerSegment);
      break;
    case EnemyType.Tanker:
      updateTanker(enemy, dtSec);
      break;
    case EnemyType.Spiker:
      updateSpiker(enemy, dtSec);
      break;
    case EnemyType.Fuseball:
      updateFuseball(enemy, dtSec, numSegments, closed);
      break;
    case EnemyType.Pulsar:
      updatePulsar(enemy, dtSec, numSegments, closed, playerSegment);
      break;
  }
}

// ---------------------------------------------------------------------------
// Per-type update logic
// ---------------------------------------------------------------------------

/**
 * Flippers crawl up the tube, then flip segment-to-segment along the rim
 * chasing the player.
 */
function updateFlipper(
  enemy: Enemy,
  dtSec: number,
  numSegments: number,
  closed: boolean,
  playerSegment: number,
): void {
  if (enemy.atRim) {
    // At rim: flip toward player's segment
    if (!enemy.flipping) {
      // Decide which adjacent segment is closer to the player
      const diff = playerSegment - enemy.segment;
      let target: number;
      if (closed) {
        // Take shortest path around the closed loop
        const half = numSegments / 2;
        if (Math.abs(diff) <= half) {
          target = enemy.segment + Math.sign(diff);
        } else {
          target = enemy.segment - Math.sign(diff);
        }
        target = ((target % numSegments) + numSegments) % numSegments;
      } else {
        target = enemy.segment + Math.sign(diff);
        target = Math.max(0, Math.min(numSegments - 1, target));
      }

      if (target !== enemy.segment) {
        enemy.flipping = true;
        enemy.flipTarget = target;
        enemy.flipProgress = 0;
      }
    } else {
      // Animate the flip
      enemy.flipProgress! += dtSec / FLIPPER_FLIP_SPEED;
      if (enemy.flipProgress! >= 1.0) {
        enemy.segment = enemy.flipTarget!;
        enemy.flipping = false;
        enemy.flipProgress = 0;
      }
    }
  } else {
    // Crawling toward the rim
    enemy.depth += enemy.speed * dtSec;
    if (enemy.depth >= 1.0) {
      enemy.depth = 1.0;
      enemy.atRim = true;
    }
  }
}

/**
 * Tankers move straight up the tube. When destroyed (handled externally),
 * they split into two enemies determined by `cargo`.
 */
function updateTanker(enemy: Enemy, dtSec: number): void {
  if (!enemy.atRim) {
    enemy.depth += enemy.speed * dtSec;
    if (enemy.depth >= 1.0) {
      enemy.depth = 1.0;
      enemy.atRim = true;
    }
  }
}

/**
 * Spikers advance partway up the tube laying a spike, then retreat to the pit
 * and despawn.
 */
function updateSpiker(enemy: Enemy, dtSec: number): void {
  if (!enemy.returning) {
    // Moving toward rim, laying spike behind
    enemy.depth += enemy.speed * dtSec;
    if (enemy.depth >= 0.7) {
      // Turn around at 70% depth
      enemy.returning = true;
    }
  } else {
    // Returning to pit (slightly faster than approach)
    enemy.depth -= enemy.speed * dtSec * 1.2;
    if (enemy.depth <= 0) {
      enemy.alive = false; // despawns at pit
    }
  }
}

/**
 * Fuseballs bounce erratically along segment edges — they move between
 * pit and rim while randomly jumping to adjacent segments at each bounce.
 */
function updateFuseball(enemy: Enemy, dtSec: number, numSegments: number, closed: boolean): void {
  enemy.depth += enemy.bounceDir! * enemy.speed * dtSec;

  // Bounce off rim
  if (enemy.depth >= 1.0) {
    enemy.depth = 1.0;
    enemy.bounceDir = -1;
    enemy.atRim = true;
    shiftSegmentRandomly(enemy, numSegments, closed);
  }
  // Bounce off pit
  else if (enemy.depth <= 0.1) {
    enemy.depth = 0.1;
    enemy.bounceDir = 1;
    enemy.atRim = false;
    shiftSegmentRandomly(enemy, numSegments, closed);
  }
}

/**
 * Pulsars crawl up the tube and periodically emit an electric pulse
 * that fills the entire lane. They stop moving while pulsing.
 * Once at the rim they chase the player like a flipper.
 */
function updatePulsar(
  enemy: Enemy,
  dtSec: number,
  numSegments: number,
  closed: boolean,
  playerSegment: number,
): void {
  // Advance pulse timer
  enemy.pulseTimer! -= dtSec;
  if (enemy.pulseTimer! <= 0) {
    enemy.pulsing = !enemy.pulsing;
    enemy.pulseTimer = enemy.pulsing ? PULSAR_PULSE_DURATION : PULSAR_CYCLE_TIME;
  }

  if (enemy.atRim) {
    // At rim: chase the player (only when not pulsing)
    if (!enemy.pulsing) {
      const diff = playerSegment - enemy.segment;
      let dir = Math.sign(diff);
      if (closed && Math.abs(diff) > numSegments / 2) dir = -dir;

      if (dir !== 0) {
        const target = closed
          ? ((enemy.segment + dir) % numSegments + numSegments) % numSegments
          : Math.max(0, Math.min(numSegments - 1, enemy.segment + dir));
        // Random delay so movement looks deliberate, not frame-locked
        if (Math.random() < dtSec * 2) {
          enemy.segment = target;
        }
      }
    }
  } else {
    // Moving toward rim — pauses during pulse
    if (!enemy.pulsing) {
      enemy.depth += enemy.speed * dtSec;
      if (enemy.depth >= 1.0) {
        enemy.depth = 1.0;
        enemy.atRim = true;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Randomly shift an enemy to an adjacent segment (used by Fuseball bounces) */
function shiftSegmentRandomly(enemy: Enemy, numSegments: number, closed: boolean): void {
  const adj = Math.random() < 0.5 ? -1 : 1;
  if (closed) {
    enemy.segment = ((enemy.segment + adj) % numSegments + numSegments) % numSegments;
  } else {
    enemy.segment = Math.max(0, Math.min(numSegments - 1, enemy.segment + adj));
  }
}
