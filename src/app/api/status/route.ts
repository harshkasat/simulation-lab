import { ServerConfig } from "@/server/ServerConfig";

/** Tells the frontend whether to offer the live model or only "Replay". Never returns the key. */
export function GET(): Response {
  return Response.json({ live: ServerConfig.fromEnv().isLive }, { headers: { "cache-control": "no-store" } });
}
