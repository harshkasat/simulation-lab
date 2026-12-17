"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Stars } from "@/lab/parts/Stars";
import { Achievements } from "@/lab/share/Achievement";
import { ShareOnX } from "@/lab/share/ShareOnX";
import { useGame } from "./GameProvider";
import { MissionIcon } from "./MissionIcon";
import { nextMission, type Mission } from "./missions";

interface Chip {
  label: string;
  state: "locked" | "current" | "done" | "waiting";
}

/** A row of numbered chips: done ones are ticked, the current one is lit, locked ones are dashed. */
function Chips({ chips, label }: { chips: Chip[]; label: string }) {
  return (
    <ol className="steps" aria-label={label}>
      {chips.map((chip, index) => (
        <li key={chip.label} className={`is-${chip.state}`} aria-current={chip.state === "current" ? "step" : undefined}>
          <b aria-hidden>{chip.state === "done" ? "✓" : index + 1}</b>
          {chip.label}
          {chip.state === "locked" ? <span className="visually-hidden"> (locked)</span> : null}
        </li>
      ))}
    </ol>
  );
}

/** The mission loop, in step with the cards: Predict, Experiment, Challenge, Learn. A step the mission lacks is left out. */
export function MissionSteps() {
  const { steps } = useGame();
  const chips = [
    { label: "Predict", step: steps.predict },
    { label: "Experiment", step: steps.experiment },
    { label: "Challenge", step: steps.challenge },
    { label: "Learn", step: steps.learn },
  ].flatMap(({ label, step }) => (step.state === "skipped" ? [] : [{ label, state: step.state }]));
  return <Chips label="Mission steps" chips={chips} />;
}

/** How far the lab has been built, read from the program that has arrived so far. */
function buildChips(program: string): Chip[] {
  const done = [program.trim().length > 0, /\b(World|Curve)\(/.test(program), /\b(Meter|Readout)\(/.test(program), /\bTakeaway\(/.test(program)];
  const current = done.indexOf(false);
  return ["Think up an experiment", "Place the lab parts", "Wire sliders and meters", "Write your quest"].map((label, index) => ({
    label,
    state: done[index] ? "done" : index === current ? "current" : "waiting",
  }));
}

export function BuildSteps({ program }: { program: string }) {
  return <Chips label="Building your lab" chips={buildChips(program)} />;
}

const FACTS = [
  "On the Moon a hammer and a feather hit the ground together. Apollo 15 tried it.",
  "A pendulum clock runs slow on a mountain: gravity is a little weaker up there.",
  "Ice is slippery because a thin layer on top acts like a liquid, even below freezing.",
  "A ball thrown twice as fast does not go twice as high. Your lab can show you how high it goes.",
  "Money at 7% interest doubles in about ten years. The rule of 72 gives the shortcut.",
  "Every swing on a playground swing takes the same time, however hard you push.",
  "Tip: make your prediction before you touch a slider. A right first guess earns bonus XP.",
  "Tip: fewer slider moves earn more stars. Think first, then drag.",
];
const FACT_MS = 5000;

/** The wait for a fresh lab, as part of the game: what is happening, and something to read meanwhile. */
export function BuildingLab({ question, program }: { question: string; program: string }) {
  const [fact, setFact] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setFact((shown) => (shown + 1) % FACTS.length), FACT_MS);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="building" role="status">
      <div className="building__art" aria-hidden>
        <MissionIcon id="flask" size={96} />
        <i />
        <i />
        <i />
      </div>
      <h2>Building your lab…</h2>
      <p className="building__question">“{question}”</p>
      <BuildSteps program={program} />
      <p className="building__fact" key={fact}>
        <b>While you wait</b>
        {FACTS[fact]}
      </p>
      <p className="building__hint">A fresh lab takes about 20 to 60 seconds. It appears piece by piece as it is built.</p>
    </div>
  );
}

/** On a reopened mission the student already solved: their best stars, a Share on X, and why a replay is worth it. */
export function SolvedStrip() {
  const { progress, run } = useGame();
  // Once this run is solved, the Mission complete banner takes over.
  const brag = run.id && !run.solved ? Achievements.ofProgress(run.id, progress) : null;
  if (!brag) return null;
  return (
    <section className="solved-strip" aria-label="Already solved">
      <strong>
        You solved this <Stars earned={brag.stars} size={20} />
      </strong>
      <span>{brag.stars < 3 ? "Replay it to earn more stars." : "Replay it any time for fun."}</span>
      <ShareOnX achievement={brag} small />
    </section>
  );
}

/** Shown once Learn is unlocked: the mission is over, with stars or with the answer shown. */
export function MissionComplete({ onPlay, onHome, children }: { onPlay: (mission: Mission) => void; onHome: () => void; children?: ReactNode }) {
  const { progress, run, steps } = useGame();
  if (run.shape === null || steps.learn.state !== "done") return null;
  const next = nextMission(progress, run.id ?? undefined);
  const brag = Achievements.ofRun(run, progress);
  const line = run.revealed
    ? "You asked for the answer this time. Replay the mission to earn its stars."
    : run.stars === 3
      ? "A perfect run. Try a remix below, or take on the next mission."
      : run.stars > 0
        ? "Replay it with fewer slider moves and no hint to earn all three stars."
        : "Try a remix below, or take on the next mission.";
  return (
    <section className="complete" role="status">
      <div>
        <h3>
          Mission complete {run.stars > 0 ? <Stars earned={run.stars} size={24} /> : null}
        </h3>
        <p>{line}</p>
      </div>
      <div className="complete__actions">
        {brag ? <ShareOnX achievement={brag} /> : null}
        {children}
        <button type="button" className="btn btn--quiet" onClick={onHome}>
          Mission map
        </button>
        {next ? (
          <button type="button" className="btn btn--primary" onClick={() => onPlay(next)}>
            Next: {next.name}
          </button>
        ) : null}
      </div>
    </section>
  );
}
