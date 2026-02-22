# CLAUDE.md

## Build & Run Commands

```bash
npm install          # Install dependencies
npm run dev          # Start Vite dev server at http://localhost:5173
npm run build        # TypeScript compile + Vite bundle to /dist
npm run preview      # Preview production build locally
```

There are no tests or linting configured.

## Architecture

Tempest (1981) arcade clone built with **TypeScript + HTML5 Canvas 2D**. Zero external runtime dependencies — all graphics drawn procedurally via Canvas, all sounds synthesized via Web Audio API.

### Entry Flow

`index.html` → `src/main.ts` → `Game` constructor → FSM starts at `Attract` state → `requestAnimationFrame` loop.

### Core Game Loop

Fixed-timestep accumulator pattern: physics update at locked 60 FPS (16.67ms) while rendering runs at display refresh rate.

### Key Modules

| Directory | Purpose |
|-----------|---------|
| `src/core/` | Constants, enums, input handling, math utilities |
| `src/entities/` | Player (Blaster), enemies (Flippers, Tankers, Spikers, Fuseballs, Pulsars), projectiles |
| `src/tube/` | Tube geometry generation (16 shapes), segment data, perspective projection |
| `src/rendering/` | Canvas 2D renderer — tube, entities, HUD, effects, attract mode |
| `src/systems/` | Level configs, sound manager, scoring, color cycling |
| `src/states/` | FSM state machine with Attract, Ready, Playing, LevelComplete, Death, GameOver states |

### Rendering

Canvas 2D with perspective projection. Tube rendered as connected lane segments projecting to a central vanishing point. 3x native resolution, CSS-scaled.

### Gameplay

- Player moves along tube rim (rotary control mapped to left/right keys)
- Rapid fire down the lane, SuperZapper (screen-clear, 2 per level)
- 5 enemy types with distinct AI behaviors
- 16 tube shapes × 6 color cycles = 96 levels before cycling
- Invisible levels (65-80)

## TypeScript Conventions

- **Strict mode** with `noUnusedLocals` and `noUnusedParameters`
- Zero use of `any`
- ES2022 target, ESNext modules, bundler resolution
- All imports use `.js` extensions for ESM compatibility
