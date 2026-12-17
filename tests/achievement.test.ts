import assert from "node:assert/strict";
import { test } from "node:test";
import { Achievements, AchievementCode, XPost, type Achievement } from "../src/lab/share/Achievement";
import { LinkPreview } from "../src/lab/share/LinkPreview";
import { idleRun } from "../src/game/steps";
import { emptyProgress } from "../src/game/progress";
import { rankFor } from "../src/game/catalogue";
import { formatValue } from "../src/lab/parts/bench";

const codes = new AchievementCode();
const orbit: Achievement = { kind: "mission", mission: "orbit", stars: 3, xp: 60, rank: "Tinkerer", badge: null };
const bullseye: Achievement = { kind: "badge", mission: "orbit", stars: 3, xp: 60, rank: "Tinkerer", badge: "bullseye" };
const rankUp: Achievement = { kind: "rank", mission: null, stars: 0, xp: 0, rank: "Experimenter", badge: null };

/** Encode any payload the way a code does, to build tampered codes. */
const raw = (payload: unknown) => Buffer.from(JSON.stringify(payload)).toString("base64url");

test("an achievement survives the round trip through its code", () => {
  for (const achievement of [orbit, bullseye, rankUp]) {
    const code = codes.encode(achievement);
    assert.ok(code && /^[\w-]+$/.test(code) && code.length < 120, `short url-safe code: ${code}`);
    assert.deepEqual(codes.decode(code), achievement);
  }
});

test("tampered, oversized and unknown codes are refused", () => {
  const good = { v: 1, k: "mission", m: "orbit", s: 3, x: 60, r: "Tinkerer", b: null };
  for (const code of [
    "",
    "not base64 !",
    codes.encode(orbit)!.slice(0, -4),
    "A".repeat(400),
    raw({ ...good, v: 2 }),
    raw({ ...good, k: "boast" }),
    raw({ ...good, m: "nope" }),
    raw({ ...good, m: "own:my-cat-is-called-sam" }),
    raw({ ...good, m: null }),
    raw({ ...good, r: "Supreme Leader" }),
    raw({ ...good, s: "three" }),
    raw({ ...good, k: "badge", b: "made-up" }),
    raw({ ...good, k: "badge", b: null }),
    raw([1, "mission"]),
    raw(null),
  ]) {
    assert.equal(codes.decode(code), null, code);
  }
});

test("numbers are clamped and extra fields are dropped", () => {
  const decoded = codes.decode(raw({ v: 1, k: "mission", m: "orbit", s: 5, x: 1e9, r: "Tinkerer", b: null, name: "Sam" }));
  assert.deepEqual(decoded, { ...orbit, stars: 3, xp: 9999 });
  assert.equal(codes.decode(raw({ v: 1, k: "mission", m: "orbit", s: -2, x: -5, r: "Tinkerer" }))?.stars, 0);
});

test("no free text can reach the payload", () => {
  // An own mission's id carries the student's question: it cannot be encoded at all.
  assert.equal(codes.encode({ ...orbit, mission: "own:my-name-is-sam" }), null);
  assert.equal(codes.encode({ ...orbit, rank: "Sam's rank" }), null);
  assert.equal(codes.encode({ ...bullseye, badge: "hello" }), null);
  // Fields outside the catalogues are never written, whatever the object carries.
  const code = codes.encode({ ...orbit, question: "where do I live?" } as Achievement)!;
  assert.doesNotMatch(Buffer.from(code, "base64url").toString(), /question|live/);
  const own = { ...idleRun("own:what-is-my-name", true), solved: true, stars: 3 };
  assert.equal(Achievements.ofRun(own, { ...emptyProgress(), xp: 100 }), null);
  assert.equal(Achievements.ofReward({ title: "", xp: 0, daily: 0, stars: 0, badges: [], rank: { name: "Tinkerer", xp: 60 }, celebrate: false }, own, 100)?.mission, null);
});

test("only something real is offered for sharing", () => {
  assert.equal(Achievements.ofRun(idleRun("orbit"), emptyProgress()), null);
  assert.equal(Achievements.ofRun({ ...idleRun("orbit"), revealed: true }, emptyProgress()), null);
  assert.deepEqual(Achievements.ofRun({ ...idleRun("orbit"), solved: true, stars: 2, predictionXp: 25, challengeXp: 30 }, { ...emptyProgress(), xp: 160 }), {
    kind: "mission",
    mission: "orbit",
    stars: 2,
    xp: 55,
    rank: "Experimenter",
    badge: null,
  });
  const reward = { title: "", xp: 10, daily: 0, stars: 0, badges: [], rank: null, celebrate: false };
  assert.equal(Achievements.ofReward(reward, idleRun("orbit"), 10), null);
});

test("the X intent is built and encoded correctly", () => {
  const post = new XPost();
  const url = new URL(post.intentUrl(orbit, "https://simulation-lab-pied.vercel.app")!);
  assert.equal(url.origin + url.pathname, "https://x.com/intent/post");
  assert.equal(url.searchParams.get("text"), "I just got ⭐⭐⭐ on Into Orbit in Simulation Lab 🚀 Can you beat my score? made with @openuidev #buildinpublic");
  assert.equal(url.searchParams.get("url"), `https://simulation-lab-pied.vercel.app/a/${codes.encode(orbit)}`);
  assert.doesNotMatch(url.search, /[ ⭐#@]/, "text is percent-encoded");
  assert.match(post.text(bullseye), /^I earned the Bullseye badge in Simulation Lab/);
  assert.match(post.text(rankUp), /^I ranked up to Experimenter in Simulation Lab/);
  assert.equal(post.intentUrl({ ...orbit, mission: "own:x" }, "https://a.b"), null);
});

test("an achievement's preview is a large card at its own path", () => {
  const code = codes.encode(orbit)!;
  const metadata = new LinkPreview().achievementMetadata(orbit, code, codes);
  assert.equal(metadata.title, "3 stars on Into Orbit");
  assert.equal(metadata.openGraph?.url, `/a/${code}`);
  assert.equal((metadata.twitter as { card?: string }).card, "summary_large_image");
});

test("a solved mission's achievement comes from saved progress", () => {
  const progress = { ...emptyProgress(), xp: 160, missions: { orbit: { predicted: true, stars: 3, followedUp: false, xp: 85 } } };
  assert.deepEqual(Achievements.ofProgress("orbit", progress), { kind: "mission", mission: "orbit", stars: 3, xp: 85, rank: rankFor(160).rank.name, badge: null });
  // A save from before per-mission XP was kept counts the least the rules paid: 30 + 10 per star, plus 10 for the prediction.
  const old = { ...progress, missions: { orbit: { predicted: true, stars: 2, followedUp: false } } };
  assert.equal(Achievements.ofProgress("orbit", old)?.xp, 60);
});

test("unsolved and own missions give the map nothing to share", () => {
  const progress = { ...emptyProgress(), missions: { orbit: { predicted: true, stars: 0, followedUp: false }, "own:cats": { predicted: true, stars: 3, followedUp: false } } };
  assert.equal(Achievements.ofProgress("orbit", progress), null);
  assert.equal(Achievements.ofProgress("pendulum", progress), null);
  assert.equal(Achievements.ofProgress("own:cats", progress), null);
});

test("counted rounds read as whole numbers, physics keeps its decimals", () => {
  assert.equal(formatValue(0, "rounds"), "0");
  assert.equal(formatValue(3, "rounds"), "3");
  assert.equal(formatValue(2, "m/s"), "2.00");
  assert.equal(formatValue(0, "m/s"), "0.00");
});
