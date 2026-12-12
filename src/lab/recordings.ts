import { mergeStatements } from "@openuidev/lang-core";

/** A recorded answer: the OpenUI Lang a model would write for this question. */
export interface Recording {
  id: string;
  question: string;
  /** Words that make a typed question match this recording. */
  keywords: string[];
  program: string;
  followUps: FollowUp[];
}

/** A recorded follow-up: a patch (only the changed statements) merged into the running program. */
export interface FollowUp {
  question: string;
  keywords: string[];
  patch: string;
}

/** The entry that shares the most keywords with the text, if any shares one. */
export function closest<T extends { question: string; keywords: string[] }>(text: string, entries: T[]): T | undefined {
  const asked = text.toLowerCase();
  const score = (entry: T) =>
    asked === entry.question.toLowerCase() ? Infinity : entry.keywords.filter((keyword) => asked.includes(keyword)).length;
  const best = [...entries].sort((a, b) => score(b) - score(a))[0];
  return best && score(best) > 0 ? best : undefined;
}

const pendulum = `root = Experiment("Does a heavier pendulum swing slower?", [world, massSlider, lengthSlider, periodMeter, speedMeter, prediction, challenge, takeaway])
$mass = 1
$length = 1.6
$guess = null
world = World([bob, rope], 9.8, 6, 3.6)
bob = Ball("bob", $mass)
rope = Rope("rope", "bob", 3, 3.4, $length, 15)
massSlider = Slider("Mass of the bob", $mass, 0.5, 10, 0.5, "kg")
lengthSlider = Slider("Length of the rope", $length, 0.4, 3, 0.05, "m")
periodMeter = Meter("Time for one full swing", "bob", "period")
speedMeter = Meter("Speed of the bob", "bob", "speed")
prediction = PredictionCard("If you make the bob heavier, what happens to the time for one swing?", ["It takes longer", "It stays the same", "It gets quicker"], 1, $guess)
challenge = Challenge("Make it swing exactly once every 2 seconds.", periodMeter, 2, 0.05)
takeaway = Takeaway("Mass does not matter: a heavy bob is pulled harder by gravity, but it is also harder to move, and the two cancel out. Only the length of the rope (and gravity) set the time for a swing. A longer rope swings slower.", $guess != null)`;

const ramp = `root = Experiment("How steep must a ramp be before a block slides?", [world, angleSlider, frictionSlider, speedMeter, timeMeter, prediction, challenge, takeaway])
$angle = 30
$friction = 0.3
$guess = null
world = World([floor, ramp, crate, buffer], 9.8, 8, 4.4)
floor = Ground("floor")
ramp = Ramp("ramp", 6, 0, 5, $angle)
buffer = Wall("buffer", 7.9, 0.4, 0.2, 0.8)
crate = Block("crate", 2, 0.6, 0.4, 0, 0, $friction, 0, 0, 0, "ramp", 0.2)
angleSlider = Slider("Steepness of the ramp", $angle, 5, 50, 1, "°")
frictionSlider = Slider("Friction (0 = ice, 1 = rubber)", $friction, 0, 1, 0.05)
speedMeter = Meter("Speed of the crate", "crate", "speed")
timeMeter = Meter("Time since release", "crate", "time")
prediction = PredictionCard("The crate is sliding down the ramp. Without touching the ramp, you make the surface much rougher. What happens next time?", ["The crate slides a bit slower", "The crate does not move at all", "Nothing changes"], 1, $guess)
challenge = Challenge("Get the crate up to 5 m/s before it reaches the floor.", speedMeter, 5, 0.3)
takeaway = Takeaway("Gravity pulls the crate down the slope and friction holds it back. On a gentle ramp friction wins and the crate stays put; it only starts to slide when the ramp is steep enough. More friction needs a steeper ramp.", $guess != null)`;

const launch = `root = Experiment("If you throw a ball twice as fast, does it go twice as high?", [world, heightGraph, speedSlider, angleSlider, heightMeter, speedMeter, prediction, challenge, takeaway])
$speed = 5
$angle = 70
$guess = null
world = World([floor, ball, backstop], 9.8, 10, 6)
floor = Ground("floor")
ball = Ball("ball", 0.5, null, 1, 0.14, 0.5, 0.3, $speed * @Cos($angle), $speed * @Sin($angle))
backstop = Wall("backstop", 9.9, 1.5, 0.2, 3)
heightGraph = Graph("Height of the ball", "ball", "height", 6)
speedSlider = Slider("Launch speed", $speed, 3, 10, 0.5, "m/s")
angleSlider = Slider("Launch angle", $angle, 30, 90, 5, "°")
heightMeter = Meter("Height of the ball", "ball", "height")
speedMeter = Meter("Speed of the ball", "ball", "speed")
prediction = PredictionCard("You throw the ball, then throw it again twice as fast. How much higher does the second throw go?", ["Twice as high", "Four times as high", "The same height"], 1, $guess)
challenge = Challenge("Throw the ball higher than 4 m.", heightMeter, 4.2, 0.2)
takeaway = Takeaway("Four times as high. A ball thrown twice as fast takes twice as long to stop rising, and it is also moving twice as fast on the way, so it climbs four times as far. Height grows with the square of the launch speed.", $guess != null)`;

