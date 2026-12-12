# Simulation Lab

**Ask a question, get a mission: an experiment you predict, poke and beat.**

A school student asks a science question. The answer is not text and not a video: it is a real, running physics
experiment, written in [OpenUI Lang](https://www.openui.com) and assembled for that question from a fixed box of
"lab parts". The student plays it as a mission: make a prediction, drag the sliders, read instruments that measure
the simulation, beat a challenge, and unlock the takeaway. Every step earns something.

Built for the "Burn The Chat" OpenUI buildathon (Application track).

## Watch it

![The film as a silent preview, at 1.5x speed](docs/preview.gif)

This preview is silent and sped up. The full 48-second film with voice-over is [docs/simulation-lab-promo.mp4](docs/simulation-lab-promo.mp4): open it and choose "View raw" to play or download it.

## Screenshots

Frames from the film; everything inside the browser window is a recording of the real app.

| Mission map | Predict first |
| --- | --- |
| ![The home page with the mission map](docs/film-home.jpg) | ![The prediction card, with the controls still locked](docs/film-predict.jpg) |

| Challenge solved | Lift-off |
| --- | --- |
| ![A solved challenge with stars and XP](docs/film-challenge.jpg) | ![The rocket mission in flight](docs/film-rocket.jpg) |

## What makes it different

- **Assembled per question, not picked from a catalogue.** The model does not choose one of N canned simulations.
  It combines generic parts (a ball, a rope, a ramp, a slider, a meter) into an experiment. A rope plus a ball is a
  pendulum; a ramp plus a block plus friction is a sliding experiment.
- **A real simulation.** A physics engine steps the world 240 times a second. Sliders are bound to OpenUI
  `$variables`, and a change reaches the running bodies with no model call.
- **Instruments measure, they do not recite.** The period meter times the swing from the body's motion. It does not
  evaluate 2π√(L/g).

## The game

Every experiment is a mission with four steps, unlocked strictly one at a time:

1. **Look and predict.** The experiment runs at its starting settings. The sliders, the challenge and the
   answer are locked (dashed cards that say how to unlock them). The student watches, then predicts.
2. **Experiment.** Predicting unlocks the sliders and toggles (until then they are really disabled, also for the
   keyboard, so nobody can test first and "predict" afterwards). The step is done once a control has been
   changed and the result watched for three seconds.
3. **Challenge.** A goal with live "warmer or colder" feedback ("Too high: you need about 0.47 s less"), a move
   counter and a "Need a hint?" button.
4. **Learn.** Solving the challenge unlocks the takeaway and completes the mission.

It works the same for the seven curated missions and for a mission the model invents for a typed question,
because it is built on the lab parts (`PredictionCard`, `Slider`/`Toggle`, `Challenge`, `Takeaway`), not on the
recordings. A generated mission that lacks a prediction or a challenge skips that step instead of locking the
student out. Pause and Restart always work.

| You do this | You earn |
| --- | --- |
| Make the prediction | 10 XP, plus 15 XP and confetti if it is right first time |
| Solve the challenge | 30 XP, plus 10 XP and one star for each star earned |
| Ask your first follow-up on a mission ("Remix this lab") | 5 XP |
| Earn a badge | its bonus XP (10 to 50), shown on the badge and in the reward pop-up |

**Stars: one clear rule.** 3 stars for solving the challenge in 3 slider moves or fewer, 2 stars for up to 6
moves, 1 star for any solve. Every move since the controls unlocked counts. One move is one drag of a slider,
one flip of a toggle, or one burst of arrow keys. Asking for the challenge hint costs one star (never below
one); the button says so.

**A wrong prediction is not punished.** It still earns the 10 XP, gets an amber cue and a small shake, and a
hint that says what to try and what to watch, never the answer (the right option is not revealed; the full
explanation waits in Learn). The hint is written by the mission's author (`PredictionCard`'s and `Challenge`'s
optional `hint`); when it is missing, one is built from the experiment's own slider and meter labels.

**Nobody gets stuck.** After 8 moves without a solve (and from the start of the challenge on a mission the model
invented, which might be impossible) a "Show me the answer" button unlocks Learn for zero stars and no challenge
XP. The mission can be replayed for its stars.

**Nothing is paid twice.** A replay of a mission pays only for what is new: a first solve, or more stars than
before. The prediction scores once per mission (a replay already knows the answer).

**Progress** is kept in the browser (`localStorage`, key `simulation-lab.progress.v1`): total XP, stars per
mission, a day streak, and badges. XP sets the rank: Lab Rookie (0), Tinkerer (60), Experimenter (150),
Investigator (300), Senior Scientist (500), Professor (750). Badges and their bonus: Sharp Guess (first right
prediction, 20), Bullseye (a three-star challenge, 30), Inventor (asked your own question, 20), Remixer (tried a
follow-up, 10), Lab Regular (five missions solved, 50), On a Roll (three days in a row, 30). The top bar shows
rank, XP, streak and stars; clicking the rank opens the trophy shelf.

