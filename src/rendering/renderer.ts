import { CANVAS_WIDTH, CANVAS_HEIGHT, RENDER_SCALE } from '../core/constants.js';
import { Vec2, EnemyType } from '../core/types.js';

// ─── Color cycle type ───────────────────────────────────────────────
// Tempest has 6 color cycles (each 16 levels), cycling tube/entity palette.
// Cycle 4 (levels 65-80) is the "invisible" cycle where tube lines are black.
export interface ColorCycle {
  tube: string;
  player: string;
  shot: string;
  flipper: string;
  tanker: string;
  spiker: string;
  fuseball: string;
  pulsar: string;
  text: string;
  invisible: boolean;
}

// ─── Tube interface (matches tube/tube.ts contract) ─────────────────
interface TubeSegmentPoints {
  rimLeft: Vec2;
  rimRight: Vec2;
  pitLeft: Vec2;
  pitRight: Vec2;
}

interface Tube {
  readonly numSegments: number;
  readonly rimPoints: Vec2[];
  readonly pitPoints: Vec2[];
  getSegmentPoints(segment: number): TubeSegmentPoints;
  getPosition(segment: number, depth: number): Vec2;
  getRimCenter(segment: number): Vec2;
}

// ─── Entity interfaces (matches entities/*.ts contracts) ────────────
interface PlayerShot {
  segment: number;
  depth: number;
  active: boolean;
}

interface Blaster {
  segment: number;
  shots: PlayerShot[];
  superZapperUses: number;
  alive: boolean;
}

interface Enemy {
  type: EnemyType;
  segment: number;
  depth: number;
  alive: boolean;
  atRim: boolean;
  flipping?: boolean;
  flipProgress?: number;
  flipTarget?: number;
  pulsing?: boolean;
}

interface Spike {
  segment: number;
  maxDepth: number;
}

interface EnemyProjectile {
  segment: number;
  depth: number;
  active: boolean;
}

// ─── Explosion (exported so the game can manage explosions) ─────────
export interface Explosion {
  x: number;
  y: number;
  particles: { dx: number; dy: number; life: number }[];
  timer: number;
}

// ─── Render state passed each frame ─────────────────────────────────
export interface RenderState {
  tube: Tube;
  blaster: Blaster;
  enemies: Enemy[];
  spikes: Spike[];
  enemyProjectiles: EnemyProjectile[];
  score: number;
  highScore: number;
  lives: number;
  level: number;
  colorCycle: ColorCycle;
  superZapperFlash: number;
  explosions: Explosion[];
}

// ─── Utility helpers ────────────────────────────────────────────────

