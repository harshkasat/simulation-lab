import { GatewayError, type ChatModelClient } from "../gateway/ChatModelClient";
import { LibrarySpecFile, SpecUnavailableError } from "../prompt/LibrarySpecFile";
import { SystemPromptBuilder } from "../prompt/SystemPromptBuilder";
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
      conversation = new ExperimentConversation(this.deps.requestParser.parse(await readJson(request)));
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

    return new Response(this.textStream(first.value, deltas, clientGone), {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store, no-transform",
        "x-accel-buffering": "no",
      },
    });
  }

  /** One enqueue per model delta, so chunks leave as they arrive. A failure mid-stream errors the stream. */
  private textStream(first: string, deltas: AsyncIterator<string>, clientGone: AbortController) {
    const encoder = new TextEncoder();
    return new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(first));
      },
      async pull(controller) {
        try {
          const next = await deltas.next();
          if (clientGone.signal.aborted) return;
          if (next.done) controller.close();
          else controller.enqueue(encoder.encode(next.value));
        } catch (error) {
          if (!clientGone.signal.aborted) controller.error(error);
        }
      },
      // The browser went away: abort the upstream request and stop reading it.
      async cancel() {
        clientGone.abort();
        await deltas.return?.().catch(() => undefined);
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
