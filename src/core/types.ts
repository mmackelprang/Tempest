/** 2D point or vector */
export interface Vec2 {
  x: number;
  y: number;
}

/** Position within the tube: which segment and how deep */
export interface TubePosition {
  segment: number;
  depth: number;  // 0.0 = pit (far end), 1.0 = rim (player end)
}

/** All enemy types in Tempest */
export const enum EnemyType {
  Flipper,
  Tanker,
  Spiker,
  Fuseball,
  Pulsar,
}

/** What a Tanker releases when destroyed */
export const enum TankerCargo {
  Flippers,
  Pulsars,
  Fuseballs,
}
