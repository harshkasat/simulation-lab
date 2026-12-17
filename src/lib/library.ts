import { createLibrary } from "@openuidev/react-lang";
import { Slider, Toggle } from "../lab/parts/controls";
import { Experiment } from "../lab/parts/Experiment";
import { labFunctions } from "../lab/functions";
import { Meter } from "../lab/parts/instruments";
import { Challenge, PredictionCard, Takeaway } from "../lab/parts/lesson";
import { Curve, Graph, Readout } from "../lab/parts/plots";
import { thingParts } from "../lab/parts/things";
import { World } from "../lab/parts/World";

/**
 * The box of lab parts. Entry point for `openui generate src/lib/library.ts --spec`, which writes
 * both exports to `src/generated/spec.json`.
 */
export const library = createLibrary({
  id: "simulation-lab",
  root: "Experiment",
  components: [Experiment, World, ...thingParts, Slider, Toggle, Meter, Graph, Curve, Readout, PredictionCard, Challenge, Takeaway],
  functions: labFunctions,
  componentGroups: [
    { name: "Layout", components: ["Experiment"] },
    {
      name: "World and things",
      components: ["World", "Ball", "Block", "Rocket", "Planet", "Satellite", "Ground", "Ramp", "Wall", "Rope", "Spring"],
      notes: [
        "Things only work inside a World's `things` list.",
        "Orbits, satellites, moons, escape speed and staying in space: a World with one Planet and a Satellite, nothing else.",
      ],
    },
    { name: "Controls", components: ["Slider", "Toggle"] },
    { name: "Instruments", components: ["Meter", "Graph"] },
    {
      name: "Formula curves",
      components: ["Curve", "Readout"],
      notes: ["For maths and money questions: no World, the Curve is the picture."],
    },
    { name: "Lesson", components: ["PredictionCard", "Challenge", "Takeaway"] },
  ],
});

export { promptOptions } from "./prompt-options";