/** Linearly interpolate between two points */
function lerp2(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** Distance between two points */
function dist2(a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Scale factor for an entity at a given depth (0 = pit, 1 = rim) */
function depthScale(depth: number): number {
  // At rim (1.0) entity is full size; at pit (0.0) it shrinks to ~30%
  return 0.3 + 0.7 * depth;
}

/** Midpoint of two points */
function midpoint(a: Vec2, b: Vec2): Vec2 {
  return { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
}

// ─── Renderer ───────────────────────────────────────────────────────

export class Renderer {
  private ctx: CanvasRenderingContext2D;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
  }

  // ── Main frame render ───────────────────────────────────────────

  render(state: RenderState): void {
    const { ctx } = this;

    // Background
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    this.drawTube(state.tube, state.colorCycle);
    this.drawSpikes(state.tube, state.spikes, state.colorCycle);
    this.drawEnemyProjectiles(state.tube, state.enemyProjectiles, state.colorCycle);
    this.drawEnemies(state.tube, state.enemies, state.colorCycle);
    this.drawPlayerShots(state.tube, state.blaster.shots, state.colorCycle);
    this.drawBlaster(state.tube, state.blaster, state.colorCycle);
    this.drawExplosions(state.explosions);
    this.drawHud(state.score, state.highScore, state.lives, state.level, state.tube, state.colorCycle);

    // SuperZapper white flash overlay
    if (state.superZapperFlash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${state.superZapperFlash})`;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }
  }

  // ── Tube wireframe ──────────────────────────────────────────────

  private drawTube(tube: Tube, colorCycle: ColorCycle): void {
    const { ctx } = this;
    const tubeColor = colorCycle.invisible ? '#000000' : colorCycle.tube;

    ctx.strokeStyle = tubeColor;
    ctx.lineWidth = 2 * RENDER_SCALE;
    ctx.shadowColor = tubeColor;
    ctx.shadowBlur = colorCycle.invisible ? 0 : 6;

    for (let i = 0; i < tube.numSegments; i++) {
      const seg = tube.getSegmentPoints(i);

      ctx.beginPath();
      // Left edge: rim to pit
      ctx.moveTo(seg.rimLeft.x, seg.rimLeft.y);
      ctx.lineTo(seg.pitLeft.x, seg.pitLeft.y);
      ctx.stroke();

      ctx.beginPath();
      // Right edge: rim to pit
      ctx.moveTo(seg.rimRight.x, seg.rimRight.y);
      ctx.lineTo(seg.pitRight.x, seg.pitRight.y);
      ctx.stroke();

      // Rim border (top edge of segment)
      ctx.beginPath();
      ctx.moveTo(seg.rimLeft.x, seg.rimLeft.y);
      ctx.lineTo(seg.rimRight.x, seg.rimRight.y);
      ctx.stroke();

      // Pit border (bottom edge of segment)
      ctx.beginPath();
      ctx.moveTo(seg.pitLeft.x, seg.pitLeft.y);
      ctx.lineTo(seg.pitRight.x, seg.pitRight.y);
      ctx.stroke();
    }

    ctx.shadowBlur = 0;
  }

  // ── Player (Blaster) ───────────────────────────────────────────

  private drawBlaster(tube: Tube, blaster: Blaster, colorCycle: ColorCycle): void {
    if (!blaster.alive) return;

    const { ctx } = this;
    const center = tube.getRimCenter(blaster.segment);
    const seg = tube.getSegmentPoints(blaster.segment);

    // Determine orientation: the "inward" direction is from rim center toward pit center
    const pitCenter = midpoint(seg.pitLeft, seg.pitRight);
    const dx = pitCenter.x - center.x;
    const dy = pitCenter.y - center.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    const nx = len > 0 ? dx / len : 0;
    const ny = len > 0 ? dy / len : -1;

    // Perpendicular direction
    const px = -ny;
    const py = nx;

    const size = 8 * RENDER_SCALE;
    const halfW = size * 0.5;
    const tipLen = size * 0.7;

    // Blaster "claw" shape: two prongs pointing inward with a center stem
    const tipPoint: Vec2 = { x: center.x + nx * tipLen, y: center.y + ny * tipLen };
    const leftProng: Vec2 = { x: center.x + nx * tipLen * 0.6 + px * halfW, y: center.y + ny * tipLen * 0.6 + py * halfW };
    const rightProng: Vec2 = { x: center.x + nx * tipLen * 0.6 - px * halfW, y: center.y + ny * tipLen * 0.6 - py * halfW };
    const leftBase: Vec2 = { x: center.x + px * halfW * 0.7, y: center.y + py * halfW * 0.7 };
    const rightBase: Vec2 = { x: center.x - px * halfW * 0.7, y: center.y - py * halfW * 0.7 };

    ctx.strokeStyle = colorCycle.player;
    ctx.lineWidth = 2 * RENDER_SCALE;
    ctx.shadowColor = colorCycle.player;
    ctx.shadowBlur = 6;

    // Draw the claw: left base -> left prong -> tip -> right prong -> right base
    ctx.beginPath();
    ctx.moveTo(leftBase.x, leftBase.y);
    ctx.lineTo(leftProng.x, leftProng.y);
    ctx.lineTo(tipPoint.x, tipPoint.y);
    ctx.lineTo(rightProng.x, rightProng.y);
    ctx.lineTo(rightBase.x, rightBase.y);
    ctx.stroke();

    // Center stem
    ctx.beginPath();
    ctx.moveTo(center.x, center.y);
    ctx.lineTo(tipPoint.x, tipPoint.y);
    ctx.stroke();

    ctx.shadowBlur = 0;
  }

  // ── Player shots ────────────────────────────────────────────────

  private drawPlayerShots(tube: Tube, shots: PlayerShot[], colorCycle: ColorCycle): void {
    const { ctx } = this;

    ctx.strokeStyle = colorCycle.shot;
    ctx.shadowColor = colorCycle.shot;
    ctx.shadowBlur = 6;
    ctx.lineWidth = 2 * RENDER_SCALE;

    for (const shot of shots) {
      if (!shot.active) continue;

      const pos = tube.getPosition(shot.segment, shot.depth);
      const seg = tube.getSegmentPoints(shot.segment);
      const rimCenter = midpoint(seg.rimLeft, seg.rimRight);
      const pitCenter = midpoint(seg.pitLeft, seg.pitRight);

      // Shot direction along the lane
      const dx = pitCenter.x - rimCenter.x;
      const dy = pitCenter.y - rimCenter.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      const nx = len > 0 ? dx / len : 0;
      const ny = len > 0 ? dy / len : -1;

      const shotLen = 4 * RENDER_SCALE * depthScale(shot.depth);

      // Draw as a short line along the lane direction
      ctx.beginPath();
      ctx.moveTo(pos.x - nx * shotLen, pos.y - ny * shotLen);
      ctx.lineTo(pos.x + nx * shotLen, pos.y + ny * shotLen);
      ctx.stroke();
    }

    ctx.shadowBlur = 0;
  }

  // ── Enemies ─────────────────────────────────────────────────────

  private drawEnemies(tube: Tube, enemies: Enemy[], colorCycle: ColorCycle): void {
    for (const enemy of enemies) {
      if (!enemy.alive) continue;

      const pos = tube.getPosition(enemy.segment, enemy.depth);
      const scale = depthScale(enemy.depth);

      switch (enemy.type) {
        case EnemyType.Flipper:
          this.drawFlipper(pos, scale, enemy, tube, colorCycle);
          break;
        case EnemyType.Tanker:
          this.drawTanker(pos, scale, colorCycle);
          break;
        case EnemyType.Spiker:
          this.drawSpiker(tube, enemy, colorCycle);
          break;
        case EnemyType.Fuseball:
          this.drawFuseball(pos, scale, colorCycle);
          break;
        case EnemyType.Pulsar:
          this.drawPulsar(enemy, tube, colorCycle);
          break;
      }
    }
  }

  /** Flipper: bowtie / hourglass shape (two triangles meeting at center) */
  private drawFlipper(pos: Vec2, scale: number, enemy: Enemy, tube: Tube, colorCycle: ColorCycle): void {
    const { ctx } = this;
    const size = 10 * RENDER_SCALE * scale;

    // If the flipper is flipping between segments, rotate the shape
    let angle = 0;
    if (enemy.flipping) {
      angle = (enemy.flipProgress ?? 0) * Math.PI;
    }

    // Get lane direction for orientation
    const seg = tube.getSegmentPoints(enemy.segment);
    const rimCenter = midpoint(seg.rimLeft, seg.rimRight);
    const pitCenter = midpoint(seg.pitLeft, seg.pitRight);
    const dx = rimCenter.x - pitCenter.x;
    const dy = rimCenter.y - pitCenter.y;
    const baseAngle = Math.atan2(dy, dx);
    const totalAngle = baseAngle + angle;

    const cos = Math.cos(totalAngle);
    const sin = Math.sin(totalAngle);
    const pcos = Math.cos(totalAngle + Math.PI * 0.5);
    const psin = Math.sin(totalAngle + Math.PI * 0.5);

    const halfW = size * 0.5;
    const halfH = size * 0.4;

    // Bowtie: four points forming an hourglass
    const top: Vec2 = { x: pos.x + cos * halfW, y: pos.y + sin * halfW };
    const bottom: Vec2 = { x: pos.x - cos * halfW, y: pos.y - sin * halfW };
    const left: Vec2 = { x: pos.x + pcos * halfH, y: pos.y + psin * halfH };
    const right: Vec2 = { x: pos.x - pcos * halfH, y: pos.y - psin * halfH };

    ctx.strokeStyle = colorCycle.flipper;
    ctx.lineWidth = 2 * RENDER_SCALE;
    ctx.shadowColor = colorCycle.flipper;
    ctx.shadowBlur = 5;

    // Draw hourglass: top -> left -> bottom -> right -> top
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(left.x, left.y);
    ctx.lineTo(bottom.x, bottom.y);
    ctx.lineTo(right.x, right.y);
    ctx.closePath();
    ctx.stroke();

    // Cross lines through center for bowtie effect
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(bottom.x, bottom.y);
    ctx.stroke();

    ctx.shadowBlur = 0;
  }

  /** Tanker: diamond / rhombus shape */
  private drawTanker(pos: Vec2, scale: number, colorCycle: ColorCycle): void {
    const { ctx } = this;
    const size = 10 * RENDER_SCALE * scale;
    const halfW = size * 0.55;
    const halfH = size * 0.4;

    ctx.strokeStyle = colorCycle.tanker;
    ctx.lineWidth = 2 * RENDER_SCALE;
    ctx.shadowColor = colorCycle.tanker;
    ctx.shadowBlur = 5;

    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y - halfH);           // top
    ctx.lineTo(pos.x + halfW, pos.y);            // right
    ctx.lineTo(pos.x, pos.y + halfH);            // bottom
    ctx.lineTo(pos.x - halfW, pos.y);            // left
    ctx.closePath();
    ctx.stroke();

    // Inner diamond for detail
    const innerScale = 0.5;
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y - halfH * innerScale);
    ctx.lineTo(pos.x + halfW * innerScale, pos.y);
    ctx.lineTo(pos.x, pos.y + halfH * innerScale);
    ctx.lineTo(pos.x - halfW * innerScale, pos.y);
    ctx.closePath();
    ctx.stroke();

    ctx.shadowBlur = 0;
  }

  /** Spiker: zigzag line extending from its depth toward the pit */
  private drawSpiker(tube: Tube, enemy: Enemy, colorCycle: ColorCycle): void {
    const { ctx } = this;
    const seg = tube.getSegmentPoints(enemy.segment);
    const rimCenter = midpoint(seg.rimLeft, seg.rimRight);
    const pitCenter = midpoint(seg.pitLeft, seg.pitRight);

    // Perpendicular direction for zigzag amplitude
    const dx = rimCenter.x - pitCenter.x;
    const dy = rimCenter.y - pitCenter.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    const px = len > 0 ? -dy / len : 1;
    const py = len > 0 ? dx / len : 0;

    const steps = 8;
    const startDepth = Math.max(0, enemy.depth - 0.15);
    const endDepth = enemy.depth;

    ctx.strokeStyle = colorCycle.spiker;
    ctx.lineWidth = 2 * RENDER_SCALE;
    ctx.shadowColor = colorCycle.spiker;
    ctx.shadowBlur = 5;

    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const d = startDepth + (endDepth - startDepth) * t;
      const pos = tube.getPosition(enemy.segment, d);
      const amp = 4 * RENDER_SCALE * depthScale(d) * (i % 2 === 0 ? 1 : -1);

      const pt: Vec2 = { x: pos.x + px * amp, y: pos.y + py * amp };

      if (i === 0) {
        ctx.moveTo(pt.x, pt.y);
      } else {
        ctx.lineTo(pt.x, pt.y);
      }
    }
    ctx.stroke();

    // Head of the spiker — small circle at current position
    const headPos = tube.getPosition(enemy.segment, enemy.depth);
    const headR = 3 * RENDER_SCALE * depthScale(enemy.depth);
    ctx.beginPath();
    ctx.arc(headPos.x, headPos.y, headR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.shadowBlur = 0;
  }

  /** Fuseball: circle with radiating lines like a spark/sun */
  private drawFuseball(pos: Vec2, scale: number, colorCycle: ColorCycle): void {
    const { ctx } = this;
    const radius = 6 * RENDER_SCALE * scale;
    const spikeLen = 5 * RENDER_SCALE * scale;
    const numSpikes = 8;

    ctx.strokeStyle = colorCycle.fuseball;
    ctx.lineWidth = 2 * RENDER_SCALE;
    ctx.shadowColor = colorCycle.fuseball;
    ctx.shadowBlur = 8;

    // Circle
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Radiating spikes
    // Use a time-based spin via a pseudo-random offset based on position
    const spinOffset = (pos.x + pos.y) * 0.01;
    for (let i = 0; i < numSpikes; i++) {
      const angle = spinOffset + (i / numSpikes) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      ctx.beginPath();
      ctx.moveTo(pos.x + cos * radius, pos.y + sin * radius);
      ctx.lineTo(pos.x + cos * (radius + spikeLen), pos.y + sin * (radius + spikeLen));
      ctx.stroke();
    }

    ctx.shadowBlur = 0;
  }

  /** Pulsar: zigzag/wavy line spanning the lane width that expands when pulsing */
  private drawPulsar(enemy: Enemy, tube: Tube, colorCycle: ColorCycle): void {
    const { ctx } = this;
    const seg = tube.getSegmentPoints(enemy.segment);

    // Interpolate the lane edges at the enemy's depth for width reference
    const leftEdge = lerp2(seg.pitLeft, seg.rimLeft, enemy.depth);
    const rightEdge = lerp2(seg.pitRight, seg.rimRight, enemy.depth);
    const laneWidth = dist2(leftEdge, rightEdge);

    // When pulsing, expand the zigzag amplitude
    const pulseAmp = enemy.pulsing ? 1.8 : 1.0;
    const amplitude = laneWidth * 0.15 * pulseAmp;
    const steps = 6;

    // Direction along the lane width
    const wdx = rightEdge.x - leftEdge.x;
    const wdy = rightEdge.y - leftEdge.y;
    const wLen = Math.sqrt(wdx * wdx + wdy * wdy);
    const wnx = wLen > 0 ? wdx / wLen : 1;
    const wny = wLen > 0 ? wdy / wLen : 0;

    // Perpendicular (depth direction)
    const px = -wny;
    const py = wnx;

    ctx.strokeStyle = colorCycle.pulsar;
    ctx.lineWidth = (enemy.pulsing ? 3 : 2) * RENDER_SCALE;
    ctx.shadowColor = colorCycle.pulsar;
    ctx.shadowBlur = enemy.pulsing ? 10 : 5;

    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = leftEdge.x + wdx * t;
      const y = leftEdge.y + wdy * t;
      const zigzag = (i % 2 === 0 ? 1 : -1) * amplitude;
      const ptx = x + px * zigzag;
      const pty = y + py * zigzag;

      if (i === 0) {
        ctx.moveTo(ptx, pty);
      } else {
        ctx.lineTo(ptx, pty);
      }
    }
    ctx.stroke();

    ctx.shadowBlur = 0;
  }

  // ── Enemy projectiles ───────────────────────────────────────────

  private drawEnemyProjectiles(tube: Tube, projectiles: EnemyProjectile[], colorCycle: ColorCycle): void {
    const { ctx } = this;

    ctx.fillStyle = colorCycle.shot;
    ctx.shadowColor = colorCycle.shot;
    ctx.shadowBlur = 6;

    for (const proj of projectiles) {
      if (!proj.active) continue;

      const pos = tube.getPosition(proj.segment, proj.depth);
      const r = 2.5 * RENDER_SCALE * depthScale(proj.depth);

      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.shadowBlur = 0;
  }

  // ── Spikes ──────────────────────────────────────────────────────

  private drawSpikes(tube: Tube, spikes: Spike[], colorCycle: ColorCycle): void {
    const { ctx } = this;

    ctx.strokeStyle = colorCycle.spiker;
    ctx.lineWidth = 1.5 * RENDER_SCALE;
    ctx.shadowColor = colorCycle.spiker;
    ctx.shadowBlur = 4;

    for (const spike of spikes) {
      if (spike.maxDepth <= 0) continue;

      const seg = tube.getSegmentPoints(spike.segment);

      // Spike line runs along the center of the lane from pit toward maxDepth
      const pitCenter = midpoint(seg.pitLeft, seg.pitRight);
      const spikeEnd = tube.getPosition(spike.segment, spike.maxDepth);

      ctx.beginPath();
      ctx.moveTo(pitCenter.x, pitCenter.y);
      ctx.lineTo(spikeEnd.x, spikeEnd.y);
      ctx.stroke();
    }

    ctx.shadowBlur = 0;
  }

  // ── Explosions ──────────────────────────────────────────────────

  private drawExplosions(explosions: Explosion[]): void {
    const { ctx } = this;

    for (const exp of explosions) {
      for (const p of exp.particles) {
        if (p.life <= 0) continue;

        const alpha = Math.max(0, p.life);
        const px = exp.x + p.dx * (1 - p.life) * 40 * RENDER_SCALE;
        const py = exp.y + p.dy * (1 - p.life) * 40 * RENDER_SCALE;
        const len = 4 * RENDER_SCALE * alpha;

        ctx.strokeStyle = `rgba(255, 255, 100, ${alpha})`;
        ctx.lineWidth = 1.5 * RENDER_SCALE;
        ctx.shadowColor = `rgba(255, 200, 50, ${alpha})`;
        ctx.shadowBlur = 6;

        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + p.dx * len, py + p.dy * len);
        ctx.stroke();
      }
    }

    ctx.shadowBlur = 0;
  }

  // ── HUD ─────────────────────────────────────────────────────────

  private drawHud(score: number, highScore: number, lives: number, level: number, _tube: Tube, colorCycle: ColorCycle): void {
    const { ctx } = this;
    const fontSize = 14 * RENDER_SCALE;
    const smallFontSize = 10 * RENDER_SCALE;
    const pad = 8 * RENDER_SCALE;

    ctx.font = `bold ${fontSize}px "Courier New", monospace`;
    ctx.textBaseline = 'top';
    ctx.shadowBlur = 0;

    // Score — top-left
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.fillText(score.toString().padStart(8, '0'), pad, pad);

    // High score — top-center
    ctx.fillStyle = '#00FFFF';
    ctx.textAlign = 'center';
    ctx.fillText(highScore.toString().padStart(8, '0'), CANVAS_WIDTH * 0.5, pad);

    // Level number — top-right area
    ctx.fillStyle = colorCycle.text;
    ctx.textAlign = 'right';
    ctx.font = `bold ${smallFontSize}px "Courier New", monospace`;
    ctx.fillText(`LEVEL ${level}`, CANVAS_WIDTH - pad, pad + fontSize + pad * 0.5);

    // Lives — top-right as small blaster icons
    ctx.font = `bold ${fontSize}px "Courier New", monospace`;
    this.drawLivesIcons(lives, colorCycle);
  }

  /** Draw small blaster-claw icons for remaining lives */
  private drawLivesIcons(lives: number, colorCycle: ColorCycle): void {
    const { ctx } = this;
    const iconSize = 6 * RENDER_SCALE;
    const spacing = 14 * RENDER_SCALE;
    const baseX = CANVAS_WIDTH - 8 * RENDER_SCALE;
    const baseY = 8 * RENDER_SCALE;

    ctx.strokeStyle = colorCycle.player;
    ctx.lineWidth = 1.5 * RENDER_SCALE;
    ctx.shadowColor = colorCycle.player;
    ctx.shadowBlur = 3;

    // Show up to 5 icons, display count if more
    const showCount = Math.min(lives, 5);
    for (let i = 0; i < showCount; i++) {
      const cx = baseX - i * spacing;
      const cy = baseY;

      // Mini claw pointing down
      ctx.beginPath();
      ctx.moveTo(cx - iconSize * 0.4, cy);
      ctx.lineTo(cx - iconSize * 0.25, cy + iconSize * 0.6);
      ctx.lineTo(cx, cy + iconSize);
      ctx.lineTo(cx + iconSize * 0.25, cy + iconSize * 0.6);
      ctx.lineTo(cx + iconSize * 0.4, cy);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy + iconSize);
      ctx.stroke();
    }

    ctx.shadowBlur = 0;
  }

  // ── Attract mode ────────────────────────────────────────────────

  renderAttract(highScore: number, time: number): void {
    const { ctx } = this;

    // Background
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // "TEMPEST" title — large vector-style text with color cycling
    const titleY = CANVAS_HEIGHT * 0.30;
    const titleFontSize = 48 * RENDER_SCALE;
    ctx.font = `bold ${titleFontSize}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Cycle through colors based on time
    const hue = (time * 60) % 360;
    const titleColor = `hsl(${hue}, 100%, 60%)`;

    ctx.shadowColor = titleColor;
    ctx.shadowBlur = 12;
    ctx.fillStyle = titleColor;
    ctx.fillText('TEMPEST', CANVAS_WIDTH * 0.5, titleY);

    // Draw the title again offset for vector glow doubling
    ctx.shadowBlur = 20;
    ctx.globalAlpha = 0.3;
    ctx.fillText('TEMPEST', CANVAS_WIDTH * 0.5, titleY);
    ctx.globalAlpha = 1.0;
    ctx.shadowBlur = 0;

    // High score
    const scoreFontSize = 14 * RENDER_SCALE;
    ctx.font = `bold ${scoreFontSize}px "Courier New", monospace`;
    ctx.fillStyle = '#00FFFF';
    ctx.shadowColor = '#00FFFF';
    ctx.shadowBlur = 4;
    ctx.fillText(`HIGH SCORE  ${highScore.toString().padStart(8, '0')}`, CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.45);
    ctx.shadowBlur = 0;

    // "PRESS ANY KEY TO START" — blink at ~2Hz
    const blinkOn = Math.sin(time * 4) > 0;
    if (blinkOn) {
      ctx.font = `bold ${scoreFontSize}px "Courier New", monospace`;
      ctx.fillStyle = '#FFFF00';
      ctx.shadowColor = '#FFFF00';
      ctx.shadowBlur = 6;
      ctx.fillText('PRESS ANY KEY TO START', CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.60);
      ctx.shadowBlur = 0;
    }

    // Credits / copyright
    const smallFontSize = 10 * RENDER_SCALE;
    ctx.font = `${smallFontSize}px "Courier New", monospace`;
    ctx.fillStyle = '#0088FF';
    ctx.fillText('\u00A9 1981 ATARI', CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.88);

    // Decorative spinning lines around title
    this.drawAttractDecoration(time);
  }

  /** Decorative animated vector lines around the attract screen title */
  private drawAttractDecoration(time: number): void {
    const { ctx } = this;
    const centerX = CANVAS_WIDTH * 0.5;
    const centerY = CANVAS_HEIGHT * 0.30;
    const radius = 80 * RENDER_SCALE;
    const numLines = 12;

    ctx.lineWidth = 1.5 * RENDER_SCALE;

    for (let i = 0; i < numLines; i++) {
      const angle = (i / numLines) * Math.PI * 2 + time * 0.5;
      const innerR = radius * 0.85;
      const outerR = radius * 1.1;
      const hue = ((i / numLines) * 360 + time * 80) % 360;

      ctx.strokeStyle = `hsl(${hue}, 100%, 50%)`;
      ctx.shadowColor = `hsl(${hue}, 100%, 50%)`;
      ctx.shadowBlur = 4;

      ctx.beginPath();
      ctx.moveTo(
        centerX + Math.cos(angle) * innerR,
        centerY + Math.sin(angle) * innerR
      );
      ctx.lineTo(
        centerX + Math.cos(angle) * outerR,
        centerY + Math.sin(angle) * outerR
      );
      ctx.stroke();
    }

    ctx.shadowBlur = 0;
  }

  // ── Level select screen ─────────────────────────────────────────

  renderLevelSelect(tube: Tube, level: number, colorCycle: ColorCycle): void {
    const { ctx } = this;

    // Background
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Draw the tube shape
    this.drawTube(tube, colorCycle);

    // Level number in center of tube
    const titleFontSize = 24 * RENDER_SCALE;
    ctx.font = `bold ${titleFontSize}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colorCycle.text;
    ctx.shadowColor = colorCycle.text;
    ctx.shadowBlur = 8;
    ctx.fillText(level.toString(), CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.5);
    ctx.shadowBlur = 0;

    // "SELECT LEVEL" text above tube
    const labelFontSize = 14 * RENDER_SCALE;
    ctx.font = `bold ${labelFontSize}px "Courier New", monospace`;
    ctx.fillStyle = '#FFFF00';
    ctx.shadowColor = '#FFFF00';
    ctx.shadowBlur = 4;
    ctx.fillText('SELECT LEVEL', CANVAS_WIDTH * 0.5, 30 * RENDER_SCALE);
    ctx.shadowBlur = 0;

    // Instructions
    const smallFontSize = 10 * RENDER_SCALE;
    ctx.font = `${smallFontSize}px "Courier New", monospace`;
    ctx.fillStyle = '#00FFFF';
    ctx.fillText('\u2190 \u2192  CHOOSE    FIRE TO START', CANVAS_WIDTH * 0.5, CANVAS_HEIGHT - 30 * RENDER_SCALE);
  }

  // ── Game over screen ────────────────────────────────────────────

  renderGameOver(score: number, highScore: number): void {
    const { ctx } = this;

    // Background
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // "GAME OVER" text
    const titleFontSize = 32 * RENDER_SCALE;
    ctx.font = `bold ${titleFontSize}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FF0000';
    ctx.shadowColor = '#FF0000';
    ctx.shadowBlur = 10;
    ctx.fillText('GAME OVER', CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.35);

    // Second pass for stronger glow
    ctx.globalAlpha = 0.4;
    ctx.shadowBlur = 20;
    ctx.fillText('GAME OVER', CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.35);
    ctx.globalAlpha = 1.0;
    ctx.shadowBlur = 0;

    // Final score
    const scoreFontSize = 16 * RENDER_SCALE;
    ctx.font = `bold ${scoreFontSize}px "Courier New", monospace`;
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = '#FFFFFF';
    ctx.shadowBlur = 4;
    ctx.fillText(`SCORE  ${score.toString().padStart(8, '0')}`, CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.50);
    ctx.shadowBlur = 0;

    // High score
    const isNewHigh = score >= highScore && score > 0;
    ctx.fillStyle = isNewHigh ? '#FFFF00' : '#00FFFF';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 4;

    if (isNewHigh) {
      ctx.fillText('NEW HIGH SCORE!', CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.58);
    } else {
      ctx.fillText(`HIGH   ${highScore.toString().padStart(8, '0')}`, CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.58);
    }
    ctx.shadowBlur = 0;

    // Prompt
    const smallFontSize = 12 * RENDER_SCALE;
    ctx.font = `bold ${smallFontSize}px "Courier New", monospace`;
    ctx.fillStyle = '#00FF00';
    ctx.fillText('PRESS ANY KEY', CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.72);
  }

  // ── Warp transition ─────────────────────────────────────────────

  renderWarp(tube: Tube, blaster: Blaster, spikes: Spike[], warpProgress: number, colorCycle: ColorCycle): void {
    const { ctx } = this;

    // Background
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Draw the tube (it stays visible during warp)
    this.drawTube(tube, colorCycle);

    // Draw spikes so they're visible during the warp
    this.drawSpikes(tube, spikes, colorCycle);

    // The player travels down into the tube
    // warpProgress: 0 = at rim, 1 = at pit (gone)
    const playerDepth = 1.0 - warpProgress;

    if (playerDepth > 0) {
      const pos = tube.getPosition(blaster.segment, playerDepth);
      const scale = depthScale(playerDepth);
      const size = 8 * RENDER_SCALE * scale;

      // Draw a simplified blaster shape at the warp depth
      const seg = tube.getSegmentPoints(blaster.segment);
      const pitCenter = midpoint(seg.pitLeft, seg.pitRight);
      const rimCenter = midpoint(seg.rimLeft, seg.rimRight);

      const dx = pitCenter.x - rimCenter.x;
      const dy = pitCenter.y - rimCenter.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      const nx = len > 0 ? dx / len : 0;
      const ny = len > 0 ? dy / len : -1;
      const px = -ny;
      const py = nx;

      const halfW = size * 0.5;
      const tipLen = size * 0.7;

      const tipPoint: Vec2 = { x: pos.x + nx * tipLen, y: pos.y + ny * tipLen };
      const leftProng: Vec2 = { x: pos.x + nx * tipLen * 0.6 + px * halfW, y: pos.y + ny * tipLen * 0.6 + py * halfW };
      const rightProng: Vec2 = { x: pos.x + nx * tipLen * 0.6 - px * halfW, y: pos.y + ny * tipLen * 0.6 - py * halfW };
      const leftBase: Vec2 = { x: pos.x + px * halfW * 0.7, y: pos.y + py * halfW * 0.7 };
      const rightBase: Vec2 = { x: pos.x - px * halfW * 0.7, y: pos.y - py * halfW * 0.7 };

      ctx.strokeStyle = colorCycle.player;
      ctx.lineWidth = 2 * RENDER_SCALE * scale;
      ctx.shadowColor = colorCycle.player;
      ctx.shadowBlur = 6 * scale;

      ctx.beginPath();
      ctx.moveTo(leftBase.x, leftBase.y);
      ctx.lineTo(leftProng.x, leftProng.y);
      ctx.lineTo(tipPoint.x, tipPoint.y);
      ctx.lineTo(rightProng.x, rightProng.y);
      ctx.lineTo(rightBase.x, rightBase.y);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(tipPoint.x, tipPoint.y);
      ctx.stroke();

      ctx.shadowBlur = 0;
    }

    // Warp speed lines — streaks converging on the vanishing point
    this.drawWarpSpeedLines(tube, warpProgress, colorCycle);
  }

  /** Animated speed lines converging toward the tube center during warp */
  private drawWarpSpeedLines(tube: Tube, progress: number, colorCycle: ColorCycle): void {
    const { ctx } = this;

    // The vanishing point is approximately the center of all pit points
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < tube.numSegments; i++) {
      const seg = tube.getSegmentPoints(i);
      const pc = midpoint(seg.pitLeft, seg.pitRight);
      cx += pc.x;
      cy += pc.y;
    }
    cx /= tube.numSegments;
    cy /= tube.numSegments;

    const numStreaks = 20;
    const intensity = Math.min(1.0, progress * 2);

    ctx.lineWidth = 1.5 * RENDER_SCALE;

    for (let i = 0; i < numStreaks; i++) {
      const angle = (i / numStreaks) * Math.PI * 2;
      const baseR = 60 * RENDER_SCALE;
      const r1 = baseR * (0.3 + progress * 0.7);
      const r2 = baseR * (0.6 + progress * 0.4);

      const alpha = intensity * (0.3 + 0.7 * Math.random());
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.shadowColor = colorCycle.tube;
      ctx.shadowBlur = 4;

      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
      ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
      ctx.stroke();
    }

    ctx.shadowBlur = 0;
  }
}
