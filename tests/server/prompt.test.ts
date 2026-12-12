import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { ExperimentConversation } from "../../src/server/chat/ExperimentConversation";
import { LibrarySpecFile, SpecUnavailableError } from "../../src/server/prompt/LibrarySpecFile";
import { SystemPromptBuilder } from "../../src/server/prompt/SystemPromptBuilder";

const fixture = new LibrarySpecFile(path.join(__dirname, "fixture-spec.json"));
const builder = new SystemPromptBuilder();

test("first turn: library signatures, bindings, teaching rules named from the spec", async () => {
  const prompt = builder.build(await fixture.load(), { isFollowUp: false });

  assert.match(prompt, /World\(gravity: number/);
  assert.match(prompt, /root = World\(/);
  assert.match(prompt, /Declare mutable state with `\$varName/, "bindings must be on for $variables");
  assert.match(prompt, /exactly ONE experiment/);
  assert.match(prompt, /Start with a prediction, using `PredictionCard`/);
  assert.match(prompt, /takeaway \(`Takeaway`\) must stay hidden/);
  assert.match(prompt, /bind `Slider` to it/);
  assert.match(prompt, /at least one `Meter`/);
  assert.match(prompt, /exactly one `Challenge`/);
  assert.match(prompt, /cannot be simulated/);
  assert.match(prompt, /Ball\.mass >= 0\.1 and <= 50/, "ranges come from the spec's JSON schema");
  assert.match(prompt, /World\.gravity >= 0 and <= 30/);
  assert.match(prompt, /LIBRARY RULE/, "the library's own prompt options are kept");
  assert.doesNotMatch(prompt, /## Edit Mode/);
  assert.doesNotMatch(prompt, /## Inline Mode/);
  assert.doesNotMatch(prompt, /This is a follow-up/);
});

test("follow-up: edit mode section and the follow-up rule are added", async () => {
  const prompt = builder.build(await fixture.load(), { isFollowUp: true });
  assert.match(prompt, /## Edit Mode/);
  assert.match(prompt, /Output ONLY statements that changed or are new/);
  assert.match(prompt, /This is a follow-up\. The last assistant message is the complete current experiment/);
  assert.doesNotMatch(prompt, /## Inline Mode/);
});

test("a spec without a matching part gets a described role, not an invented name", async () => {
  const spec = await fixture.load();
  const components = Object.fromEntries(Object.entries(spec.components).filter(([name]) => name !== "Slider"));
  const prompt = builder.build({ ...spec, components }, { isFollowUp: false });
  assert.match(prompt, /bind a part the student drags to set a number to it/);
});

test("a missing or empty spec is reported as unavailable", async () => {
  await assert.rejects(new LibrarySpecFile(path.join(__dirname, "nope.json")).load(), SpecUnavailableError);
});

test("assistant turns are folded so the last one is the complete experiment", () => {
  const full = 'root = World(9.8, [b], [s])\n$m = 1\nb = Ball($m, 0.2)\ns = Slider("Mass", $m, 0.1, 50)';
  const conversation = new ExperimentConversation([
    { role: "user", content: "pendulum?" },
    { role: "assistant", content: full },
    { role: "user", content: "bigger ball" },
    { role: "assistant", content: "b = Ball($m, 1)" },
    { role: "user", content: "and now?" },
  ]);
  assert.equal(conversation.isFollowUp, true);
  const messages = conversation.toModelMessages();
  assert.equal(messages[1].content, full);
  assert.equal(messages[3].content, full.replace("Ball($m, 0.2)", "Ball($m, 1)"));
  assert.equal(messages[4].content, "and now?");
  assert.equal(new ExperimentConversation([{ role: "user", content: "hi" }]).isFollowUp, false);
});
