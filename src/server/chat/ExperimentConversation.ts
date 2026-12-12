import { mergeStatements } from "@openuidev/lang-core";
import type { ChatMessage } from "./ChatRequestParser";

/**
 * The conversation as the model should see it.
 *
 * In edit mode the model answers a follow-up with a patch, so the browser may
 * send earlier assistant turns as patches or as already-merged programs.
 * Folding every assistant turn into the program so far gives the same result
 * for both, and guarantees the last assistant turn is the complete experiment.
 */
export class ExperimentConversation {
  constructor(private readonly messages: ChatMessage[]) {}

  /** A follow-up is any request that already has an experiment to edit. */
  get isFollowUp(): boolean {
    return this.messages.some((message) => message.role === "assistant");
  }

  toModelMessages(): ChatMessage[] {
    let program = "";
    return this.messages.map((message) => {
      if (message.role !== "assistant") return message;
      // mergeStatements returns "" when nothing parses; keep the raw text then.
      program = mergeStatements(program, message.content) || message.content;
      return { role: "assistant", content: program };
    });
  }
}
