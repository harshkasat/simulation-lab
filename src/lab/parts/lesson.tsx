"use client";

import { defineComponent, reactive, useStateField } from "@openuidev/react-lang";
import { useState } from "react";
import { z } from "zod";
import { QUANTITIES, type QuantityName } from "../measure/quantities";
import { formatValue, useMeasurement } from "./bench";
import { Meter } from "./instruments";
import { Readout } from "./plots";

const predictionProps = z.object({
  question: z.string(),
  options: z.array(z.string()),
  correct: z.number().min(0).max(3),
  answer: reactive(z.number().nullable()),
});

function PredictionCardView({ props }: { props: z.infer<typeof predictionProps> }) {
  const field = useStateField("answer", props.answer);
  const chosen = typeof field.value === "number" ? field.value : null;
  return (
    <section className="lab-card lab-prediction">
      <span className="lab-card__kicker">Predict first</span>
      <p className="lab-card__text">{props.question}</p>
      <div className="lab-prediction__options">
        {(props.options ?? []).map((option, index) => {
          const state = chosen === null ? "" : index === props.correct ? "is-right" : index === chosen ? "is-wrong" : "is-dim";
          return (
            <button
              key={index}
              type="button"
              className={`lab-option ${state}`}
              disabled={chosen !== null}
              onClick={() => field.setValue(index)}
            >
              {option}
            </button>
          );
        })}
      </div>
      {chosen !== null ? (
        <p className="lab-prediction__verdict">
          {chosen === props.correct ? "Good call. Now check it with the experiment." : "Not quite. Use the experiment to see why."}
        </p>
      ) : null}
    </section>
  );
}

export const PredictionCard = defineComponent({
  name: "PredictionCard",
  description:
    "Asks the student to guess before they experiment. options: 2 to 4 short answers. correct: position " +
    "of the right option, counting from 0. answer: bind to a $variable declared as null; it becomes the " +
    "chosen position, so `$guess != null` tells that the student has guessed.",
  props: predictionProps,
  component: PredictionCardView,
});

const challengeProps = z.object({
  text: z.string(),
  meter: z.union([Meter.ref, Readout.ref]),
  target: z.number(),
  tolerance: z.number().min(0),
});

function ChallengeView({ props }: { props: z.infer<typeof challengeProps> }) {
  // A Meter is measured from the simulation; a Readout already carries its number.
  const watched = (props.meter?.props ?? {}) as { body?: string; quantity?: QuantityName; unit?: string; value?: number };
  const quantity = watched.quantity ?? "time";
  const measured = useMeasurement(watched.body ?? "", quantity);
  const value = props.meter?.typeName === "Readout" ? (watched.value ?? null) : measured;
  const inRange = value !== null && Math.abs(value - props.target) <= props.tolerance;
  // Once solved it stays solved, even if the value drifts away again.
  const [solved, setSolved] = useState(false);
  if (inRange && !solved) setSolved(true);
  const unit = watched.unit ?? (props.meter?.typeName === "Readout" ? "" : QUANTITIES[quantity]?.unit) ?? "";
  return (
    <section className={`lab-card lab-challenge ${solved ? "is-solved" : ""}`}>
      <span className="lab-card__kicker">{solved ? "Challenge solved" : "Challenge"}</span>
      <p className="lab-card__text">{props.text}</p>
      <p className="lab-challenge__status">
        Target {props.target} {unit} (within {props.tolerance}) · now{" "}
        <strong>
          {formatValue(value)} {unit}
        </strong>
      </p>
    </section>
  );
}

export const Challenge = defineComponent({
  name: "Challenge",
  description:
    "A goal the student reaches by changing the sliders. meter: the Meter (or, under a Curve, the Readout) " +
    "to watch; reference its statement. It shows success, and stays solved, once that value is within " +
    "`tolerance` of `target`.",
  props: challengeProps,
  component: ChallengeView,
});

const takeawayProps = z.object({
  text: z.string(),
  show: z.boolean().default(true),
});

function TakeawayView({ props }: { props: z.infer<typeof takeawayProps> }) {
  const shown = props.show !== false;
  return (
    <section className={`lab-card lab-takeaway ${shown ? "" : "is-locked"}`}>
      <span className="lab-card__kicker">Takeaway</span>
      <p className="lab-card__text">{shown ? props.text : "Make your prediction to unlock the takeaway."}</p>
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