const collision = `root = Experiment("What happens when a heavy ball hits a light one?", [world, massASlider, massBSlider, speedSlider, stickyToggle, speedA, speedB, prediction, challenge, takeaway])
$massA = 3
$massB = 1
$speed = 3
$sticky = false
$guess = null
world = World([floor, leftWall, rightWall, a, b], 9.8, 10, 3)
floor = Ground("floor")
leftWall = Wall("leftWall", 0.1, 1, 0.2, 2)
rightWall = Wall("rightWall", 9.9, 1, 0.2, 2)
a = Ball("a", $massA, null, 0, 0, 0, $sticky ? 0 : 1, $speed, 0, "floor", 1.5)
b = Ball("b", $massB, null, 0, 0, 0, $sticky ? 0 : 1, 0, 0, "floor", 5.5)
massASlider = Slider("Mass of ball a", $massA, 0.5, 5, 0.5, "kg")
massBSlider = Slider("Mass of ball b", $massB, 0.5, 5, 0.5, "kg")
speedSlider = Slider("Launch speed of ball a", $speed, 1, 6, 0.5, "m/s")
stickyToggle = Toggle("Sticky balls (no bounce)", $sticky)
speedA = Meter("Speed of ball a", "a", "speed")
speedB = Meter("Speed of ball b", "b", "speed")
prediction = PredictionCard("A heavy ball rolls into a lighter ball that is standing still. After the hit, which ball moves faster?", ["Ball a, the heavy one", "Ball b, the light one", "They move at the same speed"], 1, $guess)
challenge = Challenge("Make ball b shoot off at exactly 4 m/s from the first hit.", speedB, 4, 0.15)
takeaway = Takeaway("The light ball shoots off faster than the heavy ball was going. The heavy ball barely slows down, so the light one has to speed up a lot for the two together to keep the same total push (momentum). With equal masses the first ball stops dead and hands over all its speed.", $guess != null)`;

const spring = `root = Experiment("Does a heavier weight bounce slower on a spring?", [world, heightGraph, massSlider, stiffnessSlider, periodMeter, speedMeter, prediction, challenge, takeaway])
$mass = 1
$stiffness = 20
$guess = null
world = World([weight, spring], 9.8, 6, 4.5)
weight = Ball("weight", $mass, null, 3, 2.6)
spring = Spring("spring", "weight", 3, 4.3, 1, $stiffness)
heightGraph = Graph("Height of the weight", "weight", "height", 8)
massSlider = Slider("Mass of the weight", $mass, 0.5, 2, 0.1, "kg")
stiffnessSlider = Slider("Stiffness of the spring", $stiffness, 15, 60, 5, "N/m")
periodMeter = Meter("Time for one bounce", "weight", "period")
speedMeter = Meter("Speed of the weight", "weight", "speed")
prediction = PredictionCard("If you hang a heavier weight on the spring, what happens to the time for one bounce?", ["It takes longer", "It stays the same", "It gets quicker"], 0, $guess)
challenge = Challenge("Make the weight bounce exactly once every second.", periodMeter, 1, 0.03)
takeaway = Takeaway("Yes: a heavier weight bounces slower, because the same spring has more to move. A stiffer spring pulls harder and makes it bounce quicker. Unlike a pendulum, gravity does not change the timing at all.", $guess != null)`;

