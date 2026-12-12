export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export class ChatRequestError extends Error {
  constructor(
    readonly code: "invalid_request" | "too_many_messages" | "message_too_long",
    message: string,
  ) {
    super(message);
  }
}

/** Validates the untrusted request body and enforces the public-demo caps. */
export class ChatRequestParser {
  constructor(
    private readonly maxMessages: number,
    private readonly maxMessageChars: number,
  ) {}

  parse(body: unknown): ChatMessage[] {
    const messages = (body as { messages?: unknown } | null)?.messages;
    if (!Array.isArray(messages) || messages.length === 0) {
      throw new ChatRequestError("invalid_request", "Body must be { messages: [...] } with at least one message.");
    }
    if (messages.length > this.maxMessages) {
      throw new ChatRequestError(
        "too_many_messages",
        `This conversation is longer than ${this.maxMessages} messages. Start a new experiment.`,
      );
    }
    const parsed = messages.map((message) => this.parseMessage(message));
    if (parsed[parsed.length - 1].role !== "user") {
      throw new ChatRequestError("invalid_request", "The last message must be from the user.");
    }
    return parsed;
  }

  private parseMessage(message: unknown): ChatMessage {
    const { role, content } = (message ?? {}) as { role?: unknown; content?: unknown };
    if ((role !== "user" && role !== "assistant") || typeof content !== "string" || !content.trim()) {
      throw new ChatRequestError(
        "invalid_request",
        'Each message must be { role: "user" | "assistant", content: non-empty string }.',
      );
    }
    if (content.length > this.maxMessageChars) {
      throw new ChatRequestError(
        "message_too_long",
        `A message is longer than ${this.maxMessageChars} characters.`,
      );
    }
    return { role, content };
  }
}
