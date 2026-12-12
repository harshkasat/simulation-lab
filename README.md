# Simulation Lab

**Ask a question, get an experiment you can poke.**

A school student asks a science question. The answer is not text and not a video: it is a real, running physics
experiment, written in [OpenUI Lang](https://www.openui.com) and assembled for that question from a fixed box of
"lab parts". The student drags sliders, reads instruments that measure the simulation, makes a prediction, and
tries a challenge.

Built for the "Burn The Chat" OpenUI buildathon (Application track).

## What makes it different

- **Assembled per question, not picked from a catalogue.** The model does not choose one of N canned simulations.
  It combines generic parts (a ball, a rope, a ramp, a slider, a meter) into an experiment. A rope plus a ball is a
  pendulum; a ramp plus a block plus friction is a sliding experiment.
- **A real simulation.** A physics engine steps the world 240 times a second. Sliders are bound to OpenUI
  `$variables`, and a change reaches the running bodies with no model call.
- **Instruments measure, they do not recite.** The period meter times the swing from the body's motion. It does not
  evaluate 2π√(L/g).

## Run it

Needs Node 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no key the app runs in **Replay** mode (badge, top right): the seven example
questions stream recorded OpenUI Lang programs through the same `Renderer` and the same code path a live model
uses. The example chips always play their recording (marked "Example"), also when a model is connected, so the
showcase is instant and the same every time; typed questions and all follow-ups go to the model when live. Under a running experiment, click a suggested follow-up such as "What about on the Moon?": it changes only
gravity, and the simulation keeps running.

### Switch to live answers

1. Copy `.env.example` to `.env`.
2. Create a key at https://console.thesys.dev/keys (or run `npx @openuidev/cli@latest generate-api-key` in your own
   terminal) and set `THESYS_API_KEY` in `.env`. The key stays on the server.
3. Restart `npm run dev`. `GET /api/status` now answers `{ "live": true }`, the badge reads **Live**, and every
   typed question goes to `POST /api/chat`, which streams the model's OpenUI Lang back.

Optional settings (model, rate limit, timeouts) are listed in `.env.example`.

Other commands:

```bash
npm test            # 25 tests: recordings parse, physics accuracy, the chat route, and the live path with a stub model
npm run generate    # rewrite src/generated/spec.json and src/generated/system-prompt.txt from the library
npm run build
npm run typecheck
```

`npm run dev` runs `npm run generate` first, so the spec and prompt always match the library.

## The lab parts

| Group | Parts |
| --- | --- |
| Layout | `Experiment` (title, ordered sections, and a one-sentence `note` for questions it cannot simulate) |
| World | `World` (canvas + physics engine, gravity, play / pause / restart) |
| Things | `Ball`, `Block`, `Ground`, `Ramp`, `Wall`, `Rope`, `Spring` |
| Controls | `Slider`, `Toggle` (bound to `$variables`) |
| Instruments | `Meter` (time, speed, height, distance, kinetic energy, potential energy, period), `Graph` (one quantity over time) |
| Formula curves | `Curve` (y = f(x) for maths and money questions, no World), `Readout` (one computed number) |
| Lesson | `PredictionCard`, `Challenge`, `Takeaway` |
| Functions | `@Pow`, `@Sqrt`, `@Sin`, `@Cos`, `@Range` (the language itself only has + - * / % and rounding) |

A `Ball` or `Block` with no size given gets one from its mass (same stuff, so radius grows with the cube root of
mass, between 0.08 m and 0.6 m). Equal masses look equal, and a mass slider resizes the running body in place.

A formula curve is plain OpenUI Lang: `@Range` makes the x values, the built-in `@Each` applies the formula to
each one, and `Curve` draws the two lists, so it redraws when a slider's `$variable` changes.

The exact signatures a model sees are in `src/generated/system-prompt.txt`.

## How it fits together

- `src/lib/library.ts`: the OpenUI component library (`createLibrary`). `src/lib/prompt-options.ts`: rules and
  examples for the model.
- `src/lab/parts/`: the React side of each part. Things draw nothing; `World` reads their props from the parsed
  program and hands them to the engine.
- `src/lab/physics/LabEngine.ts`: wraps matter.js. SI units in and out, fixed 1/240 s step. Live props (mass,
  friction, bounciness, rope length, spring settings, gravity) are applied to the running bodies; any other change
  (a ramp's angle, a start position) restarts the experiment from its start state.
- `src/lab/measure/`: one small class per measured quantity behind the `Quantity` interface, the `PeriodDetector`,
  and the `LabBench` that connects a world to its instruments.
- `src/lab/stream/AnswerSource.ts`: one interface, two sources. `ReplaySource` plays `src/lab/recordings.ts`;
  `LiveSource` posts `{ messages }` to `POST /api/chat`, reads a text stream of OpenUI Lang, and turns each of the
  route's error codes into a message with a "Try again" button where retrying can help. The page uses the live
  source when `GET /api/status` answers `{ "live": true }`, otherwise replay.
- `src/lab/stream/ExperimentSession.ts`: the conversation. A first answer is drawn while it streams; a follow-up
  is merged when complete.
- `src/server/` and `src/app/api/`: the chat route. It builds the system prompt from `src/generated/spec.json`
  plus the teaching rules in `src/server/prompt/TeachingInstructions.ts`, and calls the OpenUI Gateway.
- Follow-ups use OpenUI's incremental editing: the answer to a follow-up is a patch (only the changed statements),
  merged into the running program with `mergeStatements` once it has streamed. The `World` stays mounted, so a
  gravity change reaches the running bodies without a restart.
- `src/generated/`: the library spec and the system prompt generated from it.

## Accuracy

Measured by `npm test`, with the same period quantity the Meter uses:

| Rope length | Measured period | 2π√(L/g) | Difference |
| --- | --- | --- | --- |
| 0.5 m | 1.4222 s | 1.4192 s | 0.21% |
| 1 m | 2.0111 s | 2.0071 s | 0.20% |
| 2 m | 2.8440 s | 2.8385 s | 0.19% |
| 3 m | 3.4831 s | 3.4764 s | 0.19% |

The 0.2% is real physics: the formula is the small-swing limit, and a 10° swing takes 0.19% longer. A block on a
ramp matches g (sin θ − μ cos θ) to within 0.03 m/s after one second.

Also checked against textbook values in the engine (not in `npm test`): a mass on a spring matches 2π√(m/k) to
four digits; a head-on elastic collision is within about 4% of the momentum formulas; a thrown ball's peak
height and range are within 1%.

## Honest limits

- A real model has answered a handful of questions correctly, but how well it builds experiments for the full
  range of questions is not measured. The live path is also tested end to end with a stub model
  (`tests/live.test.ts`).
- 2D rigid bodies and formula curves only: no fluids, heat, electricity, chemistry or optics. For those the model
  is told to say so in the experiment's `note` and build the nearest experiment (see the rocket example).
- A `Rope` is a rigid link (it never goes slack), which is right for pendulums but not for a ball on a slack string.
- `Block` friction is the textbook model against fixed surfaces. Blocks do not tip over, and block-on-block
  contact is frictionless. A `Ball` uses the engine's own contact friction so it can roll.
- A `Challenge` stays solved once its value has been in range, so "reach exactly X" reads as "reach at least X"
  for a value that sweeps past the target.
- Replay mode only knows its recorded questions and their recorded follow-ups. Anything else gets a message
  saying so.
- Below about 760 px wide the layout stacks into one column; it has not been tuned for phones.