const interest = `root = Experiment("How fast does money grow with compound interest?", [curve, principalSlider, rateSlider, yearsSlider, finalAmount, prediction, challenge, takeaway])
$principal = 1000
$rate = 5
$years = 20
$guess = null
times = @Range(0, $years, 60)
amounts = @Each(times, "t", $principal * @Pow(1 + $rate / 100, t))
curve = Curve("Your money over time", times, amounts, "years", "amount ($)")
principalSlider = Slider("Money you start with", $principal, 100, 5000, 100, "$")
rateSlider = Slider("Interest rate per year", $rate, 0, 15, 0.5, "%")
yearsSlider = Slider("Years you wait", $years, 1, 50, 1, "years")
finalAmount = Readout("Amount at the end", $principal * @Pow(1 + $rate / 100, $years), "$")
prediction = PredictionCard("Suppose money grows at 5% a year. Roughly how long until it has doubled?", ["About 7 years", "About 14 years", "About 20 years"], 1, $guess)
challenge = Challenge("Start with $1,000 and turn it into $10,000.", finalAmount, 10000, 300)
takeaway = Takeaway("About 14 years. Each year you earn interest on last year's interest too, so the curve bends upwards instead of rising in a straight line. A handy rule: money doubles in about 72 divided by the interest rate years.", $guess != null)`;

// A question the parts cannot simulate: one sentence says so, then the nearest experiment runs.
const rocket = mergeStatements(
  launch,
  `root = Experiment("How does a rocket get to space?", [world, heightGraph, speedSlider, angleSlider, heightMeter, speedMeter, prediction, challenge, takeaway], "I cannot simulate rocket engines or orbits with these lab parts, so here is the nearest experiment: throw a ball and see how launch speed decides how high it gets.")`,
);

const onTheMoon = (worldStatement: string): FollowUp => ({
  question: "What about on the Moon?",
  keywords: ["moon"],
  patch: worldStatement,
});

export const recordings: Recording[] = [
  {
    id: "pendulum",
    question: "Does a heavier pendulum swing slower?",
    keywords: ["pendulum", "swing", "rope"],
    program: pendulum,
    followUps: [
      onTheMoon(`world = World([bob, rope], 1.62, 6, 3.6)`),
      { question: "And back on Earth?", keywords: ["earth"], patch: `world = World([bob, rope], 9.8, 6, 3.6)` },
    ],
  },
  {
    id: "ramp",
    question: "How steep must a ramp be before a block slides?",
    keywords: ["ramp", "slope", "slide", "friction", "block", "steep", "incline"],
    program: ramp,
    followUps: [
      onTheMoon(`world = World([floor, ramp, crate, buffer], 1.62, 8, 4.4)`),
      { question: "And back on Earth?", keywords: ["earth"], patch: `world = World([floor, ramp, crate, buffer], 9.8, 8, 4.4)` },
    ],
  },
  {
    id: "launch",
    question: "If you throw a ball twice as fast, does it go twice as high?",
    keywords: ["throw", "launch", "projectile", "twice as high", "how high"],
    program: launch,
    followUps: [
      {
        question: "Add a wall to throw over",
        keywords: ["wall", "fence", "obstacle"],
        patch: `world = World([floor, ball, backstop, fence], 9.8, 10, 6)\nfence = Wall("fence", 5, 1.25, 0.2, 2.5)`,
      },
    ],
  },
  {
    id: "collision",
    question: "What happens when a heavy ball hits a light one?",
    keywords: ["collide", "collision", "hits", "crash", "bump", "momentum"],
    program: collision,
    followUps: [
      {
        question: "What if ball b is the heavy one?",
        keywords: ["ball b", "heavier", "heavy one"],
        patch: `root = Experiment("What happens when a light ball hits a heavy one?", [world, massASlider, speedSlider, stickyToggle, speedA, speedB, prediction, challenge, takeaway])\nb = Ball("b", 6, null, 0, 0, 0, $sticky ? 0 : 1, 0, 0, "floor", 5.5)`,
      },
    ],
  },
  {
    id: "spring",
    question: "Does a heavier weight bounce slower on a spring?",
    keywords: ["spring", "bounce", "bouncing", "stiff"],
    program: spring,
    followUps: [onTheMoon(`world = World([weight, spring], 1.62, 6, 4.5)`)],
  },
  {
    id: "interest",
    question: "How fast does money grow with compound interest?",
    keywords: ["interest", "money", "savings", "compound", "invest", "bank"],
    program: interest,
    followUps: [
      {
        question: "Compare with simple interest",
        keywords: ["simple interest", "simple", "without compounding"],
        patch: `amounts = @Each(times, "t", $principal * (1 + $rate / 100 * t))\ncurve = Curve("Your money over time (simple interest)", times, amounts, "years", "amount ($)")\nfinalAmount = Readout("Amount at the end", $principal * (1 + $rate / 100 * $years), "$")`,
      },
    ],
  },
  {
    id: "rocket",
    question: "How does a rocket get to space?",
    keywords: ["rocket", "space", "orbit"],
    program: rocket,
    followUps: [],
  },
];
