import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeStatements } from "@openuidev/lang-core";
import { recordings } from "../src/lab/recordings";
import { MAX_PROGRAM_CHARS, MissionLink } from "../src/lab/share/MissionLink";
import { ReplaySource } from "../src/lab/stream/AnswerSource";
import { ExperimentSession } from "../src/lab/stream/ExperimentSession";

const link = new MissionLink();
const [pendulum, ramp] = recordings;
const remixed = mergeStatements(pendulum.program, pendulum.followUps[0].patch);

/** Pack any text the way a link does, to build tampered links. */
async function pack(text: string): Promise<string> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return Buffer.from(await new Response(stream).arrayBuffer()).toString("base64url");
}

test("an untouched curated mission gets a short link by id", async () => {
  const fragment = await link.fragmentFor(pendulum.question, pendulum.program + "\n");
  assert.equal(fragment, "#mission=pendulum");
  assert.deepEqual(await link.read(fragment), { kind: "mission", id: "pendulum" });
  assert.equal(await link.read("#mission=nope"), "broken");
});

test("a remixed lab survives the round trip through its link", async () => {
  const fragment = await link.fragmentFor(pendulum.question, remixed);
  assert.match(fragment, /^#lab=[\w-]+$/);
  assert.deepEqual(await link.read(fragment), { kind: "lab", question: pendulum.question, program: remixed.trim() });
});

test("links stay well under 8,000 characters", async () => {
  const lengths: Record<string, number> = {};
  // A remix makes a recording take the long form.
  for (const recording of [pendulum, ramp]) {
    const program = mergeStatements(recording.program, recording.followUps[0].patch);
    lengths[`${recording.id} (${program.length} chars)`] = (await link.fragmentFor(recording.question, program)).length;
  }
  // Live-style: the largest recording with every remix, under a typed question.
  const largest = [...recordings].sort((a, b) => b.program.length - a.program.length)[0];
  const live = largest.followUps.reduce((program, followUp) => mergeStatements(program, followUp.patch), largest.program);
  lengths[`live-style ${largest.id} (${live.length} chars)`] = (await link.fragmentFor("What if the light ball crashes into a heavy one instead?", live)).length;
  console.log("share link fragment lengths:", lengths);
  for (const length of Object.values(lengths)) assert.ok(length < 8000, `${length}`);
});

test("broken, tampered, oversized and wrong-root links are refused", async () => {
  const good = (await link.fragmentFor(pendulum.question, remixed)).slice("#lab=".length);
  const payload = (p: unknown, q: unknown = "Q?") => pack(JSON.stringify({ q, p }));
  const refused = [
    "#lab=",
    "#lab=not*base64",
    `#lab=${good.slice(0, -6)}`,
    `#lab=${good.slice(0, 20)}A${good.slice(21)}`,
    `#lab=${await pack("not json")}`,
    `#lab=${await payload(42)}`,
    `#lab=${await payload(pendulum.program, "")}`,
    `#lab=${await payload('root = Takeaway("Mass does not matter.", true)')}`,
    `#lab=${await payload('root = Experiment("x", [a])\na = Script("alert(1)")')}`,
    `#lab=${await payload("<script>alert(1)</script>")}`,
    `#lab=${await payload(pendulum.program + "\n" + "x".repeat(MAX_PROGRAM_CHARS))}`,
    `#lab=${await pack("a".repeat(200_000))}`,
  ];
  for (const fragment of refused) assert.equal(await link.read(fragment), "broken", fragment.slice(0, 60));
  assert.equal(await link.read(""), null);
  assert.equal(await link.read("#about"), null);
});

test("a shared lab starts a session with the decoded program, and follow-ups carry it", async () => {
  const shared = await link.read(await link.fragmentFor("Pendulum on the Moon?", remixed));
  assert.ok(shared && shared !== "broken" && shared.kind === "lab");
  const session = new ExperimentSession(() => {});
  const signal = new AbortController().signal;
  await session.ask(new ReplaySource(0, shared.program), shared.question, signal);
  assert.equal(session.program.trim(), remixed.trim());

  const sent: string[] = [];
  const spy = { live: true, async *answer(messages: { content: string }[]) { sent.push(...messages.map((m) => m.content)); yield "$mass = 2"; } };
  await session.followUp(spy, "heavier", signal);
  assert.deepEqual(sent.slice(0, 1), ["Pendulum on the Moon?"]);
  assert.equal(sent[1].trim(), remixed.trim());
});
