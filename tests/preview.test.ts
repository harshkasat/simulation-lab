import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeStatements } from "@openuidev/lang-core";
import { MISSIONS } from "../src/game/missions";
import { LinkPreview } from "../src/lab/share/LinkPreview";
import { MissionLink } from "../src/lab/share/MissionLink";

const link = new MissionLink();
const previews = new LinkPreview();

test("every curated mission shares a /m/<id> link with its own preview", async () => {
  for (const mission of MISSIONS) {
    assert.equal(await link.pathFor(mission.recording.question, mission.recording.program), `/m/${mission.id}`);
    assert.equal(previews.missionFor(mission.id), mission);
    const metadata = previews.missionMetadata(mission);
    assert.equal(metadata.title, mission.name);
    assert.equal(metadata.openGraph?.url, `/m/${mission.id}`);
  }
  assert.deepEqual(previews.ids(), MISSIONS.map((mission) => mission.id));
});

test("a remixed or invented lab keeps its #lab= link", async () => {
  const [pendulum] = MISSIONS;
  const remixed = mergeStatements(pendulum.recording.program, pendulum.recording.followUps[0].patch);
  assert.match(await link.pathFor(pendulum.recording.question, remixed), /^\/#lab=[\w-]+$/);
  assert.match(await link.pathFor("Pendulum on Mars?", pendulum.recording.program), /^\/#lab=[\w-]+$/);
});

test("an unknown /m/ id has no mission, so its page falls back to home", () => {
  for (const id of ["nope", "", "own:anything", "ORBIT"]) assert.equal(previews.missionFor(id), undefined);
});

test("the site preview is absolute and a large card", () => {
  const metadata = previews.siteMetadata();
  assert.equal(String(metadata.metadataBase), "https://simulation-lab-pied.vercel.app/");
  assert.equal((metadata.twitter as { card?: string }).card, "summary_large_image");
});
