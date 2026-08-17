# Coil

Coil is a neon, grid-locked serpent game for the browser. It runs on a fixed 1280x720 stage, uses a deterministic 125 ms simulation tick, and centers scoring around a decaying combo multiplier that rewards efficient routing from pellet to pellet.

The build ships with committed generated assets:

- Snake sprites under `assets/snake/`
- Sound effects and music under `assets/audio/`
- Proof captures under `proof/`

## Install

```bash
npm ci
```

## Development

```bash
npm run dev
```

## Production Build

```bash
npm run build
```

The static output is written to `dist/`.

## Controls

- `Arrow keys` or `WASD`: steer the snake
- `Enter` or `Space`: confirm a menu selection
- `Esc` or `P`: pause or back out of menus
- `M`: mute toggle
- `` ` ``: toggle the debug overlay

## Debug API

The game installs `window.__coil` with the deterministic stepping and automation surface required by the spec:

- `reset({ seed })`
- `startRound()`
- `step(ticks)`
- `snapshot()`
- `setAutoStep(enabled)`
- `setSnake(cells, dir)`
- `setPellet(cell)`
- `setCombo(multiplier, windowSeconds)`
- `setScore(points)`
- `keyDown(code)`, `keyUp(code)`, `press(code)`

## Asset Generation

The committed sprites and audio were produced during this run with the provided asset tools. The one-shot authoring script is:

```bash
./scripts/generate-assets.sh
```

It is intentionally separate from `npm run build`; production builds only bundle the committed files already present in the repository.
