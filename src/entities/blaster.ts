import { MAX_PLAYER_SHOTS, PLAYER_SHOT_SPEED, SUPERZAPPER_USES } from '../core/constants.js';

/** A single shot fired by the player down the tube */
export interface PlayerShot {
  segment: number;
  depth: number;  // starts at 1.0 (rim), moves toward 0.0 (pit)
  active: boolean;
}

/**
 * The Blaster — the player-controlled ship that rides the rim of the tube.
 * Fires shots down lanes and has a limited-use SuperZapper screen-clear.
 */
export class Blaster {
  segment = 0;
  shots: PlayerShot[] = [];
  superZapperUses = SUPERZAPPER_USES;
  alive = true;
  deathTimer = 0;

  /** Full reset (new game / respawn) */
  reset(startSegment: number): void {
    this.segment = startSegment;
    this.shots = [];
    this.superZapperUses = SUPERZAPPER_USES;
    this.alive = true;
    this.deathTimer = 0;
  }

  /** Partial reset between levels — keep alive state, refresh zapper */
  resetForLevel(startSegment: number): void {
    this.segment = startSegment;
    this.shots = [];
    this.superZapperUses = SUPERZAPPER_USES;
  }

  /** Move one segment counter-clockwise (left) */
  moveLeft(numSegments: number, closed: boolean): void {
    if (!this.alive) return;
    if (closed) {
      this.segment = ((this.segment - 1) % numSegments + numSegments) % numSegments;
    } else {
      this.segment = Math.max(0, this.segment - 1);
    }
  }

  /** Move one segment clockwise (right) */
  moveRight(numSegments: number, closed: boolean): void {
    if (!this.alive) return;
    if (closed) {
      this.segment = (this.segment + 1) % numSegments;
    } else {
      this.segment = Math.min(numSegments - 1, this.segment + 1);
    }
  }

  /** Fire a shot down the current segment. Returns true if shot was created. */
  fire(): boolean {
    if (!this.alive) return false;
    const activeShots = this.shots.filter(s => s.active).length;
    if (activeShots >= MAX_PLAYER_SHOTS) return false;

    this.shots.push({
      segment: this.segment,
      depth: 1.0,
      active: true,
    });
    return true;
  }

  /** Activate SuperZapper. Returns true if a use was available. */
  useSuperZapper(): boolean {
    if (this.superZapperUses <= 0) return false;
    this.superZapperUses--;
    return true;
  }

  /** Advance all active shots toward the pit. Removes shots that reach depth 0. */
  updateShots(dt: number): void {
    const speed = PLAYER_SHOT_SPEED * (dt / 1000);
    for (const shot of this.shots) {
      if (!shot.active) continue;
      shot.depth -= speed;
      if (shot.depth <= 0) {
        shot.active = false;
      }
    }
    // Remove inactive shots
    this.shots = this.shots.filter(s => s.active);
  }
}
