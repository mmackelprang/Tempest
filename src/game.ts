import { StateMachine } from './states/state-machine.js';
import { InputManager } from './core/input.js';
import { SoundManager } from './systems/sound.js';
import { Renderer, Explosion, RenderState, ColorCycle } from './rendering/renderer.js';
import { Tube } from './tube/tube.js';
import { Blaster } from './entities/blaster.js';
import { Enemy, createEnemy, updateEnemy } from './entities/enemies.js';
import { EnemyProjectile, createEnemyProjectile, updateEnemyProjectile } from './entities/projectile.js';
import { Spike, createSpike, growSpike, damageSpike } from './entities/spike.js';
import { EnemyType, TankerCargo } from './core/types.js';
import { getLevelConfig, getShapeForLevel, getSkillStepBonus, SKILL_STEP_LEVELS, LevelConfig } from './systems/level.js';
import {
  CANVAS_WIDTH, CANVAS_HEIGHT, FRAME_TIME,
  SCORE_FLIPPER, SCORE_TANKER, SCORE_SPIKER, SCORE_FUSEBALL, SCORE_PULSAR,
  SCORE_EXTRA_LIFE,
} from './core/constants.js';

const STORAGE_KEY = 'tempest_high_score';

type GameStateKey = 'attract' | 'levelSelect' | 'ready' | 'playing' | 'warp' | 'death' | 'gameOver';

export class Game {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly input: InputManager;
  readonly sound: SoundManager;
  readonly renderer: Renderer;
  readonly fsm: StateMachine<GameStateKey, Game>;

  // Game state
  tube!: Tube;
  levelConfig!: LevelConfig;
  blaster = new Blaster();
  enemies: Enemy[] = [];
  enemyProjectiles: EnemyProjectile[] = [];
  spikes: Spike[] = [];
  explosions: Explosion[] = [];

  score = 0;
  highScore = 0;
  lives = 3;
  level = 1;
  superZapperFlash = 0;

  // Spawning
  spawnTimer = 0;
  spawnedCount = 0;

  // State timers
  stateTimer = 0;
  attractTime = 0;
  warpProgress = 0;
  levelSelectIndex = 0;

  // Input timing for movement
  private moveTimer = 0;
  private readonly MOVE_REPEAT_INITIAL = 180; // ms before repeat starts
  private readonly MOVE_REPEAT_RATE = 60;     // ms between repeats
  private moveHeld = 0;                       // ms held in current direction
  private lastMoveDir = 0;                    // -1 left, 1 right, 0 none

  // Fire rate limiting
  private fireTimer = 0;
  private readonly FIRE_RATE = 50; // ms between shots (rapid fire)

  // Fixed timestep
  private lastTime = 0;
  private accumulator = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = CANVAS_WIDTH;
    this.canvas.height = CANVAS_HEIGHT;
    document.body.appendChild(this.canvas);

    this.ctx = this.canvas.getContext('2d')!;
    this.input = new InputManager();
    this.sound = new SoundManager();
    this.renderer = new Renderer(this.ctx);
    this.fsm = new StateMachine<GameStateKey, Game>(this);

    this.highScore = this.loadHighScore();

    this.registerStates();
    this.scaleCanvas();
    window.addEventListener('resize', () => this.scaleCanvas());

