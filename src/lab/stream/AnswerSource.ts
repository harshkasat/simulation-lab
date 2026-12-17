import { closest, recordings } from "../recordings";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/**
 * Where answers come from. Every source gives the same thing: the OpenUI Lang of the answer,
 * arriving piece by piece, so the page renders a recording exactly as it renders a live model.
 */
export interface AnswerSource {
  /** True when a model writes the answers; false when recordings are replayed. */
  readonly live: boolean;
  answer(messages: ChatMessage[], signal: AbortSignal): AsyncIterable<string>;
}

/** An answer that could not be given, with a message fit to show a student. */
export class AnswerError extends Error {
  constructor(
    message: string,
    /** False when asking the same thing again cannot work (the question itself is the problem). */
    readonly canRetry = true,
  ) {
    super(message);
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Plays recorded answers line by line, with small delays, as if a model were writing them. */
export class ReplaySource implements AnswerSource {
  readonly live = false;

  /** program: a whole program to play for the first question (a shared lab) instead of the closest recording. */
  constructor(
    private readonly lineDelayMs = 140,
    private readonly program?: string,
  ) {}

  async *answer(messages: ChatMessage[], signal: AbortSignal): AsyncIterable<string> {
    for (const line of this.recordedAnswer(messages).split("\n")) {
      await wait(this.lineDelayMs);
      if (signal.aborted) return;
      yield line + "\n";
    }
  }

  /** A whole program for a first question; a patch for a follow-up on a recorded experiment. */
  private recordedAnswer(messages: ChatMessage[]): string {
    const asked = messages.filter((message) => message.role === "user").map((message) => message.content);
    const recording = closest(asked[0] ?? "", recordings);
    if (asked.length <= 1) {
      if (this.program !== undefined) return this.program;
      if (recording) return recording.program;
      throw new AnswerError(
        "This demo is in replay mode: no model is connected, so it can only play its recorded experiments, " +
          "and none of them matches that question. Try one of the examples.",
        false,
      );
    }
    const followUp = closest(asked[asked.length - 1], recording?.followUps ?? []);
    if (followUp) return followUp.patch;
    throw new AnswerError(
      "This demo is in replay mode: no model is connected, and there is no recorded answer to that follow-up. " +
        "Try one of the suggested follow-ups.",
      false,
    );
  }
}

/** What the chat route's error codes mean for a student, and whether asking again can help. */
const LIVE_PROBLEMS: Record<string, { message: string; canRetry: boolean }> = {
  not_configured: { message: "No model is connected to this site right now. Try one of the example questions.", canRetry: false },
  rate_limited: { message: "That was a lot of questions in a short time. Wait a moment, then try again.", canRetry: true },
  invalid_request: { message: "That question could not be sent. Type it again.", canRetry: false },
  too_many_messages: { message: "This experiment has had a lot of follow-ups. Ask your question as a new experiment.", canRetry: false },
  message_too_long: { message: "That question is too long. Ask it in a sentence or two.", canRetry: false },
  spec_unavailable: { message: "The lab's parts list is not ready on the server. Try again in a moment.", canRetry: true },
  prompt_failed: { message: "The lab's parts list is not ready on the server. Try again in a moment.", canRetry: true },
  gateway_auth: { message: "The model rejected this site's key, so it cannot answer until the site owner fixes it.", canRetry: false },
  gateway_limit: { message: "The model has reached its usage limit for now. Try again later, or try an example question.", canRetry: true },
  gateway_unreachable: { message: "The model could not be reached. Check your connection and try again.", canRetry: true },
  gateway_timeout: { message: "The model took too long to answer. Try again.", canRetry: true },
  gateway_error: { message: "The model failed to answer. Try again.", canRetry: true },
};

/** Streams answers from the app's model endpoint: POST /api/chat with { messages }, text back. */
export class LiveSource implements AnswerSource {
  readonly live = true;

  /** baseUrl is empty in the browser (same site); tests point it at a local server. */
  constructor(private readonly baseUrl = "") {}

  async *answer(messages: ChatMessage[], signal: AbortSignal): AsyncIterable<string> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages }),
        signal,
      });
    } catch {
      if (signal.aborted) return;
      throw new AnswerError("The server could not be reached. Check your connection and try again.");
    }
    if (!response.ok || !response.body) throw await this.problem(response);

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    for (;;) {
      let piece: ReadableStreamReadResult<string>;
      try {
        piece = await reader.read();
      } catch {
        if (signal.aborted) return;
        throw new AnswerError("The answer was cut off part-way. Try again.");
      }
      if (piece.done) return;
      yield piece.value;
    }
  }

  /** The route answers errors as { error: { code, message } }; map the code to student words. */
  private async problem(response: Response): Promise<AnswerError> {
    const body: unknown = await response.json().catch(() => null);
    const code = (body as { error?: { code?: unknown } } | null)?.error?.code;
    const known = typeof code === "string" ? LIVE_PROBLEMS[code] : undefined;
    if (!known) return new AnswerError(`The model could not answer (error ${response.status}). Try again.`);
    const seconds = Number(response.headers.get("retry-after"));
    const message = code === "rate_limited" && seconds > 0 ? `${known.message} (About ${seconds} s.)` : known.message;
    return new AnswerError(message, known.canRetry);
  }
}

/** Live when GET /api/status says { live: true }; otherwise (or when it is missing) replay. */
export async function connectSource(): Promise<AnswerSource> {
  try {
    const response = await fetch("/api/status");
    const status: unknown = response.ok ? await response.json() : null;
    if (status && typeof status === "object" && "live" in status && status.live === true) return new LiveSource();
  } catch {
    // No status endpoint or no network: replay still works.
  }
  return new ReplaySource();
}
