/**
 * Tube — the playfield geometry for a single level.
 * Provides perspective-projected coordinates for all tube segments.
 * The renderer and game logic query this for positions and collision regions.
 */

import { Vec2 } from '../core/types.js';
import { CANVAS_WIDTH, CANVAS_HEIGHT, RENDER_SCALE } from '../core/constants.js';
import { TubeShapeDef } from './tube-data.js';

export interface TubeSegmentPoints {
  rimLeft: Vec2;
  rimRight: Vec2;
  pitLeft: Vec2;
  pitRight: Vec2;
}

export class Tube {
  readonly numSegments: number;
  readonly rimPoints: Vec2[];
  readonly pitPoints: Vec2[];
  readonly closed: boolean;

  private readonly vanishX: number;
  private readonly vanishY: number;

  constructor(shapeDef: TubeShapeDef) {
    this.closed = shapeDef.closed;

    // For closed shapes: numSegments === number of rim points
    // For open shapes: numSegments === number of rim points - 1
    const rawRim = shapeDef.rimPoints;
    this.numSegments = this.closed ? rawRim.length : rawRim.length - 1;

    // Compute centroid of rim points to use as vanishing point
    let cx = 0;
    let cy = 0;
    for (const p of rawRim) {
      cx += p.x;
      cy += p.y;
    }
    cx /= rawRim.length;
    cy /= rawRim.length;

    // Place the vanishing point higher/centered (slightly above center for "looking into" effect)
    this.vanishX = cx;
    this.vanishY = cy - 0.05;

    // Convert normalized coords to canvas coords
    this.rimPoints = rawRim.map(p => this.toCanvas(p));

    // Pit points: collapse rim toward vanishing point with a pit scale factor
    const pitScale = 0.22; // how much the pit shrinks relative to rim
    const vanish = { x: this.vanishX, y: this.vanishY };
    this.pitPoints = rawRim.map(p => {
      const pit = {
        x: vanish.x + (p.x - vanish.x) * pitScale,
        y: vanish.y + (p.y - vanish.y) * pitScale,
      };
      return this.toCanvas(pit);
    });
  }

  /** Convert normalized 0-1 coords to canvas pixel coords */
  private toCanvas(p: Vec2): Vec2 {
    // Use a centered region of the canvas with margins for the HUD
    const marginTop = 50 * RENDER_SCALE;
    const marginBottom = 20 * RENDER_SCALE;
    const marginSide = 20 * RENDER_SCALE;
    const playW = CANVAS_WIDTH - marginSide * 2;
    const playH = CANVAS_HEIGHT - marginTop - marginBottom;

    return {
      x: marginSide + p.x * playW,
      y: marginTop + p.y * playH,
    };
  }

  /** Get the 4 corner points of a segment (lane) */
  getSegmentPoints(segment: number): TubeSegmentPoints {
    const i = segment;
    const j = this.closed
      ? (segment + 1) % this.rimPoints.length
      : segment + 1;

    return {
      rimLeft: this.rimPoints[i],
      rimRight: this.rimPoints[j],
      pitLeft: this.pitPoints[i],
      pitRight: this.pitPoints[j],
    };
  }

  /** Get the canvas position at a given segment and depth (0=pit, 1=rim) */
  getPosition(segment: number, depth: number): Vec2 {
    const seg = this.getSegmentPoints(segment);
    const rimCenter: Vec2 = {
      x: (seg.rimLeft.x + seg.rimRight.x) * 0.5,
      y: (seg.rimLeft.y + seg.rimRight.y) * 0.5,
    };
    const pitCenter: Vec2 = {
      x: (seg.pitLeft.x + seg.pitRight.x) * 0.5,
      y: (seg.pitLeft.y + seg.pitRight.y) * 0.5,
    };
    return {
      x: pitCenter.x + (rimCenter.x - pitCenter.x) * depth,
      y: pitCenter.y + (rimCenter.y - pitCenter.y) * depth,
    };
  }

  /** Get the center point of the rim edge of a segment */
  getRimCenter(segment: number): Vec2 {
    const seg = this.getSegmentPoints(segment);
    return {
      x: (seg.rimLeft.x + seg.rimRight.x) * 0.5,
      y: (seg.rimLeft.y + seg.rimRight.y) * 0.5,
    };
  }
}
