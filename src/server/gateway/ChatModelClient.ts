export interface ModelMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** The one thing the chat route needs from a model: text deltas as they arrive. */
export interface ChatModelClient {
  streamText(messages: ModelMessage[], signal: AbortSignal): AsyncIterable<string>;
}

export type GatewayErrorCode = "gateway_auth" | "gateway_limit" | "gateway_unreachable" | "gateway_error";

const LIMIT_TYPES = new Set([
  "limit_exceeded",
  "promotion_blocked",
  "insufficient_balance",
  "org_blocked",
  "org_inactive",
  "enrollment_incomplete",
  "ERR_QUOTA_EXCEEDED",
  "ERR_BILLING_THRESHOLD_EXCEEDED",
  "ERR_FREE_MODEL_LIMIT",
]);
const AUTH_TYPES = new Set(["invalid_api_key", "authentication_error", "permission_error"]);

/**
 * An upstream failure reduced to what is safe to show in a browser.
 * The upstream body never travels in this error's public fields.
 */
export class GatewayError extends Error {
  private static readonly PUBLIC: Record<GatewayErrorCode, { status: number; message: string }> = {
    gateway_auth: { status: 502, message: "The live model rejected this site's key. The site owner needs to fix it." },
    gateway_limit: { status: 503, message: "The live model has reached its usage limit. Try again later." },
    gateway_unreachable: { status: 502, message: "The live model could not be reached." },
    gateway_error: { status: 502, message: "The live model failed to answer." },
  };

  constructor(readonly code: GatewayErrorCode) {
    super(GatewayError.PUBLIC[code].message);
  }

  get httpStatus(): number {
    return GatewayError.PUBLIC[this.code].status;
  }

  /** Decide by the Gateway's error `type` first; every billing refusal is a 429. */
  static fromUpstream(status: number | undefined, type: string | undefined): GatewayError {
    if ((type && AUTH_TYPES.has(type)) || status === 401 || status === 403) return new GatewayError("gateway_auth");
    if ((type && LIMIT_TYPES.has(type)) || status === 429) return new GatewayError("gateway_limit");
    return new GatewayError("gateway_error");
  }
}
