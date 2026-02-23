import { ENEMY_SHOT_SPEED } from '../core/constants.js';

/** A projectile fired by an enemy up the tube toward the player */
export interface EnemyProjectile {
  segment: number;
  depth: number;  // moves from pit (0.0) toward rim (1.0)
  active: boolean;
}

/** Create a new enemy projectile at the given position */
export function createEnemyProjectile(segment: number, depth: number): EnemyProjectile {
  return { segment, depth, active: true };
}

/** Advance a projectile toward the rim. Deactivates when it passes the rim. */
export function updateEnemyProjectile(proj: EnemyProjectile, dt: number): void {
  if (!proj.active) return;
  proj.depth += ENEMY_SHOT_SPEED * (dt / 1000);
  if (proj.depth >= 1.05) { // slightly past rim before removal
    proj.active = false;
  }
}
