/** Everything the server reads from the environment, with defaults. */
export class ServerConfig {
  static readonly DEFAULT_BASE_URL = "https://api.thesys.dev/v1";
  /** Free model listed on https://www.openui.com/cloud/gateway/models. */
  static readonly DEFAULT_MODEL = "google/gemini-4-hydrogen-free";

  private constructor(
    readonly apiKey: string | undefined,
    readonly model: string,
    readonly baseUrl: string,
    readonly maxMessages: number,
    readonly maxMessageChars: number,
    readonly rateLimitMax: number,
    readonly rateLimitWindowMs: number,
    readonly upstreamTimeoutMs: number,
  ) {}

  static fromEnv(env: Record<string, string | undefined> = process.env): ServerConfig {
    return new ServerConfig(
      env.THESYS_API_KEY?.trim() || undefined,
      env.OPENUI_MODEL?.trim() || ServerConfig.DEFAULT_MODEL,
      (env.OPENUI_BASE_URL?.trim() || ServerConfig.DEFAULT_BASE_URL).replace(/\/+$/, ""),
      positiveInt(env.CHAT_MAX_MESSAGES, 24),
      positiveInt(env.CHAT_MAX_MESSAGE_CHARS, 6000),
      positiveInt(env.CHAT_RATE_LIMIT_MAX, 10),
      positiveInt(env.CHAT_RATE_LIMIT_WINDOW_MS, 60_000),
      positiveInt(env.CHAT_UPSTREAM_TIMEOUT_MS, 120_000),
    );
  }

  /** True only when a Gateway key is configured. */
  get isLive(): boolean {
    return this.apiKey !== undefined;
  }
}

function positiveInt(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}
