import { GatewayError, type ChatModelClient, type ModelMessage } from "./ChatModelClient";

interface UpstreamError {
  message?: unknown;
  type?: unknown;
  code?: unknown;
}

/** OpenAI-compatible streaming chat completions against the OpenUI Gateway. */
export class OpenUIGatewayClient implements ChatModelClient {
  constructor(
    private readonly options: { apiKey: string; baseUrl: string; model: string },
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async *streamText(messages: ModelMessage[], signal: AbortSignal): AsyncIterable<string> {
    const response = await this.request(messages, signal);
    if (!response.ok || !response.body) {
      const body = await response.text().catch(() => "");
      throw this.upstreamError(response.status, parseJson(body)?.error);
    }
    for await (const data of sseData(response.body)) {
      if (data === "[DONE]") return;
      const chunk = parseJson(data);
      // The Gateway refuses a streaming request inside the stream.
      if (chunk?.error) throw this.upstreamError(undefined, chunk.error);
      const text = chunk?.choices?.[0]?.delta?.content;
      if (typeof text === "string" && text) yield text;
    }
  }

  private async request(messages: ModelMessage[], signal: AbortSignal): Promise<Response> {
    try {
      return await this.fetchFn(`${this.options.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.options.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ model: this.options.model, messages, stream: true }),
        signal,
      });
    } catch (error) {
      if (signal.aborted) throw error;
      console.error("[gateway] request failed before a response arrived");
      throw new GatewayError("gateway_unreachable");
    }
  }

  /** Logs the Gateway's own explanation for the owner; the browser gets only the category. */
  private upstreamError(httpStatus: number | undefined, error: UpstreamError | undefined): GatewayError {
    const status = httpStatus ?? (typeof error?.code === "number" ? error.code : undefined);
    const type = typeof error?.type === "string" ? error.type : undefined;
    const message = typeof error?.message === "string" ? this.redact(error.message) : "(no message)";
    console.error(`[gateway] upstream error status=${status ?? "?"} type=${type ?? "?"}: ${message}`);
    return GatewayError.fromUpstream(status, type);
  }

  private redact(text: string): string {
    return text
      .split(this.options.apiKey)
      .join("[key]")
      .replace(/\b[sp]k-[\w-]+/g, "[key]")
      .slice(0, 500);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- untrusted upstream JSON, read defensively
function parseJson(text: string): any {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Yields the payload of each `data:` line; cancels the upstream read when the consumer stops. */
async function* sseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (line.startsWith("data:")) yield line.slice(5).trim();
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