No mission is ever locked. The map only suggests the next one. Confetti is kept for the big moments (a right
prediction, a solved challenge); a step unlocking gets a small pop. Reward sounds (Web Audio) are off until the
speaker button in the top bar is switched on.

**Remix this lab.** A follow-up is applied, not just offered: the model is told to make the asked-for change
true at once ("what about on the Moon?" sets gravity to 1.62; a switch added for it starts on). When the patch
has merged, a line built from the difference between the old and new program says what changed ("Remix applied:
gravity is now 1.62 m/s² · new switch: On the Moon (on)"), the touched parts light up, and the experiment
scrolls into view. The change reaches the running experiment even while the controls are still locked, and a
remix never resets the prediction, step progress or stars. If nothing changed, the line says so and suggests
rephrasing. `src/lab/stream/ProgramDiff.ts` builds the line.

While a live answer is being built (20 to 60 seconds) the student sees a "Building your lab" screen whose steps
are read from the program that has arrived so far, with science facts to read meanwhile.

### How the game is wired

- `src/lab/parts/mission.ts`: the only thing the parts know about the game. Parts report events
  (`missionReady`, `predictionAnswered`, `controlMoved`, `challengeSolved`, `hintUsed`, `answerRevealed`) to a
  `MissionBoard` and show the `MissionView` it gives back (step states, moves, stars, XP, hints). With no game
  above them the board does nothing, nothing is locked, and the parts work as before.
- `src/game/LabGame.ts`: one student's session. Turns events into unlocked steps and rewards. No React, no
  physics; the clock and the "watched for three seconds" timer are injected.
- `src/game/steps.ts`: the unlock rules (`stepsOf`), the escape hatch (`canReveal`) and the fallback hints.
- `src/game/scoring.ts`: the scoring rules as a strategy (`ScoringRules`, `StandardScoring`): XP, stars, the
  hint's cost, the watch time and the stuck threshold. Tune the game here.
- `src/game/progress.ts`: `ProgressStore` with a `localStorage` implementation and an in-memory one for tests.
- `src/game/catalogue.ts`: ranks and badges as data. `src/game/missions.ts`: names, topics and difficulty of
  the curated missions.
- `src/game/GameProvider.tsx` and the components next to it: the top bar, mission map, reward pop-ups, build
  screen and step tracker.

## Run it

Needs Node 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no key the app runs in **Replay** mode (badge, top right): the seven example
questions stream recorded OpenUI Lang programs through the same `Renderer` and the same code path a live model
uses. The mission cards always play their recording, also when a model is connected, so the showcase is instant
and the same every time; questions typed into "Invent your own mission" and all follow-ups go to the model when
live. Under a running experiment, "Remix this lab" offers follow-ups such as "What about on the Moon?": it
changes only gravity, and the simulation keeps running.

### Switch to live answers

1. Copy `.env.example` to `.env`.
2. Create a key at https://console.thesys.dev/keys (or run `npx @openuidev/cli@latest generate-api-key` in your own
   terminal) and set `THESYS_API_KEY` in `.env`. The key stays on the server.
3. Restart `npm run dev`. `GET /api/status` now answers `{ "live": true }`, the badge reads **Live**, and every
   typed question goes to `POST /api/chat`, which streams the model's OpenUI Lang back.

Optional settings (model, rate limit, timeouts) are listed in `.env.example`.

Other commands:

```bash
npm test            # 46 tests: recordings parse, physics accuracy, the chat route, the live path with a stub model, and the game (unlock sequence, scoring, hints, escape hatch, badges, streak, persistence)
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
| Things | `Ball`, `Block`, `Rocket`, `Ground`, `Ramp`, `Wall`, `Rope`, `Spring` |
| Controls | `Slider`, `Toggle` (bound to `$variables`) |
| Instruments | `Meter` (time, speed, height, distance, kinetic energy, potential energy, period, max height, fuel left), `Graph` (one quantity over time) |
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
- A challenge whose value only passes the goal for a moment (a speed, say) can need a Restart after it unlocks.
- Outside the game the `Takeaway` still follows its `show` prop; inside a mission the Learn step decides.
- Progress lives in one browser's `localStorage`: no accounts, no sync, and no reset button (clear the key to
  start again).
- Missions the student invented are scored and remembered, but they are not listed on the map for replay.
- Below 960 px wide the layout stacks into one column, and below 560 px the forms stack too. It is usable on a
  phone but was designed for a laptop.
