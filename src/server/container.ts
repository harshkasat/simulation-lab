import { ChatHandler } from "./chat/ChatHandler";
import { ChatRequestParser } from "./chat/ChatRequestParser";
import { RateLimiter } from "./chat/RateLimiter";
import { OpenUIGatewayClient } from "./gateway/OpenUIGatewayClient";
import { LibrarySpecFile } from "./prompt/LibrarySpecFile";
import { SystemPromptBuilder } from "./prompt/SystemPromptBuilder";
import { SafetyGate } from "./safety/SafetyGate";
import { ServerConfig } from "./ServerConfig";

/** Composition root: wires the real dependencies from the environment. */
export function createChatHandler(
  config: ServerConfig = ServerConfig.fromEnv(),
  specFile: LibrarySpecFile = new LibrarySpecFile(),
): ChatHandler {
  return new ChatHandler({
    client: config.apiKey
      ? new OpenUIGatewayClient({ apiKey: config.apiKey, baseUrl: config.baseUrl, model: config.model })
      : undefined,
    specFile,
    promptBuilder: new SystemPromptBuilder(),
    requestParser: new ChatRequestParser(config.maxMessages, config.maxMessageChars),
    rateLimiter: new RateLimiter(config.rateLimitMax, config.rateLimitWindowMs),
    safetyGate: new SafetyGate(),
    upstreamTimeoutMs: config.upstreamTimeoutMs,
  });
}

let chatHandler: ChatHandler | undefined;

/** One handler per process, so the in-memory rate limiter keeps its counts between requests. */
export function getChatHandler(): ChatHandler {
  return (chatHandler ??= createChatHandler());
}
