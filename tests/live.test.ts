/**
 * The live path without a key: the browser-side LiveSource and ExperimentSession talk over real
 * HTTP to the real chat handler, whose model is replaced by a stub that streams recorded text.
 */
import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { Readable } from "node:stream";
import { after, before, test } from "node:test";
import { createParser } from "@openuidev/lang-core";
import { recordings } from "../src/lab/recordings";
import { AnswerError, LiveSource, ReplaySource } from "../src/lab/stream/AnswerSource";
import { ExperimentSession } from "../src/lab/stream/ExperimentSession";
import { library } from "../src/lib/library";
import { ChatHandler } from "../src/server/chat/ChatHandler";
import { ChatRequestParser } from "../src/server/chat/ChatRequestParser";
import { RateLimiter } from "../src/server/chat/RateLimiter";
import type { ChatModelClient, ModelMessage } from "../src/server/gateway/ChatModelClient";
import { LibrarySpecFile } from "../src/server/prompt/LibrarySpecFile";
import { SystemPromptBuilder } from "../src/server/prompt/SystemPromptBuilder";

const pendulum = recordings.find((recording) => recording.id === "pendulum")!;
const moonPatch = pendulum.followUps[0].patch;

/** A model that answers a first question with the pendulum program and a follow-up with a patch. */
class StubModel implements ChatModelClient {
  seen: ModelMessage[][] = [];
  failAfterFirstChunk = false;

  async *streamText(messages: ModelMessage[]): AsyncIterable<string> {
    this.seen.push(messages);
    const isFollowUp = messages.some((message) => message.role === "assistant");
    const text = isFollowUp ? moonPatch : pendulum.program;
    // Odd-sized chunks, so statements arrive cut in the middle as they do from a model.
    for (let start = 0; start < text.length; start += 37) {
      yield text.slice(start, start + 37);
      if (this.failAfterFirstChunk) throw new Error("upstream dropped");
    }
  }
}

let model: StubModel;
let handler: ChatHandler;
let baseUrl: string;

function useHandler(overrides: { client?: ChatModelClient | undefined; rateLimit?: number } = {}) {
  model = new StubModel();
  handler = new ChatHandler({
    client: "client" in overrides ? overrides.client : model,
    specFile: new LibrarySpecFile(path.join(__dirname, "..", "src", "generated", "spec.json")),
    promptBuilder: new SystemPromptBuilder(),
    requestParser: new ChatRequestParser(24, 6000),
    rateLimiter: new RateLimiter(overrides.rateLimit ?? 1000, 60_000),
    upstreamTimeoutMs: 5000,
  });
}

/** Serves POST /api/chat with whatever handler the current test set up. */
const server = http.createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const response = await handler.handle(
    new Request(`http://localhost${req.url}`, { method: "POST", headers: { "content-type": "application/json" }, body: Buffer.concat(chunks) }),
  );
  res.writeHead(response.status, Object.fromEntries(response.headers));
  if (!response.body) return void res.end();
  Readable.fromWeb(response.body as import("node:stream/web").ReadableStream).on("error", () => res.destroy()).pipe(res);
});

before(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.closeAllConnections();
  server.close();
});

function assertValidProgram(program: string) {
  const result = createParser(library.toJSONSchema(), library.root).parse(program);
  assert.ok(result.root);
  assert.deepEqual(result.meta.errors, []);
  assert.deepEqual(result.meta.unresolved, []);
  assert.deepEqual(result.meta.orphaned, []);
}

test("live: a question streams in pieces, then a follow-up patch is merged into the running program", async () => {
  useHandler();
  const shown: string[] = [];
  const live = new LiveSource(baseUrl);
  const session = new ExperimentSession((program) => shown.push(program));
  const signal = new AbortController().signal;

  await session.ask(live, pendulum.question, signal);
  assert.equal(session.program, pendulum.program);
  assert.ok(shown.length > 5, "the program is shown while it streams, not only at the end");
  assertValidProgram(session.program);
  assert.match(model.seen[0][0].content, /Experiment\(title: string/, "the system prompt carries the real library");
  assert.doesNotMatch(model.seen[0][0].content, /## Edit Mode/);

  const shownBeforeFollowUp = shown.length;
  await session.followUp(live, "What about on the Moon?", signal);
  assert.equal(shown.length, shownBeforeFollowUp + 1, "a patch is applied once, when it is complete");
  assert.match(session.program, /world = World\(\[bob, rope\], 1\.62, 6, 3\.6\)/);
  assert.match(session.program, /bob = Ball\("bob", \$mass\)/, "statements outside the patch are kept");
  assertValidProgram(session.program);
  const followUpRequest = model.seen[1];
  assert.match(followUpRequest[0].content, /## Edit Mode/, "a follow-up is asked in edit mode");
  assert.equal(followUpRequest[2].content, pendulum.program, "the model sees the current experiment");

  // A second follow-up sends the merged program, so the model always edits what is on screen.
  await session.followUp(live, "And again?", signal);
  assert.match(model.seen[2][4].content, /1\.62/);
});

test("live: the route's refusals reach the student as clear messages", async () => {
  const signal = new AbortController().signal;
  const failure = async (session: ExperimentSession, source = new LiveSource(baseUrl)) => {
    try {
      await session.ask(source, pendulum.question, signal);
    } catch (error) {
      assert.ok(error instanceof AnswerError, String(error));
      return error;
    }
    assert.fail("expected the question to fail");
  };

  useHandler({ client: undefined });
  const notConfigured = await failure(new ExperimentSession(() => {}));
  assert.match(notConfigured.message, /No model is connected/);
  assert.equal(notConfigured.canRetry, false);

  useHandler({ rateLimit: 1 });
  const session = new ExperimentSession(() => {});
  await session.ask(new LiveSource(baseUrl), pendulum.question, signal);
  const limited = await failure(session);
  assert.match(limited.message, /Wait a moment/);
  assert.equal(limited.canRetry, true);

  useHandler();
  model.failAfterFirstChunk = true;
  const cutOff = await failure(new ExperimentSession(() => {}));
  assert.match(cutOff.message, /cut off/);

  const unreachable = await failure(new ExperimentSession(() => {}), new LiveSource("http://127.0.0.1:9"));
  assert.match(unreachable.message, /could not be reached/);
});

test("live: a follow-up that fails leaves the experiment as it was", async () => {
  useHandler();
  const session = new ExperimentSession(() => {});
  const signal = new AbortController().signal;
  await session.ask(new LiveSource(baseUrl), pendulum.question, signal);
  model.failAfterFirstChunk = true;
  await assert.rejects(session.followUp(new LiveSource(baseUrl), "What about on the Moon?", signal), AnswerError);
  assert.equal(session.program, pendulum.program);
});

test("an example plays from its recording, and its follow-up goes to the live model", async () => {
  useHandler();
  const session = new ExperimentSession(() => {});
  const signal = new AbortController().signal;
  await session.ask(new ReplaySource(0), pendulum.question, signal);
  assert.equal(session.program.trim(), pendulum.program);
  assert.equal(model.seen.length, 0, "the example itself never reaches the model");

  await session.followUp(new LiveSource(baseUrl), "What about on the Moon?", signal);
  assert.equal(model.seen.length, 1);
  assert.equal(model.seen[0][2].content.trim(), pendulum.program, "the model is sent the recording as the current experiment");
  assert.match(session.program, /1\.62/);
  assertValidProgram(session.program);
});
