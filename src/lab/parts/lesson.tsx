"use client";

import { defineComponent, reactive, useStateField } from "@openuidev/react-lang";
import { useEffect, useState } from "react";
import { z } from "zod";
import { QUANTITIES, type QuantityName } from "../measure/quantities";
import { formatValue, useMeasurement } from "./bench";
import { goalFeedback } from "./goalFeedback";
import { Meter } from "./instruments";
import { useMission } from "./mission";
import { Readout } from "./plots";
import { Stars } from "./Stars";

const predictionProps = z.object({
  question: z.string(),
  options: z.array(z.string()),
  correct: z.number().min(0).max(3),
  answer: reactive(z.number().nullable()),
  hint: z.string().optional(),
});

function PredictionCardView({ props }: { props: z.infer<typeof predictionProps> }) {
  const field = useStateField("answer", props.answer);
  const { report, view } = useMission();
  const chosen = typeof field.value === "number" ? field.value : null;
  const right = chosen === props.correct;
  const choose = (index: number) => {
    field.setValue(index);
    report({ type: "predictionAnswered", correct: index === props.correct });
  };
  // A wrong guess gets a nudge, not the answer: the right option stays unmarked until Learn explains it.
  const hint = props.hint || view?.predictionHint || "Run the experiment and watch closely.";
  return (
    <section className={`lab-card lab-prediction ${chosen === null ? "is-open" : ""}`}>
      <span className="lab-card__kicker">
        <b>1</b> Look and predict
      </span>
      <p className="lab-card__text">{props.question}</p>
      <div className="lab-prediction__options">
        {(props.options ?? []).map((option, index) => {
          const state = chosen === null ? "" : index !== chosen ? "is-dim" : right ? "is-right" : "is-wrong";
          return (
            <button key={index} type="button" className={`lab-option ${state}`} disabled={chosen !== null} onClick={() => choose(index)}>
              <span className="lab-option__letter" aria-hidden>
                {"ABCD"[index]}
              </span>
              {option}
            </button>
          );
        })}
      </div>
      {chosen !== null ? (
        <p className={`lab-prediction__verdict ${right ? "is-right" : ""}`} role="status">
          <span>{right ? "Good call! Now prove it with the experiment." : `Not quite. ${hint}`}</span>
          {view?.predictionXp ? <span className="lab-xp">+{view.predictionXp} XP</span> : null}
        </p>
      ) : (
        <p className="lab-card__hint">Watch the scene, then pick one. You earn XP for guessing, and a bonus if you are right.</p>
      )}
    </section>
  );
}

export const PredictionCard = defineComponent({
  name: "PredictionCard",
  description:
    "Asks the student to guess before they experiment. options: 2 to 4 short answers. correct: position " +
    "of the right option, counting from 0. answer: bind to a $variable declared as null; it becomes the " +
    "chosen position, so `$guess != null` tells that the student has guessed. hint: one short sentence shown " +
    "after a wrong guess, saying which control to try and what to watch; it must never give the answer away.",
  props: predictionProps,
  component: PredictionCardView,
});

const challengeProps = z.object({
  text: z.string(),
  meter: z.union([Meter.ref, Readout.ref]),
  target: z.number(),
  tolerance: z.number().min(0),
  hint: z.string().optional(),
});

