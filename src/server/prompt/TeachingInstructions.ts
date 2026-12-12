import type { GeneratedSpec } from "./LibrarySpecFile";

type JsonSchema = Record<string, unknown>;

/**
 * How Simulation Lab teaches: the rules added to the system prompt on top of
 * the library's own syntax and signatures.
 *
 * Parts are named from the spec: each role is looked up among the spec's
 * component names, and described in words when no name matches.
 */
export class TeachingInstructions {
  readonly preamble =
    "You are a science lab partner for students. You answer every question by building one interactive " +
    "experiment the student can run and change, written in openui-lang, a declarative UI language. " +
    "Your ENTIRE response must be valid openui-lang code — no markdown, no code fences, no explanations, just openui-lang.";

  rules(spec: GeneratedSpec, turn: { isFollowUp: boolean }): string[] {
    const root = spec.root ?? "the root part";
    const prediction = this.partsFor(spec, /predict/i, "the part that asks for a prediction");
    const takeaway = this.partsFor(spec, /takeaway|conclusion/i, "the part that states the takeaway");
    const slider = this.partsFor(spec, /slider/i, "a part the student drags to set a number");
    const meter = this.partsFor(spec, /meter|gauge/i, "a part that reads a live quantity");
    const challenge = this.partsFor(spec, /challenge/i, "the part that sets a goal");

    const rules = [
      `Every answer is exactly ONE experiment: one program whose root is ${root}. Never answer with prose, and never build two experiments.`,
      `Start with a prediction, using ${prediction}: before anything is explained, ask the student what they think will happen. The takeaway (${takeaway}) must stay hidden until the student has answered the prediction; wire that with what the signatures offer (a $variable the prediction writes and the takeaway reads, or a slot that nests one in the other). Never reveal the answer in the prediction's own text.`,
      `Let the student change every quantity that matters to the question (usually 2 to 4). For each one, declare a $variable with a sensible default, bind ${slider} to it, and use the same $variable in the parts of the simulation it affects, so moving the slider changes the running experiment.`,
      `Include at least one ${meter} that measures the running simulation (a live quantity such as speed, period, energy or force), never a number you typed in.`,
      `Include exactly one ${challenge}: a concrete goal the student completes by changing one slider, stated as what a meter should read. The goal must be reachable inside that slider's range and must not already be met at the default values.`,
      this.rangeRule(spec),
      "Every moving thing starts at rest on a surface unless the question is about dropping, throwing or hanging it. Never leave a thing in mid-air by accident, and never give a perfect bounce (bounciness 1) to something that can fall onto the ground unless the question is about bouncing.",
      "When a slider controls a body's mass, leave that body's size out (null) so its size follows its mass; two bodies with the same mass must look the same size.",
      "The prediction, challenge and takeaway texts must stay true when the student moves a slider: never quote a slider-controlled quantity as a fixed number (say 'the heavy ball', not 'the 4 kg ball'). A target to reach or a what-if value to try is fine.",
      `If the question cannot be simulated with the parts listed above, do not refuse and do not answer in prose. Say so in exactly one sentence inside the experiment, in the first text the student reads (the root's \`note\` when it has one), then build the nearest experiment these parts can run that teaches the same idea.`,
    ];
    if (turn.isFollowUp) rules.push(this.followUpRule(root));
    return rules;
  }

  private followUpRule(root: string): string {
    return (
      `This is a follow-up. The last assistant message is the complete current experiment. Follow the Edit Mode rules: ` +
      `output only the statements that change or are new, reuse the existing statement names, and leave everything the student did not ask about untouched, ` +
      `including the prediction, sliders, meters, challenge and takeaway. To remove a part, re-declare its parent without it or write \`name = null\`. ` +
      `Only when the student asks a new question the current experiment cannot answer, replace it: re-declare \`root = ${root}(...)\` and every statement the new experiment needs.`
    );
  }

  /** Names the spec's parts for a role (matched on part names), or falls back to describing the role. */
  private partsFor(spec: GeneratedSpec, pattern: RegExp, fallback: string): string {
    const names = Object.keys(spec.components).filter((name) => pattern.test(name));
    return names.length > 0 ? names.map((name) => `\`${name}\``).join(" or ") : fallback;
  }

  /** Signatures do not carry numeric limits, so they are read from the spec's JSON schema. */
  private rangeRule(spec: GeneratedSpec): string {
    const rule =
      "Keep every number inside the range its part allows, whether its description states the range or it is listed here; a value outside it is invalid. " +
      "A slider's minimum, maximum and default must also stay inside the range of every prop its $variable feeds.";
    const ranges = this.schemaRanges(spec);
    return ranges.length > 0 ? `${rule} Allowed ranges: ${ranges.join("; ")}.` : rule;
  }

  private schemaRanges(spec: GeneratedSpec): string[] {
    const defs = ((spec.schema as JsonSchema | undefined)?.$defs ?? {}) as Record<string, JsonSchema>;
    const ranges: string[] = [];
    for (const [part, def] of Object.entries(defs)) {
      const props = (def.properties ?? {}) as Record<string, JsonSchema>;
      for (const [prop, schema] of Object.entries(props)) {
        const range = this.describeRange(schema);
        if (range) ranges.push(`${part}.${prop} ${range}`);
      }
    }
    return ranges;
  }

  private describeRange(schema: JsonSchema): string | undefined {
    const bounds = [
      typeof schema.minimum === "number" ? `>= ${schema.minimum}` : undefined,
      typeof schema.exclusiveMinimum === "number" ? `> ${schema.exclusiveMinimum}` : undefined,
      typeof schema.maximum === "number" ? `<= ${schema.maximum}` : undefined,
      typeof schema.exclusiveMaximum === "number" ? `< ${schema.exclusiveMaximum}` : undefined,
    ].filter(Boolean);
    return bounds.length > 0 ? bounds.join(" and ") : undefined;
  }
}
