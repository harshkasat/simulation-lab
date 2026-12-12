import { generateSystemPrompt } from "@openuidev/lang-core";
import type { GeneratedSpec } from "./LibrarySpecFile";
import { TeachingInstructions } from "./TeachingInstructions";

/**
 * Builds the full system prompt locally from the library spec.
 *
 * Not `cloud: true`: the Gateway's managed prompt ignores `editMode` and
 * `bindings`, and follow-ups need edit mode. `inlineMode` stays off because
 * the route's contract is a stream of pure OpenUI Lang (no fences, no prose).
 */
export class SystemPromptBuilder {
  constructor(private readonly teaching: TeachingInstructions = new TeachingInstructions()) {}

  build(spec: GeneratedSpec, turn: { isFollowUp: boolean }): string {
    const { promptOptions: libraryOptions, ...library } = spec;
    return generateSystemPrompt({
      library,
      promptOptions: {
        preamble: this.teaching.preamble,
        ...libraryOptions,
        bindings: true, // sliders bind to $variables
        editMode: turn.isFollowUp, // follow-ups answer with a patch
        inlineMode: false,
        additionalRules: [...(libraryOptions?.additionalRules ?? []), ...this.teaching.rules(spec, turn)],
      },
    });
  }
}
