import { createLibrary } from "@openuidev/react-lang";
import { Slider, Toggle } from "../lab/parts/controls";
import { Experiment } from "../lab/parts/Experiment";
import { labFunctions } from "../lab/functions";
import { Meter } from "../lab/parts/instruments";
import { Challenge, PredictionCard, Takeaway } from "../lab/parts/lesson";
import { Curve, Graph, Readout } from "../lab/parts/plots";
import { ReactionTest } from "../lab/parts/ReactionTest";
import { Choice } from "../lab/parts/Choice";
import { Place, Road, Spread } from "../lab/parts/Spread";
import { thingParts } from "../lab/parts/things";
import { World } from "../lab/parts/World";

/**
 * The box of lab parts. Entry point for `openui generate src/lib/library.ts --spec`, which writes
 * both exports to `src/generated/spec.json`.
 */
export const library = createLibrary({
  id: "simulation-lab",
  root: "Experiment",
  components: [Experiment, World, ...thingParts, Slider, Toggle, Meter, Graph, Curve, Readout, PredictionCard, Challenge, Takeaway, ReactionTest, Spread, Place, Road, Choice],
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
      notes: ["For maths, money and geography questions (prices and profit, saving, populations): no World, the Curve is the picture."],
    },
    { name: "Lesson", components: ["PredictionCard", "Challenge", "Takeaway"] },
    {
      name: "Mind experiments",
      components: ["ReactionTest"],
      notes: [
        "Reflexes, reaction time, attention, distraction, multitasking, phones and driving: one ReactionTest instead of a World, with a Toggle for its distraction.",
        "Its Meters use body = the ReactionTest's id and quantity reactionTime, averageReaction or reactionRounds.",
      ],
    },
    {
      name: "Spreading over a map",
      components: ["Spread", "Place", "Road", "Choice"],
      notes: [
        "How news, rumours, inventions, songs or languages spread or travelled between places (history, geography): one Spread instead of a World, with Places and Roads, and a Choice (or Slider) for its speed.",
        "Its Meters use body = the Spread's id and quantity reached, spreadTime, allReached or reachedByDeadline.",
        "Keep it cheerful and fit for children: festivals, a new king or queen, inventions, songs, recipes. Never war, disease or death.",
      ],
    },
  ],
});

export { promptOptions } from "./prompt-options";
