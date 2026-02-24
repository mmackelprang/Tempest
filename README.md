# Tempest

A faithful TypeScript recreation of Atari's **Tempest** (1981), the iconic tube-shooter arcade game designed by Dave Theurer.

Built with Canvas 2D and Web Audio API — zero runtime dependencies, no sprite sheets, no audio files. Everything is drawn and synthesized procedurally.

<p align="center">
  <img src="docs/screenshot_attract.png" width="280" alt="Attract screen" />
  <img src="docs/screenshot_gameplay.png" width="280" alt="Gameplay" />
  <img src="docs/screenshot_action.png" width="280" alt="Action" />
</p>

## Play

```bash
npm install
npm run dev
```

Open http://localhost:5173 in your browser.

## Controls

| Key | Action |
|-----|--------|
| Left/Right Arrow (or A/D) | Move along tube rim |
| Space (or Z) | Fire (hold for rapid fire) |
| X (or Shift) | SuperZapper (screen-clear, 2 per level) |
| M | Toggle mute |

## Gameplay

You control the **Blaster**, a claw-shaped ship riding the rim of a 3D tube. Enemies spawn at the far end (the pit) and advance toward you. Shoot them before they reach the rim, or they'll capture you.

### Enemies

- **Flippers** (red) — Crawl up the tube, then flip segment-to-segment along the rim chasing you
- **Tankers** (green) — Move straight up; split into two child enemies when destroyed
- **Spikers** (cyan) — Lay spike trails that are hazardous during the end-of-level warp
- **Fuseballs** (magenta) — Bounce erratically along segment edges; instant death on contact
- **Pulsars** (yellow) — Periodically electrify their entire lane, killing anything in it

### Level Progression

- **16 unique tube shapes** cycle through 6 color schemes = 96 levels
- Levels 65-80 are the infamous "invisible" cycle where tube lines are hidden
- New enemy types are introduced progressively (Tankers at level 3, Spikers at 4, Fuseballs at 11, Pulsars at 17)
- **SkillStep**: Select your starting level at the beginning of each game

### Scoring

| Enemy | Points |
|-------|--------|
| Spiker | 50 |
| Flipper | 150 |
| Pulsar | 200 |
| Tanker | 250 |
| Fuseball | 750 |

Extra life every 20,000 points (max 5 lives).

## Architecture

| Module | Purpose |
|--------|---------|
| `src/game.ts` | Main orchestrator — states, collisions, spawning, scoring |
| `src/tube/` | 16 tube shape definitions + perspective projection |
| `src/entities/` | Blaster, 5 enemy types, projectiles, spikes |
| `src/rendering/` | Vector-style Canvas 2D rendering with glow effects |
| `src/systems/` | Level configs, Web Audio procedural sound synthesis |
| `src/states/` | Generic FSM: Attract, LevelSelect, Ready, Playing, Warp, Death, GameOver |

### Technical Highlights

- **Tube geometry**: 16 shapes defined as rim point arrays; pit points collapse toward vanishing point for 3D perspective
- **Dual-POKEY audio**: All sounds use paired detuned oscillators to recreate the original arcade's dual-chip sound
- **Fixed-timestep accumulator**: Physics locked at 60 FPS, rendering at display refresh rate
- **3x render scale**: 768x1026 canvas (256x342 native) for crisp vector-style lines

## History

Tempest was released by Atari in October 1981, designed by Dave Theurer (who also created Missile Command). It was Atari's first full-color vector arcade game, featuring the unique Color-QuadraScan display technology. The game originated from the concept of "first-person Space Invaders" but evolved into something entirely new after Theurer redesigned it based on a recurring nightmare about monsters crawling out of a hole in the ground.

The original hardware used a 6502A CPU with an AMD 2901 Mathbox co-processor for 3D calculations, and two POKEY sound chips providing 8 channels of audio.

## Build

```bash
npm run build     # TypeScript compile + Vite bundle to /dist
npm run preview   # Preview production build
```

## License

MIT
