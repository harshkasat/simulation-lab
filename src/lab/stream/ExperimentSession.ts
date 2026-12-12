import { mergeStatements } from "@openuidev/lang-core";
import { AnswerError, type AnswerSource, type ChatMessage } from "./AnswerSource";

/**
 * One experiment and the conversation that built it, whichever source answers each turn. A first question streams a whole program;
 * a follow-up streams a patch (only the changed statements) that is merged into the program once
 * it is complete, so the running experiment is untouched until then.
 */
export class ExperimentSession {
  private history: ChatMessage[] = [];
  private current = "";

  /** onProgram is called with the program to show whenever it changes. */
  constructor(private readonly onProgram: (program: string) => void) {}

  get program(): string {
    return this.current;
  }

  /** Ask a new question: the answer replaces the experiment and is shown while it streams. */
  async ask(source: AnswerSource, question: string, signal: AbortSignal): Promise<void> {
    const messages: ChatMessage[] = [{ role: "user", content: question }];
    this.history = [];
    this.show("");
    let answer = "";
    for await (const piece of source.answer(messages, signal)) {
      answer += piece;
      this.show(answer);
    }
    if (signal.aborted) return;
    if (!answer.trim()) throw new AnswerError("The answer came back empty. Try again.");
    this.history = [...messages, { role: "assistant", content: answer }];
  }

  /**
   * Ask for a change to the current experiment. The source may differ from the one that built it:
   * a recorded example can be followed up by a live model, which is sent the recording as history.
   */
  async followUp(source: AnswerSource, question: string, signal: AbortSignal): Promise<void> {
    const messages: ChatMessage[] = [...this.history, { role: "user", content: question }];
    let patch = "";
    for await (const piece of source.answer(messages, signal)) patch += piece;
    if (signal.aborted) return;
    // mergeStatements gives "" when nothing in the patch parses: keep the experiment as it is.
    const merged = mergeStatements(this.current, patch);
    if (!merged.trim()) throw new AnswerError("The change could not be applied to this experiment. Try asking it another way.");
    this.show(merged);
    // The server folds patches into the program itself, so the history carries the merged program.
    this.history = [...messages, { role: "assistant", content: merged }];
  }

  private show(program: string): void {
    this.current = program;
    this.onProgram(program);
  }
}
