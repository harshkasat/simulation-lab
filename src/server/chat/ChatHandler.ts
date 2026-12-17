import { STREAM_ERROR_MARK } from "../../lab/stream/AnswerSource";
import { GatewayError, type ChatModelClient } from "../gateway/ChatModelClient";
import { LibrarySpecFile, SpecUnavailableError } from "../prompt/LibrarySpecFile";
import { SystemPromptBuilder } from "../prompt/SystemPromptBuilder";
import { SafetyGate, type SafetyRefusal } from "../safety/SafetyGate";
import { ChatRequestError, ChatRequestParser } from "./ChatRequestParser";
import { ExperimentConversation } from "./ExperimentConversation";
import { RateLimiter } from "./RateLimiter";

export interface ChatHandlerDeps {
  /** Undefined when no key is configured: the route then answers "not configured". */
  client: ChatModelClient | undefined;
  specFile: LibrarySpecFile;
  promptBuilder: SystemPromptBuilder;
  requestParser: ChatRequestParser;
  rateLimiter: RateLimiter;
  safetyGate: SafetyGate;
  upstreamTimeoutMs: number;
}


/** POST /api/chat: guard, build the prompt, stream the model's OpenUI Lang back as plain text. */
export class ChatHandler {
  constructor(private readonly deps: ChatHandlerDeps) {}

  async handle(request: Request): Promise<Response> {
    const { client } = this.deps;
    if (!client) return errorResponse(503, "not_configured", "The live model is not configured.");

    const limit = this.deps.rateLimiter.take(clientIp(request));
    if (!limit.allowed) {
      return errorResponse(429, "rate_limited", "Too many questions. Wait a moment and try again.", {
        "retry-after": String(limit.retryAfterSeconds),
      });
    }

    let conversation: ExperimentConversation;
    let systemPrompt: string;
    try {
      const messages = this.deps.requestParser.parse(await readJson(request));
      // Before any model call: a refused question costs no credits.
      const refusal = this.deps.safetyGate.checkConversation(messages);
      if (refusal) return refusalResponse(refusal);
      conversation = new ExperimentConversation(messages);
      systemPrompt = this.deps.promptBuilder.build(await this.deps.specFile.load(), {
        isFollowUp: conversation.isFollowUp,
      });
    } catch (error) {
      if (error instanceof ChatRequestError) return errorResponse(400, error.code, error.message);
      console.error("[chat] cannot build the system prompt:", error instanceof Error ? error.message : error);
      const code = error instanceof SpecUnavailableError ? "spec_unavailable" : "prompt_failed";
      return errorResponse(503, code, "The lab's parts list is not ready.");
    }

    const clientGone = new AbortController();
    const timeout = AbortSignal.timeout(this.deps.upstreamTimeoutMs);
    const signal = AbortSignal.any([request.signal, clientGone.signal, timeout]);
    const deltas = client
      .streamText([{ role: "system", content: systemPrompt }, ...conversation.toModelMessages()], signal)
      [Symbol.asyncIterator]();

    // Wait for the first delta before committing to 200: the Gateway refuses a
    // streaming request inside the stream, and that should reach the browser as an error status.
    let first: IteratorResult<string>;
    try {
      first = await deltas.next();
    } catch (error) {
      return this.upstreamFailure(error, timeout);
    }
    if (first.done) return errorResponse(502, "gateway_error", "The live model sent an empty answer.");

    return new Response(this.textStream(first.value, deltas, clientGone, this.deps.safetyGate), {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store, no-transform",
        "x-accel-buffering": "no",
      },
    });
  }

  /**
   * Forwards the answer one complete line at a time, each checked by the safety gate before it leaves.
   * A line that fails ends the answer with the refusal trailer; a failure mid-stream errors the stream.
   */
  private textStream(first: string, deltas: AsyncIterator<string>, clientGone: AbortController, gate: SafetyGate) {
    const encoder = new TextEncoder();
    let pending = first;
    let stopped = false;
    const stop = async () => {
      clientGone.abort();
      await deltas.return?.().catch(() => undefined);
    };
    /** Enqueues the complete lines in `pending` (all of it when `final`); false when a line was refused. */
    const release = (controller: ReadableStreamDefaultController<Uint8Array>, final: boolean): boolean => {
      const cut = final ? pending.length : pending.lastIndexOf("\n") + 1;
      if (cut === 0) return true;
      const ready = pending.slice(0, cut);
      pending = pending.slice(cut);
      const verdict = gate.checkProgram(ready);
      if (!verdict.safe) {
        console.warn(`[chat] the output check stopped an answer (${verdict.category})`);
        controller.enqueue(encoder.encode(STREAM_ERROR_MARK + JSON.stringify(refusalBody(gate.stoppedAnswer()))));
        controller.close();
        stopped = true;
        return false;
      }
      controller.enqueue(encoder.encode(ready));
      return true;
    };
    return new ReadableStream<Uint8Array>({
      async start(controller) {
        if (!release(controller, false)) await stop();
      },
      // Reads until a line is ready, so a pull never returns empty-handed (the stream would stall).
      async pull(controller) {
        if (stopped) return;
        try {
          for (;;) {
            const next = await deltas.next();
            if (clientGone.signal.aborted) return;
            if (next.done) {
              if (release(controller, true)) controller.close();
              return;
            }
            pending += next.value;
            // pending holds no complete line before this delta, so a new newline means one is ready.
            if (next.value.includes("\n")) {
              if (!release(controller, false)) await stop();
              return;
            }
          }
        } catch (error) {
          if (!clientGone.signal.aborted) controller.error(error);
        }
      },
      // The browser went away: abort the upstream request and stop reading it.
      async cancel() {
        await stop();
      },
    });
  }

  private upstreamFailure(error: unknown, timeout: AbortSignal): Response {
    if (error instanceof GatewayError) return errorResponse(error.httpStatus, error.code, error.message);
    if (timeout.aborted) return errorResponse(504, "gateway_timeout", "The live model took too long to answer.");
    if (error instanceof Error && error.name === "AbortError") return new Response(null, { status: 499 });
    console.error("[chat] unexpected upstream failure:", error instanceof Error ? error.name : typeof error);
    return errorResponse(502, "gateway_error", "The live model failed to answer.");
  }
}

function refusalBody({ code, message, suggestions }: SafetyRefusal) {
  return { error: { code, message, suggestions } };
}

function refusalResponse(refusal: SafetyRefusal): Response {
  return Response.json(refusalBody(refusal), { status: refusal.status, headers: { "cache-control": "no-store" } });
}

function errorResponse(status: number, code: string, message: string, headers?: Record<string, string>): Response {
  return Response.json({ error: { code, message } }, { status, headers: { "cache-control": "no-store", ...headers } });
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ChatRequestError("invalid_request", "Body must be JSON.");
  }
}

/**
 * ponytail: trusts the proxy's x-forwarded-for (set by Vercel and most hosts);
 * a client talking to the server directly can spoof it. Without the header
 * every caller shares one bucket.
 */
function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
}
