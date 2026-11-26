# Tesla Roadster 2 STEM Programming Simulator

> **Unofficial educational project. Not affiliated with Tesla, Inc.**

A classroom tool built on top of the open-source
[`eduardmur/tesla-roadster-simulator`](https://github.com/eduardmur/tesla-roadster-simulator)
physics simulation (MIT). Students write a short program, press **Run**, and watch a Roadster
drive the circuit under the same raycast-wheel / suction / cold-gas physics the original project
used for its upside-down ramp jump.

## Two sites, one physics engine

| Site          | What it is                                                                                                                                                                                                                                                 |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Circuit**   | A flat, closed teaching track (stadium layout) with start / finish gate, lane markings, direction arrows and a live driven-path ribbon. Programs steer with `Follow Track`, `Turn` and `Drive`.                                                            |
| **Curl ramp** | The Roadster’s signature stunt, and now a programmable one: the `Launch` block drives the car up the 170° curl, holds it upside down on suction, rolls it level in mid-air on the cold-gas thrusters and lands it. Hold **W** to drive it by hand instead. |

Switch between them with the **Circuit / Curl ramp** buttons in the top right of the panel.

## Quick start

```bash
npm install       # the repo ships with node_modules, so this is usually a no-op
npm run dev       # http://localhost:5173/tesla-roadster-simulator/
npm test          # physics + circuit + scripting + runner tests (vitest)
npm run typecheck
npm run build
```

## Publishing it

It is a static site, so it can live on any static host. The build is configured for two:

| Host             | Base path            | Setup                                                                          |
| ---------------- | -------------------- | ------------------------------------------------------------------------------ |
| Cloudflare Pages | `/` (auto)           | Connect the repo, build `npm ci && npm run build`, output `dist`. No env vars. |
| GitHub Pages     | `/<repo>/` (default) | Publish `dist` with the Actions/`gh-pages` flow of your choice.                |

`BASE_PATH` and `SITE_URL` override both when you host it somewhere else. Builds also emit
`/robots.txt` and `/sitemap.xml` with the absolute URL they were built for, and `public/_headers`
adds security + caching headers on Cloudflare Pages. The step-by-step walkthrough (custom domain,
rollback, checklists) is in [`docs/DEPLOY.md`](docs/DEPLOY.md).

Node ≥ 22.

## The lesson

Teacher-facing design (Secondary 2–3, four lessons, objectives, samples, misconceptions): [`docs/pedagogy/TEACHING-DESIGN.md`](docs/pedagogy/TEACHING-DESIGN.md).

Left: the 3D stage (65 %) with camera buttons underneath and a live STEM data strip.
Right: the white programming panel (35 %) — Tutorial, coloured command blocks, parameter boxes,
the program editor, samples, undo / clear, problem list and the data log.

### Command language

```text
Start
Set Acceleration 3
Set Max Speed 20
Accelerate 4
Brake 2
Turn Left 90
Turn Right 45
Drive Forward 50
Drive Backward 20
Follow Track
Launch
Wait 2
Set x to 2 + 3 * 2
Repeat 2 times {
  Follow Track
  If lap >= 1 then Set Max Speed 12
}
If speed > 15 then Brake 4 else Accelerate 2
Record Data
Stop
```

### What each block does (the contract)

| Block                | What the car must do                                                                      |
| -------------------- | ----------------------------------------------------------------------------------------- |
| `Accelerate n`       | Add `n` m/s to the target speed and hold it (capped by Max Speed).                        |
| `Brake n`            | Remove `n` m/s from the target speed and hold it.                                         |
| `Drive Forward d`    | Drive `d` metres in a straight line at the target speed (6 m/s if none is set).           |
| `Drive Backward d`   | Reverse for `d` metres.                                                                   |
| `Turn Left/Right a`  | Slow to 2.6 m/s, then turn the car by exactly `a` degrees.                                |
| `Follow Track`       | Follow the centreline for one lap, slowing for curvature. Circuit only.                   |
| `Launch`             | Drive the runway, climb the curl and fly it; finishes when the car lands. Curl ramp only. |
| `Wait s`             | Brake to a stop and hold still for `s` seconds.                                           |
| `Set Acceleration a` | Cap how hard the car may pull (m/s²).                                                     |
| `Set Max Speed v`    | Cap the speed (m/s).                                                                      |
| `Record Data`        | Append time, speed, distance, position and progress to the data log.                      |
| `Stop`               | End the program and stop the car.                                                         |

These are enforced by `tests/sim/semantics.test.ts`, which drives every block on the real physics
and checks the outcome (speed reached, distance covered, angle turned, stillness while waiting).

- Every program must begin with `Start` and end with `Stop`.
- Arguments accept numbers, variables, `+ - * /`, parentheses, comparisons and the live readings
  `speed`, `accel`, `distance`, `time`, `progress`, `lap`, `lateral`, `ontrack`, `heading`,
  `altitude`, `air`, `upright`.

### Student tasks

1. **Beginner** — set the acceleration and complete one lap.
2. **Intermediate** — use `Repeat` to drive several laps.
3. **Advanced** — use `If … then` to slow down near the finish or above a target speed.

### Safety

Programs never touch `eval`, `Function` or global objects. The source is lexed and parsed into an
AST by hand and executed by a generator that hands one task at a time to the simulator, with hard
limits (`src/scripting/limits.ts`):

| Limit            | Value             |
| ---------------- | ----------------- |
| Source length    | 20 000 characters |
| Tokens           | 5 000             |
| AST nodes        | 5 000             |
| Nested blocks    | 6                 |
| One `Repeat`     | 200               |
| Total iterations | 5 000             |
| Steps (tasks)    | 50 000            |
| Simulated time   | 300 s             |
| Wall clock       | 180 s             |
| Distance         | 20 000 m          |

## How it is structured

```
src/
  scripting/   lexer → parser → validate → interpreter (pure, no DOM, fully unit-tested)
  app/         host (owns the Sim), runner (programs → driver input), input, view control
  sim/         world (Rapier + fixed step), vehicle (raycast wheels), circuit (track maths),
               jump/assist/flightComputer (the curl-ramp jump), forces, types
  scene/       car model, circuit visuals, curl ramp, cameras, studio/night environments
  ui/          Shell, Programme panel, data strip, tutorial
  physics/     the original published-physics model (specs, launch, tank, nozzle, tires)
```

Programs are executed by `ProgramRunner`, which turns each command into a closed-loop goal
(target speed, heading, distance or time) and feeds it to the car as ordinary driver input — so
the motion stays physical instead of being animated.

## The original jump physics

The curl-ramp numbers, the suction model, the cold-gas tank and the flight computer are unchanged
from the upstream project; see [`docs/PHYSICS.md`](docs/PHYSICS.md) and
[`docs/SOURCES.md`](docs/SOURCES.md).

## Licence

Code MIT (see [`LICENSE`](LICENSE)); text and media under the upstream terms
([`LICENSE-CONTENT.md`](LICENSE-CONTENT.md), [`CREDITS.md`](CREDITS.md)).
