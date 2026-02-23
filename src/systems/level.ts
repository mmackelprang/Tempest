/**
 * Level configuration — enemy schedules, difficulty scaling, and color cycle selection.
 * Follows the original Tempest arcade's enemy introduction schedule.
 */

import { EnemyType, TankerCargo } from '../core/types.js';
import { COLOR_CYCLES, ColorCycleDef, TUBE_SHAPES } from '../tube/tube-data.js';

export interface LevelConfig {
  /** 1-based level number */
  level: number;
  /** Index into TUBE_SHAPES (0-15) */
  shapeIndex: number;
  /** Color cycle for this level */
  colorCycle: ColorCycleDef;
  /** Which enemy types can spawn */
  enemyTypes: EnemyType[];
  /** What cargo Tankers carry */
  tankerCargo: TankerCargo;
  /** Whether flippers actually flip at the rim (false for level 1) */
  flippersFlip: boolean;
  /** Total enemies to spawn this level */
  totalEnemies: number;
  /** Seconds between spawns (decreases with level) */
  spawnInterval: number;
  /** Speed multiplier (compounds with per-enemy base speed) */
  speedMultiplier: number;
  /** Enemy firing rate (probability per second per enemy) */
  enemyFireRate: number;
}

/** SkillStep preset starting levels */
export const SKILL_STEP_LEVELS = [1, 3, 5, 7, 9, 11, 13, 15, 17, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 81];

/** Get the configuration for a given level (1-based) */
export function getLevelConfig(level: number): LevelConfig {
  const clampedLevel = Math.min(level, 99);
  const shapeIndex = (clampedLevel - 1) % 16;
  const cycleIndex = Math.min(Math.floor((clampedLevel - 1) / 16), COLOR_CYCLES.length - 1);
  const colorCycle = COLOR_CYCLES[cycleIndex];

  // Enemy types available at this level
  const enemyTypes: EnemyType[] = [EnemyType.Flipper]; // Always present
  if (clampedLevel >= 3) enemyTypes.push(EnemyType.Tanker);
  if (clampedLevel >= 4) enemyTypes.push(EnemyType.Spiker);
  if (clampedLevel >= 11) enemyTypes.push(EnemyType.Fuseball);
  if (clampedLevel >= 17) enemyTypes.push(EnemyType.Pulsar);

  // Tanker cargo evolves with level
  let tankerCargo = TankerCargo.Flippers;
  if (clampedLevel >= 41) tankerCargo = TankerCargo.Pulsars;
  else if (clampedLevel >= 33) tankerCargo = TankerCargo.Fuseballs;

  // Difficulty scaling
  const totalEnemies = Math.min(8 + Math.floor(clampedLevel * 1.2), 30);
  const spawnInterval = Math.max(0.6, 2.5 - clampedLevel * 0.025);
  const speedMultiplier = 1 + clampedLevel * 0.03;
  const enemyFireRate = Math.min(0.08 + clampedLevel * 0.008, 0.5);

  return {
    level: clampedLevel,
    shapeIndex,
    colorCycle,
    enemyTypes,
    tankerCargo,
    flippersFlip: clampedLevel >= 2,
    totalEnemies,
    spawnInterval,
    speedMultiplier,
    enemyFireRate,
  };
}

/** Get the tube shape definition for a level */
export function getShapeForLevel(level: number): typeof TUBE_SHAPES[0] {
  const index = (Math.min(level, 99) - 1) % 16;
  return TUBE_SHAPES[index];
}

/** Calculate bonus points for starting at a higher SkillStep level */
export function getSkillStepBonus(startLevel: number): number {
  if (startLevel <= 1) return 0;
  // Roughly: sum of average points per level for skipped levels
  let bonus = 0;
  for (let l = 1; l < startLevel; l++) {
    bonus += 1000 + l * 200;
  }
  return bonus;
}
