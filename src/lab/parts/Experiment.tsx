"use client";

import { defineComponent, type ComponentRenderProps } from "@openuidev/react-lang";
import { useState } from "react";
import { z } from "zod";
import { LabBench } from "../measure/LabBench";
import { BenchProvider } from "./bench";
import { Slider, Toggle } from "./controls";
import { Meter } from "./instruments";
import { Challenge, PredictionCard, Takeaway } from "./lesson";
import { Curve, Graph, Readout } from "./plots";
import { World } from "./World";

const experimentProps = z.object({
  title: z.string(),
  sections: z.array(
    z.union([
      World.ref,
      Curve.ref,
      Graph.ref,
      Slider.ref,
      Toggle.ref,
      Meter.ref,
      Readout.ref,
      PredictionCard.ref,
      Challenge.ref,
      Takeaway.ref,
    ]),
  ),
  note: z.string().optional(),
});

/** The parts that go in the big left column: the picture of the experiment. */
const STAGE_PARTS = ["World", "Curve", "Graph"];

function ExperimentView({ props, renderNode }: ComponentRenderProps<z.infer<typeof experimentProps>>) {
  const [bench] = useState(() => new LabBench());
  const sections = props.sections ?? [];
  // The world (or curve) is the visual centre; everything else keeps its order in the side panel.
  const isStage = (section: (typeof sections)[number]) => STAGE_PARTS.includes(section?.typeName);
  const stage = sections.filter(isStage);
  return (
    <BenchProvider value={bench}>
      <article className="lab-experiment">
        <h2 className="lab-experiment__title">{props.title}</h2>
        {props.note ? <p className="lab-experiment__note">{props.note}</p> : null}
        <div className="lab-experiment__body">
          <div className="lab-experiment__stage">
            {stage.length > 0 ? renderNode(stage) : <div className="lab-world__placeholder">Setting up the lab…</div>}
          </div>
          <div className="lab-experiment__panel">{renderNode(sections.filter((section) => !isStage(section)))}</div>
        </div>
      </article>
    </BenchProvider>
  );
}

export const Experiment = defineComponent({
  name: "Experiment",
  description:
    "The whole answer: a titled experiment the student can poke. sections, in order: one World (or, for a " +
    "maths or money question, one Curve), an optional Graph, then the Sliders that change it, the Meters " +
    "that measure it, a PredictionCard, a Challenge and a Takeaway. note: leave it out, except when the " +
    "question cannot be simulated with these parts; then it is the one sentence that says so and says " +
    "what this nearest experiment shows instead.",
  props: experimentProps,
  component: ExperimentView,
});