function ChallengeView({ props }: { props: z.infer<typeof challengeProps> }) {
  const { report, view } = useMission();
  // A Meter is measured from the simulation; a Readout already carries its number.
  const watched = (props.meter?.props ?? {}) as { body?: string; quantity?: QuantityName; unit?: string; value?: number };
  const quantity = watched.quantity ?? "time";
  const measured = useMeasurement(watched.body ?? "", quantity);
  const value = props.meter?.typeName === "Readout" ? (watched.value ?? null) : measured;
  const locked = view?.steps.challenge.state === "locked";
  const revealed = view?.revealed === true;
  const inRange = value !== null && Math.abs(value - props.target) <= props.tolerance;
  // Once solved it stays solved, even if the value drifts away again. A locked challenge cannot be solved.
  const [solved, setSolved] = useState(false);
  if (inRange && !solved && !locked && !revealed) setSolved(true);
  useEffect(() => {
    if (solved) report({ type: "challengeSolved" });
  }, [solved, report]);
  const unit = watched.unit ?? (props.meter?.typeName === "Readout" ? "" : QUANTITIES[quantity]?.unit) ?? "";

  if (locked) {
    return (
      <section className="lab-card lab-challenge is-locked">
        <span className="lab-card__kicker">
          <b>3</b> Challenge · locked
        </span>
        <p className="lab-card__text">{view?.steps.challenge.note}</p>
      </section>
    );
  }

  // How near the watched value is to the goal, as a share of the goal itself.
  const closeness = solved ? 1 : value === null ? 0 : Math.max(0, 1 - Math.abs(value - props.target) / (Math.abs(props.target) || 1));
  return (
    <section className={`lab-card lab-challenge ${solved ? "is-solved" : ""}`}>
      <span className="lab-card__kicker">
        <b>3</b> {solved ? "Challenge solved" : "Challenge"}
        {solved && view ? <Stars earned={view.stars} /> : null}
      </span>
      <p className="lab-card__text">{props.text}</p>
      <div className="lab-challenge__numbers">
        <span className="lab-challenge__number">
          <small>Goal</small>
          {formatValue(props.target ?? null, unit)} {unit}
        </span>
        <span className="lab-challenge__number">
          <small>Now</small>
          {formatValue(value, unit)} {unit}
        </span>
        {view ? (
          <span className="lab-challenge__number">
            <small>Moves</small>
            {view.moves}
          </span>
        ) : null}
      </div>
      <div className="lab-progress" role="progressbar" aria-label="How close you are to the goal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(closeness * 100)}>
        <span style={{ width: `${closeness * 100}%` }} />
      </div>
      {solved ? (
        <p className="lab-challenge__status" role="status">
          <span>You hit the goal{view ? ` in ${view.moves} ${view.moves === 1 ? "move" : "moves"}` : ""}.</span>
          {view?.challengeXp ? <span className="lab-xp">+{view.challengeXp} XP</span> : null}
        </p>
      ) : revealed ? (
        <p className="lab-card__hint">The answer is unlocked below. Replay the mission to solve this one and earn its stars.</p>
      ) : (
        <>
          <p className="lab-challenge__feedback" role="status">
            {goalFeedback(value, props.target, props.tolerance, unit)}
          </p>
          {view?.hintUsed ? <p className="lab-challenge__hint">Hint: {props.hint || view.challengeHint}</p> : null}
          <p className="lab-card__hint">
            Get within {props.tolerance} of the goal. {view?.starRule}
          </p>
          {view ? (
            <div className="lab-challenge__help">
              {view.hintUsed ? null : (
                <button type="button" className="lab-help" onClick={() => report({ type: "hintUsed" })}>
                  Need a hint? ({view.hintCost})
                </button>
              )}
              {view.canReveal ? (
                <button type="button" className="lab-help" onClick={() => report({ type: "answerRevealed" })}>
                  Stuck? Show me the answer (no stars)
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

export const Challenge = defineComponent({
  name: "Challenge",
  description:
    "A goal the student reaches by changing the sliders. meter: the Meter (or, under a Curve, the Readout) " +
    "to watch; reference its statement. It shows success, and stays solved, once that value is within " +
    "`tolerance` of `target`. hint: one short sentence the student can ask for, naming which control to try.",
  props: challengeProps,
  component: ChallengeView,
});

const takeawayProps = z.object({
  text: z.string(),
  show: z.boolean().default(true),
});

function TakeawayView({ props }: { props: z.infer<typeof takeawayProps> }) {
  const { view } = useMission();
  // In a mission the answer is the last step; on its own it follows `show`.
  const locked = view ? view.steps.learn.state === "locked" : props.show === false;
  return (
    <section className={`lab-card lab-takeaway ${locked ? "is-locked" : ""}`}>
      <span className="lab-card__kicker">
        <b>4</b> {locked ? "Learn · locked" : "What you learned"}
      </span>
      <p className="lab-card__text">{locked ? (view?.steps.learn.note ?? "Make your prediction to unlock the answer.") : props.text}</p>
    </section>
  );
}

export const Takeaway = defineComponent({
  name: "Takeaway",
  description:
    "The short answer to the student's question, in one to three sentences. Keep it hidden until the " +
    "student has predicted by passing `$guess != null` as `show`.",
  props: takeawayProps,
  component: TakeawayView,
});
