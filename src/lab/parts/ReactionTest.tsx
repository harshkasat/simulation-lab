"use client";

import { defineComponent, useIsStreaming } from "@openuidev/react-lang";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { z } from "zod";
import type { BenchSource } from "../measure/LabBench";
import { averageOf, ReactionTimer, type ReactionPhase } from "../measure/ReactionTimer";
import { useBench } from "./bench";
import { useFresh } from "./highlight";
import { LinePlot } from "./LinePlot";
import { useMission } from "./mission";
import { reactionTestCss } from "./ReactionTest.styles";

/** Pause after a timed round, and after a too-early tap, before the next wait starts. */
const BETWEEN_ROUNDS_MS = 900;
const AFTER_EARLY_MS = 1300;
/** How often meters and graphs are refreshed while nothing is tapped. */
const PUBLISH_MS = 250;

const reactionProps = z.object({
  id: z.string(),
  rounds: z.number().int().min(3).max(10).default(5),
  minWait: z.number().min(0.5).max(5).default(1),
  maxWait: z.number().min(1).max(8).default(3),
  distraction: z.boolean().default(false),
  target: z.string().optional(),
});

/** Friendly words for a time; a slow tap still gets a kind word. */
function cheer(ms: number): string {
  if (ms < 200) return "Lightning fast!";
  if (ms < 300) return "Super quick!";
  if (ms < 400) return "Nice and quick!";
  if (ms < 550) return "Good one!";
  return "Got it! Eyes on the centre for the next one.";
}

const ms = (value: number | null) => (value === null ? "–" : `${Math.round(value)} ms`);

