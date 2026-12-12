import { getChatHandler } from "@/server/container";

export function POST(request: Request): Promise<Response> {
  return getChatHandler().handle(request);
}
