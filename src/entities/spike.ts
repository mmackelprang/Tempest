/**
 * Spike left behind by Spikers in a tube segment.
 * Extends upward from the pit and is hazardous during the end-of-level warp.
 * The player must shoot spikes down before warping through.
 */
export interface Spike {
  segment: number;
  maxDepth: number;  // how far the spike extends from pit (0.0) toward rim
  health: number;    // shots needed to destroy (based on length)
}

/** Create a new spike at the pit of a segment */
export function createSpike(segment: number): Spike {
  return {
    segment,
    maxDepth: 0,
    health: 1,
  };
}

/** Grow a spike as a Spiker moves through the segment */
export function growSpike(spike: Spike, depth: number): void {
  if (depth > spike.maxDepth) {
    spike.maxDepth = depth;
    // Longer spikes require more shots to destroy
    spike.health = Math.ceil(spike.maxDepth * 5);
  }
}

/**
 * Apply one shot of damage to a spike.
 * Returns true if the spike is fully destroyed.
 */
export function damageSpike(spike: Spike): boolean {
  spike.health--;
  if (spike.health <= 0) {
    spike.maxDepth = 0;
    return true; // destroyed
  }
  // Shrink the spike proportionally
  spike.maxDepth *= 0.8;
  return false;
}