    // Start in attract mode
    this.fsm.transition('attract');
    requestAnimationFrame((t) => this.loop(t));
  }

  // ── High score persistence ──────────────────────────────────────

  private loadHighScore(): number {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      return v ? parseInt(v, 10) || 0 : 0;
    } catch {
      return 0;
    }
  }

  private saveHighScore(): void {
    try {
      localStorage.setItem(STORAGE_KEY, this.highScore.toString());
    } catch { /* ignore */ }
  }

  // ── Scoring ─────────────────────────────────────────────────────

  addScore(points: number): void {
    const oldScore = this.score;
    this.score += points;
    if (this.score > 999999) this.score = 999999;

    // Check for extra life
    const oldThreshold = Math.floor(oldScore / SCORE_EXTRA_LIFE);
    const newThreshold = Math.floor(this.score / SCORE_EXTRA_LIFE);
    if (newThreshold > oldThreshold && this.lives < 5) {
      this.lives++;
      this.sound.playExtraLife();
    }

    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.saveHighScore();
    }
  }

  // ── Level setup ─────────────────────────────────────────────────

  setupLevel(): void {
    this.levelConfig = getLevelConfig(this.level);
    const shapeDef = getShapeForLevel(this.level);
    this.tube = new Tube(shapeDef);
    this.enemies = [];
    this.enemyProjectiles = [];
    this.spikes = [];
    this.explosions = [];
    this.spawnTimer = 1.0; // small delay before first spawn
    this.spawnedCount = 0;
    this.superZapperFlash = 0;
    this.blaster.resetForLevel(Math.floor(this.tube.numSegments / 2));
  }

  // ── Spawning ────────────────────────────────────────────────────

  private spawnEnemy(): void {
    const config = this.levelConfig;
    if (this.spawnedCount >= config.totalEnemies) return;

    // Pick a random enemy type from those available
    const typeIdx = Math.floor(Math.random() * config.enemyTypes.length);
    const type = config.enemyTypes[typeIdx];

    // Pick a random segment, avoiding the player's segment if possible
    let segment = Math.floor(Math.random() * this.tube.numSegments);
    if (segment === this.blaster.segment && this.tube.numSegments > 2) {
      segment = (segment + Math.floor(Math.random() * (this.tube.numSegments - 1)) + 1) % this.tube.numSegments;
    }

    const cargo = type === EnemyType.Tanker ? config.tankerCargo : undefined;
    const enemy = createEnemy(type, segment, config.level, cargo);
    this.enemies.push(enemy);
    this.spawnedCount++;
    this.sound.playEnemySpawn();
  }

  // ── Collision detection ─────────────────────────────────────────

  private checkCollisions(): void {
    // Player shots vs enemies
    for (const shot of this.blaster.shots) {
      if (!shot.active) continue;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const enemy = this.enemies[i];
        if (!enemy.alive) continue;
        if (enemy.segment !== shot.segment) continue;
        // Check depth proximity
        if (Math.abs(enemy.depth - shot.depth) < 0.08) {
          shot.active = false;
          this.killEnemy(i);
          break;
        }
      }
    }

    // Player shots vs enemy projectiles
    for (const shot of this.blaster.shots) {
      if (!shot.active) continue;
      for (const proj of this.enemyProjectiles) {
        if (!proj.active) continue;
        if (proj.segment !== shot.segment) continue;
        if (Math.abs(proj.depth - shot.depth) < 0.08) {
          shot.active = false;
          proj.active = false;
          break;
        }
      }
    }

    // Player shots vs spikes
    for (const shot of this.blaster.shots) {
      if (!shot.active) continue;
      for (const spike of this.spikes) {
        if (spike.maxDepth <= 0) continue;
        if (spike.segment !== shot.segment) continue;
        if (shot.depth <= spike.maxDepth) {
          shot.active = false;
          damageSpike(spike);
          this.addScore(1); // 1-3 points per spike segment
          break;
        }
      }
    }

    // Enemies vs player
    if (this.blaster.alive) {
      for (const enemy of this.enemies) {
        if (!enemy.alive) continue;

        // Flipper capture at rim
        if (enemy.type === EnemyType.Flipper && enemy.atRim && enemy.segment === this.blaster.segment) {
          this.playerDeath();
          return;
        }

        // Tanker at rim
        if (enemy.type === EnemyType.Tanker && enemy.atRim && enemy.segment === this.blaster.segment) {
          this.playerDeath();
          return;
        }

        // Fuseball contact at rim
        if (enemy.type === EnemyType.Fuseball && enemy.depth >= 0.95 && enemy.segment === this.blaster.segment) {
          this.playerDeath();
          return;
        }

        // Pulsar pulse kills player in same lane regardless of depth
        if (enemy.type === EnemyType.Pulsar && enemy.pulsing && enemy.segment === this.blaster.segment) {
          this.playerDeath();
          return;
        }

        // Pulsar at rim chasing
        if (enemy.type === EnemyType.Pulsar && enemy.atRim && !enemy.pulsing && enemy.segment === this.blaster.segment) {
          this.playerDeath();
          return;
        }
      }

      // Enemy projectiles vs player
      for (const proj of this.enemyProjectiles) {
        if (!proj.active) continue;
        if (proj.segment === this.blaster.segment && proj.depth >= 0.95) {
          proj.active = false;
          this.playerDeath();
          return;
        }
      }
    }
  }

  private killEnemy(index: number): void {
    const enemy = this.enemies[index];
    enemy.alive = false;

    // Scoring
    switch (enemy.type) {
      case EnemyType.Flipper: this.addScore(SCORE_FLIPPER); break;
      case EnemyType.Tanker:  this.addScore(SCORE_TANKER); break;
      case EnemyType.Spiker:  this.addScore(SCORE_SPIKER); break;
      case EnemyType.Fuseball: this.addScore(SCORE_FUSEBALL); break;
      case EnemyType.Pulsar:  this.addScore(SCORE_PULSAR); break;
    }

    // Explosion
    const pos = this.tube.getPosition(enemy.segment, enemy.depth);
    this.spawnExplosion(pos.x, pos.y);
    this.sound.playEnemyDestroyed();

    // Tanker split
    if (enemy.type === EnemyType.Tanker && enemy.cargo !== undefined) {
      const leftSeg = this.tube.closed
        ? ((enemy.segment - 1) % this.tube.numSegments + this.tube.numSegments) % this.tube.numSegments
        : Math.max(0, enemy.segment - 1);
      const rightSeg = this.tube.closed
        ? (enemy.segment + 1) % this.tube.numSegments
        : Math.min(this.tube.numSegments - 1, enemy.segment + 1);

      let childType: EnemyType;
      switch (enemy.cargo) {
        case TankerCargo.Flippers: childType = EnemyType.Flipper; break;
        case TankerCargo.Fuseballs: childType = EnemyType.Fuseball; break;
        case TankerCargo.Pulsars: childType = EnemyType.Pulsar; break;
      }

      const child1 = createEnemy(childType, leftSeg, this.levelConfig.level);
      child1.depth = enemy.depth;
      const child2 = createEnemy(childType, rightSeg, this.levelConfig.level);
      child2.depth = enemy.depth;
      this.enemies.push(child1, child2);
    }
  }

  private playerDeath(): void {
    if (!this.blaster.alive) return;
    this.blaster.alive = false;
    this.blaster.deathTimer = 0;
    const pos = this.tube.getRimCenter(this.blaster.segment);
    this.spawnExplosion(pos.x, pos.y);
    this.sound.playDeath();
    this.sound.stopDrone();
    this.fsm.transition('death');
  }

  // ── SuperZapper ─────────────────────────────────────────────────

  private activateSuperZapper(): void {
    const isFirst = this.blaster.superZapperUses === 2;
    if (!this.blaster.useSuperZapper()) return;

    this.sound.playSuperZapper();
    this.superZapperFlash = 1.0;

    if (isFirst) {
      // First use: destroy all enemies (no points)
      for (const enemy of this.enemies) {
        if (enemy.alive) {
          enemy.alive = false;
          const pos = this.tube.getPosition(enemy.segment, enemy.depth);
          this.spawnExplosion(pos.x, pos.y);
        }
      }
    } else {
      // Second use: destroy one random enemy
      const alive = this.enemies.filter(e => e.alive);
      if (alive.length > 0) {
        const target = alive[Math.floor(Math.random() * alive.length)];
        target.alive = false;
        const pos = this.tube.getPosition(target.segment, target.depth);
        this.spawnExplosion(pos.x, pos.y);
      }
    }
  }

  // ── Effects ─────────────────────────────────────────────────────

  spawnExplosion(x: number, y: number): void {
    const numParticles = 12;
    const particles: { dx: number; dy: number; life: number }[] = [];
    for (let i = 0; i < numParticles; i++) {
      const angle = (i / numParticles) * Math.PI * 2 + Math.random() * 0.5;
      const speed = 0.5 + Math.random() * 1.5;
      particles.push({
        dx: Math.cos(angle) * speed,
        dy: Math.sin(angle) * speed,
        life: 1.0,
      });
    }
    this.explosions.push({ x, y, particles, timer: 1.0 });
  }

  private updateExplosions(dt: number): void {
    const dtSec = dt / 1000;
    for (const exp of this.explosions) {
      exp.timer -= dtSec;
      for (const p of exp.particles) {
        p.life -= dtSec * 2;
      }
    }
    this.explosions = this.explosions.filter(e => e.timer > 0);
  }

  // ── Enemy firing ────────────────────────────────────────────────

  private updateEnemyFiring(dt: number): void {
    const dtSec = dt / 1000;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      if (enemy.type === EnemyType.Fuseball) continue; // Fuseballs don't shoot
      if (enemy.type === EnemyType.Spiker) continue;   // Spikers don't shoot

      if (Math.random() < this.levelConfig.enemyFireRate * dtSec) {
        this.enemyProjectiles.push(createEnemyProjectile(enemy.segment, enemy.depth));
      }
    }
  }

  // ── Spiker spike tracking ──────────────────────────────────────

  private updateSpikerSpikes(): void {
    for (const enemy of this.enemies) {
      if (!enemy.alive || enemy.type !== EnemyType.Spiker) continue;
      if (enemy.returning) continue;

      // Find or create spike for this segment
      let spike = this.spikes.find(s => s.segment === enemy.segment);
      if (!spike) {
        spike = createSpike(enemy.segment);
        this.spikes.push(spike);
      }
      growSpike(spike, enemy.depth);
    }
  }

  // ── Render state builder ────────────────────────────────────────

  private buildRenderState(): RenderState {
    const cc = this.levelConfig.colorCycle;
    const colorCycle: ColorCycle = {
      tube: cc.tube,
      player: cc.player,
      shot: cc.shot,
      flipper: cc.flipper,
      tanker: cc.tanker,
      spiker: cc.spiker,
      fuseball: cc.fuseball,
      pulsar: cc.pulsar,
      text: cc.text,
      invisible: cc.invisible,
    };
    return {
      tube: this.tube,
      blaster: this.blaster,
      enemies: this.enemies,
      spikes: this.spikes,
      enemyProjectiles: this.enemyProjectiles,
      score: this.score,
      highScore: this.highScore,
      lives: this.lives,
      level: this.level,
      colorCycle,
      superZapperFlash: this.superZapperFlash,
      explosions: this.explosions,
    };
  }

  // ── Handle player input during gameplay ─────────────────────────

  private handlePlayingInput(dt: number): void {
    // Movement with auto-repeat
    const leftDown = this.input.isKeyDown('ArrowLeft') || this.input.isKeyDown('KeyA');
    const rightDown = this.input.isKeyDown('ArrowRight') || this.input.isKeyDown('KeyD');
    const moveDir = leftDown ? -1 : rightDown ? 1 : 0;

    if (moveDir !== 0) {
      if (moveDir !== this.lastMoveDir) {
        // Direction just changed — move immediately
        if (moveDir === -1) this.blaster.moveLeft(this.tube.numSegments, this.tube.closed);
        else this.blaster.moveRight(this.tube.numSegments, this.tube.closed);
        this.moveHeld = 0;
        this.moveTimer = 0;
      } else {
        this.moveHeld += dt;
        this.moveTimer += dt;
        const threshold = this.moveHeld < this.MOVE_REPEAT_INITIAL
          ? this.MOVE_REPEAT_INITIAL
          : this.MOVE_REPEAT_RATE;
        if (this.moveTimer >= threshold) {
          if (moveDir === -1) this.blaster.moveLeft(this.tube.numSegments, this.tube.closed);
          else this.blaster.moveRight(this.tube.numSegments, this.tube.closed);
          this.moveTimer = 0;
        }
      }
    } else {
      this.moveHeld = 0;
      this.moveTimer = 0;
    }
    this.lastMoveDir = moveDir;

    // Firing (hold for rapid fire)
    const fireDown = this.input.isKeyDown('Space') || this.input.isKeyDown('KeyZ');
    this.fireTimer -= dt;
    if (fireDown && this.fireTimer <= 0) {
      if (this.blaster.fire()) {
        this.sound.playShot();
      }
      this.fireTimer = this.FIRE_RATE;
    }

    // SuperZapper
    if (this.input.isKeyDown('KeyX') || this.input.isKeyDown('ShiftLeft') || this.input.isKeyDown('ShiftRight')) {
      this.activateSuperZapper();
    }

    // Mute toggle
    if (this.input.isAnyKeyPressed('KeyM')) {
      this.sound.toggleMute();
    }

    // Pause
    if (this.input.isAnyKeyPressed('KeyP') || this.input.isAnyKeyPressed('Escape')) {
      // Simple pause: stop updating (render continues showing current frame)
      // For now, just toggle mute as a simple approach
    }
  }

  // ── Check level completion ──────────────────────────────────────

  private isLevelComplete(): boolean {
    // All enemies spawned and none alive
    return this.spawnedCount >= this.levelConfig.totalEnemies
      && this.enemies.every(e => !e.alive);
  }

  // ── State registration ──────────────────────────────────────────

  private registerStates(): void {
    // ── Attract ─────────────────────
    this.fsm.register('attract', {
      enter: (g) => {
        g.attractTime = 0;
      },
      update: (g, dt) => {
        g.attractTime += dt / 1000;
        if (g.input.isAnyKeyPressed()) {
          g.sound.ensureContext();
          g.startNewGame();
        }
      },
      render: (g) => {
        g.renderer.renderAttract(g.highScore, g.attractTime);
      },
    });

    // ── Level Select ────────────────
    this.fsm.register('levelSelect', {
      enter: (g) => {
        g.levelSelectIndex = 0;
        g.stateTimer = 0;
      },
      update: (g, dt) => {
        g.stateTimer += dt;

        if (g.input.isAnyKeyPressed('ArrowLeft') || g.input.isAnyKeyPressed('KeyA')) {
          g.levelSelectIndex = Math.max(0, g.levelSelectIndex - 1);
        }
        if (g.input.isAnyKeyPressed('ArrowRight') || g.input.isAnyKeyPressed('KeyD')) {
          g.levelSelectIndex = Math.min(SKILL_STEP_LEVELS.length - 1, g.levelSelectIndex + 1);
        }
        // Confirm selection with fire
        if (g.input.isAnyKeyPressed('Space') || g.input.isAnyKeyPressed('KeyZ') || g.input.isAnyKeyPressed('Enter')) {
          g.level = SKILL_STEP_LEVELS[g.levelSelectIndex];
          if (g.level > 1) {
            g.addScore(getSkillStepBonus(g.level));
          }
          g.setupLevel();
          g.fsm.transition('ready');
        }
      },
      render: (g) => {
        const selectedLevel = SKILL_STEP_LEVELS[g.levelSelectIndex];
        const config = getLevelConfig(selectedLevel);
        const shapeDef = getShapeForLevel(selectedLevel);
        const previewTube = new Tube(shapeDef);
        const cc = config.colorCycle;
        g.renderer.renderLevelSelect(previewTube, selectedLevel, {
          tube: cc.tube, player: cc.player, shot: cc.shot,
          flipper: cc.flipper, tanker: cc.tanker, spiker: cc.spiker,
          fuseball: cc.fuseball, pulsar: cc.pulsar, text: cc.text,
          invisible: cc.invisible,
        });
      },
    });

    // ── Ready (brief countdown before play) ──
    this.fsm.register('ready', {
      enter: (g) => {
        g.stateTimer = 0;
      },
      update: (g, dt) => {
        g.stateTimer += dt;
        if (g.stateTimer >= 1500) { // 1.5 second ready pause
          g.sound.startDrone();
          g.fsm.transition('playing');
        }
      },
      render: (g) => {
        g.renderer.render(g.buildRenderState());
        // Draw "READY" overlay
        const { ctx } = g;
        const fontSize = 24 * 3;
        ctx.font = `bold ${fontSize}px "Courier New", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FFFF00';
        ctx.shadowColor = '#FFFF00';
        ctx.shadowBlur = 10;
        ctx.fillText('READY', CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.5);
        ctx.shadowBlur = 0;
      },
    });

    // ── Playing ─────────────────────
    this.fsm.register('playing', {
      update: (g, dt) => {
        const dtSec = dt / 1000;

        g.handlePlayingInput(dt);

        // Update player shots
        g.blaster.updateShots(dt);

        // Spawn enemies
        g.spawnTimer -= dtSec;
        if (g.spawnTimer <= 0 && g.spawnedCount < g.levelConfig.totalEnemies) {
          g.spawnEnemy();
          g.spawnTimer = g.levelConfig.spawnInterval;
        }

        // Update enemies
        for (const enemy of g.enemies) {
          if (enemy.alive) {
            updateEnemy(enemy, dt, g.tube.numSegments, g.tube.closed, g.blaster.segment);
          }
        }

        // Spiker spike tracking
        g.updateSpikerSpikes();

        // Enemy firing
        g.updateEnemyFiring(dt);

        // Update enemy projectiles
        for (const proj of g.enemyProjectiles) {
          updateEnemyProjectile(proj, dt);
        }
        g.enemyProjectiles = g.enemyProjectiles.filter(p => p.active);

        // Collision detection
        g.checkCollisions();

        // Update effects
        g.updateExplosions(dt);
        if (g.superZapperFlash > 0) {
          g.superZapperFlash = Math.max(0, g.superZapperFlash - dtSec * 4);
        }

        // Remove dead enemies
        g.enemies = g.enemies.filter(e => e.alive);

        // Check level completion
        if (g.isLevelComplete()) {
          g.sound.stopDrone();
          g.sound.playWarp();
          g.fsm.transition('warp');
        }
      },
      render: (g) => {
        g.renderer.render(g.buildRenderState());
      },
    });

    // ── Warp (level transition) ─────
    this.fsm.register('warp', {
      enter: (g) => {
        g.warpProgress = 0;
      },
      update: (g, dt) => {
        const dtSec = dt / 1000;
        g.warpProgress += dtSec * 0.5; // 2 second warp

        // Player can steer during warp
        if (g.input.isAnyKeyPressed('ArrowLeft') || g.input.isAnyKeyPressed('KeyA')) {
          g.blaster.moveLeft(g.tube.numSegments, g.tube.closed);
        }
        if (g.input.isAnyKeyPressed('ArrowRight') || g.input.isAnyKeyPressed('KeyD')) {
          g.blaster.moveRight(g.tube.numSegments, g.tube.closed);
        }

        // Check spike collision during warp
        const playerDepth = 1.0 - g.warpProgress;
        if (playerDepth > 0) {
          for (const spike of g.spikes) {
            if (spike.segment === g.blaster.segment && spike.maxDepth > 0 && playerDepth <= spike.maxDepth) {
              // Hit a spike during warp!
              g.playerDeath();
              return;
            }
          }
        }

        g.updateExplosions(dt);

        if (g.warpProgress >= 1.0) {
          // Advance to next level
          g.level++;
          g.setupLevel();
          g.fsm.transition('ready');
        }
      },
      render: (g) => {
        const cc = g.levelConfig.colorCycle;
        g.renderer.renderWarp(g.tube, g.blaster, g.spikes, g.warpProgress, {
          tube: cc.tube, player: cc.player, shot: cc.shot,
          flipper: cc.flipper, tanker: cc.tanker, spiker: cc.spiker,
          fuseball: cc.fuseball, pulsar: cc.pulsar, text: cc.text,
          invisible: cc.invisible,
        });
      },
    });

    // ── Death ───────────────────────
    this.fsm.register('death', {
      enter: (g) => {
        g.stateTimer = 0;
      },
      update: (g, dt) => {
        g.stateTimer += dt;
        g.updateExplosions(dt);

        if (g.stateTimer >= 2000) {
          g.lives--;
          if (g.lives <= 0) {
            g.fsm.transition('gameOver');
          } else {
            // Respawn on the same level
            g.blaster.reset(Math.floor(g.tube.numSegments / 2));
            g.enemies = [];
            g.enemyProjectiles = [];
            g.spawnedCount = 0;
            g.spawnTimer = 1.0;
            g.sound.startDrone();
            g.fsm.transition('playing');
          }
        }
      },
      render: (g) => {
        g.renderer.render(g.buildRenderState());
      },
    });

    // ── Game Over ───────────────────
    this.fsm.register('gameOver', {
      enter: (g) => {
        g.stateTimer = 0;
        g.sound.stopAllLoops();
      },
      update: (g, dt) => {
        g.stateTimer += dt;
        if (g.stateTimer >= 2000 && g.input.isAnyKeyPressed()) {
          g.fsm.transition('attract');
        }
      },
      render: (g) => {
        g.renderer.renderGameOver(g.score, g.highScore);
      },
    });
  }

  // ── New game ────────────────────────────────────────────────────

  startNewGame(): void {
    this.score = 0;
    this.lives = 3;
    this.level = 1;
    this.blaster.reset(0);
    this.fsm.transition('levelSelect');
  }

  // ── Canvas scaling ──────────────────────────────────────────────

  private scaleCanvas(): void {
    const scaleX = window.innerWidth / this.canvas.width;
    const scaleY = window.innerHeight / this.canvas.height;
    const scale = Math.min(scaleX, scaleY);
    this.canvas.style.width = `${this.canvas.width * scale}px`;
    this.canvas.style.height = `${this.canvas.height * scale}px`;
  }

  // ── Main loop ───────────────────────────────────────────────────

  private loop(time: number): void {
    const delta = time - this.lastTime;
    this.lastTime = time;
    this.accumulator += Math.min(delta, 100);

    while (this.accumulator >= FRAME_TIME) {
      this.fsm.update(FRAME_TIME);
      this.input.endFrame();
      this.accumulator -= FRAME_TIME;
    }

    this.fsm.render();
    requestAnimationFrame((t) => this.loop(t));
  }
}
