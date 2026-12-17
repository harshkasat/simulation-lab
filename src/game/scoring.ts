/** How play turns into XP and stars, and when steps unlock. Swap the rules to retune the game; nothing else changes. */
export interface ScoringRules {
  /** One line shown on the challenge card. */
  readonly starRule: string;
  /** What the challenge hint costs, in the student's words. */
  readonly hintCost: string;
  /** How long a change must be watched before the Experiment step counts as done. */
  readonly observeMs: number;
  /** Moves after which a stuck student may ask for the answer. */
  readonly stuckMoves: number;
  /** XP for the first prediction on a mission. */
  prediction(correct: boolean): number;
  /** Stars (1 to 3) for solving the challenge after this many slider moves. */
  stars(moves: number, hintUsed: boolean): number;
  /** XP for a solve, given the best stars this mission had before (0 = never solved). */
  challenge(stars: number, bestBefore: number): number;
  /** XP for the first follow-up question on a mission. */
  followUp(): number;
  /** Bonus XP for finishing the mission of the day, paid once a day. */
  dailyBonus(): number;
}

/**
 * The standard rules. Stars reward thinking before dragging: the fewer slider moves a solve takes,
 * the more stars. A replay only pays for what is new (a first solve, or extra stars).
 */
export class StandardScoring implements ScoringRules {
  readonly starRule = "3 stars: 3 moves or fewer. 2 stars: up to 6 moves. 1 star: any solve.";
  readonly hintCost = "costs 1 star";
  readonly observeMs = 3000;
  readonly stuckMoves = 8;

  prediction(correct: boolean): number {
    return 10 + (correct ? 15 : 0);
  }

  stars(moves: number, hintUsed = false): number {
    const earned = moves <= 3 ? 3 : moves <= 6 ? 2 : 1;
    return hintUsed ? Math.max(1, earned - 1) : earned;
  }

  challenge(stars: number, bestBefore: number): number {
    return (bestBefore === 0 ? 30 : 0) + 10 * Math.max(0, stars - bestBefore);
  }

  followUp(): number {
    return 5;
  }

  dailyBonus(): number {
    return 25;
  }
}