function ReactionTestView({ props }: { props: z.infer<typeof reactionProps> }) {
  const bench = useBench();
  const isStreaming = useIsStreaming();
  const { report, view } = useMission();
  const fresh = useFresh("ReactionTest");
  const [timer] = useState(() => new ReactionTimer(() => performance.now()));
  const [, setVersion] = useState(0);
  const [count, setCount] = useState(3);
  const pending = useRef<number | undefined>(undefined);
  const arena = useRef<HTMLDivElement>(null);
  const locked = view?.steps.experiment.state === "locked" || isStreaming;
  const id = props.id ?? "me";
  const rounds = props.rounds ?? 5;
  const minWait = props.minWait ?? 1;
  const maxWait = Math.max(props.maxWait ?? 3, minWait);
  const distracted = props.distraction === true;
  const phase: ReactionPhase = timer.phase;
  const running = phase !== "idle" && phase !== "done";

  /** Fresh numbers for the meters, graphs and challenge on this bench, and a redraw. */
  const refresh = () => {
    bench.sample();
    bench.publish();
    setVersion((version) => version + 1);
  };
  const later = (delay: number, step: () => void) => {
    window.clearTimeout(pending.current);
    pending.current = window.setTimeout(() => {
      step();
      refresh();
    }, delay);
  };
  const nextRound = () => later(timer.arm(), () => timer.show());

  // The bench reads this test the way it reads a World's engine.
  useEffect(() => {
    const source: BenchSource = {
      get time() {
        return timer.elapsed;
      },
      currentGravity: 0,
      sample: () => null,
      reaction: (body) => (body === id ? timer.stats : null),
    };
    bench.connect(source);
    const tick = window.setInterval(() => {
      bench.sample();
      bench.publish();
    }, PUBLISH_MS);
    return () => {
      window.clearInterval(tick);
      bench.disconnect(source);
    };
  }, [bench, timer, id]);

  useEffect(() => () => window.clearTimeout(pending.current), []);

  // The calm distraction: a number to keep count of, changing every second.
  useEffect(() => {
    if (!distracted || !running) return;
    const tick = window.setInterval(() => setCount((value) => (value % 9) + 1), 1000);
    return () => window.clearInterval(tick);
  }, [distracted, running]);

  const press = (at: number) => {
    if (locked) return;
    // Flipping the distraction mid-run would mix two conditions in one average: that run is dropped.
    if (running && timer.current?.distracted !== distracted) {
      window.clearTimeout(pending.current);
      timer.cancel();
    }
    if (timer.phase === "idle" || timer.phase === "done") {
      later(timer.start({ rounds, minWait, maxWait, distracted }), () => timer.show());
      refresh();
      return;
    }
    const result = timer.tap(at);
    if (result === "ignored") return;
    window.clearTimeout(pending.current);
    if (result === "early") later(AFTER_EARLY_MS, nextRound);
    else {
      // The first timed round of a run is the student trying the experiment.
      if (timer.current?.times.length === 1) report({ type: "controlMoved" });
      if (timer.phase === "scored") later(BETWEEN_ROUNDS_MS, nextRound);
    }
    refresh();
  };
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    arena.current?.focus();
    press(event.timeStamp);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    if (!event.repeat) press(event.timeStamp);
  };

  const run = timer.current;
  const times = run?.times ?? [];
  const last = times.at(-1) ?? null;
  const message = locked
    ? (view?.steps.experiment.note ?? "Make your prediction first.")
    : {
        idle: `Tap here or press Space to start: ${rounds} rounds.`,
        waiting: "Wait for it…",
        go: props.target || "TAP NOW!",
        early: "Too early! That one doesn't count. Get ready again…",
        scored: `${ms(last)}. ${last === null ? "" : cheer(last)}`,
        done: `Run finished! Your average: ${ms(averageOf(times))}. Tap to go again.`,
      }[phase];
  const all = timer.runs.flatMap((each) => each.times);
  const finished = timer.runs.filter((each) => each.times.length >= each.rounds);
  const calm = averageOf(finished.filter((each) => !each.distracted).flatMap((each) => each.times));
  const busy = averageOf(finished.filter((each) => each.distracted).flatMap((each) => each.times));

  return (
    <figure className={`lab-card reaction${fresh}`}>
      <style href="simulation-lab-reaction-test" precedence="default">
        {reactionTestCss}
      </style>
      <div
        ref={arena}
        className={`reaction__arena is-${locked ? "locked" : phase}`}
        role="button"
        tabIndex={0}
        aria-disabled={locked}
        aria-label={`Reaction test. ${message}`}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
      >
        {distracted && running ? (
          <div className="reaction__distraction" aria-hidden>
            <span className="reaction__shape is-a" />
            <span className="reaction__shape is-b" />
            <span className="reaction__shape is-c" />
            <span className="reaction__shape is-d" />
            <span className="reaction__count">Keep count: {count}</span>
          </div>
        ) : null}
        {phase === "go" && !locked ? <span className="reaction__target" aria-hidden>★</span> : null}
        {phase === "waiting" && !locked ? <span className="reaction__ring" aria-hidden /> : null}
        <span className="reaction__message" role="status">
          {message}
        </span>
        <span className="reaction__round">
          {run && running ? `Round ${Math.min(times.length + 1, run.rounds)} of ${run.rounds}` : distracted ? "Distraction: on" : "Distraction: off"}
        </span>
      </div>
      <figcaption className="reaction__results">
        <LinePlot points={all.map((time, index) => ({ x: index + 1, y: time }))} xLabel="tap number" yLabel="reaction time (ms)" />
        {finished.length > 0 ? (
          <ol className="reaction__runs">
            {timer.runs.map((each, index) =>
              each.times.length >= each.rounds ? (
                <li key={index}>
                  Run {index + 1} · {each.distracted ? "with distraction" : "calm"} · <b>{ms(averageOf(each.times))}</b>
                </li>
              ) : null,
            )}
          </ol>
        ) : null}
        {calm !== null && busy !== null ? (
          <p className="reaction__compare">
            With the distraction you were {Math.abs(Math.round(busy - calm))} ms {busy >= calm ? "slower" : "faster"} on average.
          </p>
        ) : null}
      </figcaption>
    </figure>
  );
}

export const ReactionTest = defineComponent({
  name: "ReactionTest",
  description:
    "A reaction-time test the student takes on themselves, used instead of a World for questions about reflexes, " +
    "reaction time, attention and distraction. A target appears after a random wait (minWait to maxWait seconds) and " +
    "the student taps it, clicks it or presses Space, for `rounds` rounds; a tap before the target is a retry, not a " +
    "score. distraction: bind to a boolean $variable switched by a Toggle; when true, moving shapes (or, with reduced " +
    "motion, a number to keep count of) split the student's attention. target: optional word shown on the target. " +
    "Meters and Graphs read it with body = its id and quantity reactionTime (ms, the latest tap), averageReaction " +
    "(ms, the average of the latest full run) or reactionRounds (rounds done in this run).",
  props: reactionProps,
  component: ReactionTestView,
});
