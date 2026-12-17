"use client";

import { defineComponent, useIsStreaming, type ComponentRenderProps } from "@openuidev/react-lang";
import { useEffect, useState } from "react";
import { z } from "zod";
import { LabBench } from "../measure/LabBench";
import { BenchProvider } from "./bench";
import { Slider, Toggle } from "./controls";
import { Meter } from "./instruments";
import { Challenge, PredictionCard, Takeaway } from "./lesson";
import { useMission } from "./mission";
import { Curve, Graph, Readout } from "./plots";
import { ReactionTest } from "./ReactionTest";
import { Choice } from "./Choice";
import { Spread } from "./Spread";
import { World } from "./World";

const experimentProps = z.object({
  title: z.string(),
  sections: z.array(
    z.union([
      World.ref,
      Curve.ref,
      ReactionTest.ref,
      Spread.ref,
      Graph.ref,
      Slider.ref,
      Toggle.ref,
      Choice.ref,
      Meter.ref,
      Readout.ref,
      PredictionCard.ref,
      Challenge.ref,
      Takeaway.ref,
    ]),
  ),
  note: z.string().optional(),
});

function ExperimentView({ props, renderNode }: ComponentRenderProps<z.infer<typeof experimentProps>>) {
  const [bench] = useState(() => new LabBench());
  const isStreaming = useIsStreaming();
  const sections = props.sections ?? [];
  const of = (...names: string[]) => sections.filter((section) => names.includes(section?.typeName));
  // The picture of the experiment is the hero, with its instruments under it.
  const stage = of("World", "Curve", "ReactionTest", "Spread", "Graph");
  const controls = of("Slider", "Toggle", "Choice");
  const { report, view } = useMission();
  const experiment = view?.steps.experiment;

  // Once the whole answer is here, tell the listener which steps this mission has and what its
  // controls and meters are called (the meter the challenge watches first), so hints can name them.
  const labelsOf = (parts: typeof sections) => parts.map((part) => String((part?.props as { label?: unknown } | undefined)?.label ?? "")).filter(Boolean);
  const challenge = of("Challenge")[0];
  const watched = (challenge?.props as { meter?: { props?: { label?: unknown } } } | undefined)?.meter?.props?.label;
  const meterLabels = [...new Set([...(typeof watched === "string" ? [watched] : []), ...labelsOf(of("Meter", "Readout"))])];
  const shape = JSON.stringify({ prediction: of("PredictionCard").length > 0, challenge: Boolean(challenge), controls: labelsOf(controls), meters: meterLabels });
  useEffect(() => {
    if (!isStreaming) report({ type: "missionReady", ...JSON.parse(shape) });
  }, [isStreaming, shape, report]);
  /** A quest card, or the space kept for it while the answer is still arriving (so nothing jumps). */
  const slot = (name: string, waiting: string) => {
    const parts = of(name);
    if (parts.length > 0) return renderNode(parts);
    return isStreaming ? <div className="lab-skeleton">{waiting}</div> : null;
  };
  return (
    <BenchProvider value={bench}>
      <article className="lab-experiment">
        <h2 className="lab-experiment__title">{props.title}</h2>
        {props.note ? (
          <p className="lab-experiment__note">
            <strong>Heads up.</strong> {props.note}
          </p>
        ) : null}
        <div className="lab-experiment__body">
          <div className="lab-experiment__stage">
            {stage.length > 0 ? renderNode(stage) : <div className="lab-world__placeholder">Setting up the lab…</div>}
            <div className="lab-experiment__meters">{renderNode(of("Meter", "Readout"))}</div>
          </div>
          <div className="lab-experiment__quest">
            {slot("PredictionCard", "Writing your prediction question…")}
            {controls.length > 0 ? (
              <section className={`lab-card lab-controls ${experiment?.state === "locked" ? "is-locked" : ""}`}>
                <span className="lab-card__kicker">
                  <b>2</b> {experiment?.state === "locked" ? "Experiment · locked" : "Experiment"}
                </span>
                {experiment?.state === "locked" ? <p className="lab-card__text">{experiment.note}</p> : null}
                {experiment?.state === "current" ? <p className="lab-card__hint">Change something, then watch what happens for a few seconds.</p> : null}
                {renderNode(controls)}
              </section>
            ) : isStreaming ? (
              <div className="lab-skeleton">Wiring up the sliders…</div>
            ) : null}
            {slot("Challenge", "Setting your challenge…")}
            {slot("Takeaway", "Sealing the answer…")}
          </div>
        </div>
      </article>
    </BenchProvider>
  );
}

export const Experiment = defineComponent({
  name: "Experiment",
  description:
    "The whole answer: a titled experiment the student can poke. sections, in order: one World (or, for a " +
    "maths or money question, one Curve; for reflexes, reaction time or attention, one ReactionTest), an optional Graph, then the Sliders that change it, the Meters " +
    "that measure it, a PredictionCard, a Challenge and a Takeaway. note: leave it out, except when the " +
    "question cannot be simulated with these parts; then it is the one sentence that says so and says " +
    "what this nearest experiment shows instead.",
  props: experimentProps,
  component: ExperimentView,
});
