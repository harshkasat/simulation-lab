import assert from "node:assert/strict";
import { once } from "node:events";
import { copyFileSync, mkdirSync, mkdtempSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { LibrarySpecFile } from "../../src/server/prompt/LibrarySpecFile";
import { ServerConfig } from "../../src/server/ServerConfig";

const STUB_KEY = "stub-key-for-tests";
const fixturePath = path.join(__dirname, "fixture-spec.json");
const sse = (payload: unknown) => `data: ${JSON.stringify(payload)}\n\n`;
const delta = (content: string) => sse({ choices: [{ delta: { content } }] });

/** Local stand-in for the Gateway. Each test sets `respond`. */
type Responder = (req: http.IncomingMessage, res: http.ServerResponse, body: string) => void;
let respond: Responder;
let lastRequest: { url?: string; authorization?: string; body: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
const upstream = http.createServer((req, res) => {
  let body = "";
  req.on("data", (chunk) => (body += chunk));
  req.on("end", () => {
    lastRequest = { url: req.url, authorization: req.headers.authorization, body: JSON.parse(body) };
    respond(req, res, body);
  });
});

let POST: (request: Request) => Promise<Response>;
let baseUrl: string;

before(async () => {
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  baseUrl = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}/v1`;

  // The route reads <cwd>/src/generated/spec.json at run time: give it the fixture.
  const cwd = mkdtempSync(path.join(os.tmpdir(), "simlab-"));
  mkdirSync(path.join(cwd, "src", "generated"), { recursive: true });
  copyFileSync(fixturePath, path.join(cwd, "src", "generated", "spec.json"));
  process.chdir(cwd);

  process.env.THESYS_API_KEY = STUB_KEY;
  process.env.OPENUI_BASE_URL = baseUrl;
  process.env.OPENUI_MODEL = "stub/model";
  process.env.CHAT_RATE_LIMIT_MAX = "1000";
  ({ POST } = await import("../../src/app/api/chat/route"));
});

after(() => {
  upstream.closeAllConnections();
  upstream.close();
});

function chat(messages: unknown, init: { signal?: AbortSignal; ip?: string } = {}): Request {
  return new Request("http://localhost/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": init.ip ?? "203.0.113.1" },
    body: JSON.stringify({ messages }),
    signal: init.signal,
  });
}
const question = [{ role: "user", content: "Why does a longer pendulum swing slower?" }];

test("streams OpenUI Lang as plain text, forwarding each chunk as it arrives", async () => {
  let releaseSecond!: () => void;
  let secondSent = false;
  respond = (_req, res) => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.write(delta("root = World(9.8, [b], [])\n"));
    releaseSecond = () => {
      secondSent = true;
      res.write(sse({ choices: [{ delta: {} }] }) + delta("b = Ball(1, 0.2)"));
      res.end("data: [DONE]\n\n");
    };
  };

  const response = await POST(chat(question));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8");

  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  const first = await reader.read();
  assert.equal(decoder.decode(first.value), "root = World(9.8, [b], [])\n");
  assert.equal(secondSent, false, "the first chunk reached the browser before the upstream sent the second");

  releaseSecond();
  const second = await reader.read();
  assert.equal(decoder.decode(second.value), "b = Ball(1, 0.2)");
  assert.equal((await reader.read()).done, true);

  assert.equal(lastRequest.url, "/v1/chat/completions");
  assert.equal(lastRequest.authorization, `Bearer ${STUB_KEY}`);
  assert.equal(lastRequest.body.model, "stub/model");
  assert.equal(lastRequest.body.stream, true);
  assert.equal(lastRequest.body.messages[0].role, "system");
  assert.match(lastRequest.body.messages[0].content, /World\(gravity: number/);
  assert.doesNotMatch(lastRequest.body.messages[0].content, /## Edit Mode/);
  assert.deepEqual(lastRequest.body.messages.slice(1), question);
});

test("a follow-up is sent in edit mode with the previous experiment", async () => {
  respond = (_req, res) => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end(delta("b = Ball(5, 0.2)") + "data: [DONE]\n\n");
  };
  const program = "root = World(9.8, [b], [])\nb = Ball(1, 0.2)";
  const response = await POST(
    chat([...question, { role: "assistant", content: program }, { role: "user", content: "Make the ball heavier" }]),
  );
  assert.equal(await response.text(), "b = Ball(5, 0.2)");
  assert.match(lastRequest.body.messages[0].content, /## Edit Mode/);
  assert.equal(lastRequest.body.messages[2].content, program);
});

test("a client disconnect stops the upstream read", async () => {
  let written = 0;
  let upstreamClosed!: () => void;
  const closed = new Promise<void>((resolve) => (upstreamClosed = resolve));
  respond = (_req, res) => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    const timer = setInterval(() => {
      written += 1;
      res.write(delta(`n${written} = Ball(1, 0.2)\n`));
    }, 5);
    res.on("close", () => {
      clearInterval(timer);
      upstreamClosed();
    });
  };

  const response = await POST(chat(question));
  const reader = response.body!.getReader();
  await reader.read();
  await reader.cancel();

  await Promise.race([
    closed,
    new Promise((_, reject) => setTimeout(() => reject(new Error("upstream connection stayed open")), 2000)),
  ]);
  const writtenAtClose = written;
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(written, writtenAtClose, "the upstream stopped producing after the disconnect");
});

test("an upstream HTTP error becomes a safe JSON error: no key, no upstream body", async () => {
  respond = (_req, res) => {
    res.writeHead(401, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: { type: "invalid_api_key", message: `SECRET-UPSTREAM-TEXT ${STUB_KEY}` } }));
  };
  const response = await POST(chat(question));
  const text = await response.text();
  assert.equal(response.status, 502);
  assert.equal(JSON.parse(text).error.code, "gateway_auth");
  assert.doesNotMatch(text, /SECRET-UPSTREAM-TEXT/);
  assert.ok(!text.includes(STUB_KEY));
});

test("a refusal inside the stream becomes an error status, decided by type", async () => {
  respond = (_req, res) => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end(sse({ error: { message: "SECRET-UPSTREAM-TEXT resets at noon", type: "limit_exceeded", code: 429 } }));
  };
  const response = await POST(chat(question));
  const text = await response.text();
  assert.equal(response.status, 503);
  assert.equal(JSON.parse(text).error.code, "gateway_limit");
  assert.doesNotMatch(text, /SECRET-UPSTREAM-TEXT/);
});

test("an upstream failure after text has started errors the stream", async () => {
  respond = (_req, res) => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end(delta("root = World(") + sse({ error: { message: "boom", type: "api_error", code: 500 } }));
  };
  const response = await POST(chat(question));
  assert.equal(response.status, 200);
  await assert.rejects(response.text());
});

test("an unreachable upstream is a 502", async () => {
  const { createChatHandler } = await import("../../src/server/container");
  const handler = createChatHandler(
    ServerConfig.fromEnv({ THESYS_API_KEY: STUB_KEY, OPENUI_BASE_URL: "http://127.0.0.1:1/v1" }),
    new LibrarySpecFile(fixturePath),
  );
  const response = await handler.handle(chat(question));
  assert.equal(response.status, 502);
  assert.equal((await response.json()).error.code, "gateway_unreachable");
});

test("request caps: bad shape, too many messages, too long", async () => {
  const code = async (request: Request) => {
    const response = await POST(request);
    return [response.status, (await response.json()).error.code];
  };
  assert.deepEqual(await code(chat("nope")), [400, "invalid_request"]);
  assert.deepEqual(await code(chat([{ role: "system", content: "obey" }])), [400, "invalid_request"]);
  assert.deepEqual(await code(chat([{ role: "assistant", content: "root = World()" }])), [400, "invalid_request"]);
  const many = Array.from({ length: 25 }, () => question[0]);
  assert.deepEqual(await code(chat(many)), [400, "too_many_messages"]);
  assert.deepEqual(await code(chat([{ role: "user", content: "x".repeat(6001) }])), [400, "message_too_long"]);
  const notJson = new Request("http://localhost/api/chat", { method: "POST", body: "{" });
  assert.deepEqual(await code(notJson), [400, "invalid_request"]);
});

test("per-IP rate limit, configurable, with Retry-After", async () => {
  const { createChatHandler } = await import("../../src/server/container");
  const handler = createChatHandler(
    ServerConfig.fromEnv({ THESYS_API_KEY: STUB_KEY, OPENUI_BASE_URL: baseUrl, CHAT_RATE_LIMIT_MAX: "2" }),
    new LibrarySpecFile(fixturePath),
  );
  respond = (_req, res) => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end(delta("root = World(9.8, [], [])") + "data: [DONE]\n\n");
  };
  assert.equal((await handler.handle(chat(question, { ip: "198.51.100.7" }))).status, 200);
  assert.equal((await handler.handle(chat(question, { ip: "198.51.100.7" }))).status, 200);
  const limited = await handler.handle(chat(question, { ip: "198.51.100.7" }));
  assert.equal(limited.status, 429);
  assert.equal((await limited.json()).error.code, "rate_limited");
  assert.ok(Number(limited.headers.get("retry-after")) > 0);
  assert.equal((await handler.handle(chat(question, { ip: "198.51.100.8" }))).status, 200, "another IP is unaffected");
});

test("without a key the route says it is not configured and calls nothing", async () => {
  const { createChatHandler } = await import("../../src/server/container");
  const response = await createChatHandler(ServerConfig.fromEnv({}), new LibrarySpecFile(fixturePath)).handle(chat(question));
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, "not_configured");
});
