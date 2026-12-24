import { ALL_NUMBERS, type LottoNumber } from "./types";
import { relativePopularity, type PopularityModel } from "./popularity";
import { createRng, freshSeed } from "./rng";

export const SPREAD_GAME_COUNT = 5;
/** Random layouts compared per click. Kept small so repeated clicks and different visitors still get different numbers. */
const SPREAD_POOL_SIZE = 300;

function choose(n: number, k: number): number {
  let result = 1;
  for (let i = 1; i <= k; i++) result = (result * (n - k + i)) / i;
  return result;
}

const TOTAL = choose(45, 6);

/** Chance that one game matches 3 or more numbers (5th prize or better). */
export const SINGLE_GAME_PRIZE_ODDS =
  [3, 4, 5, 6].reduce((s, k) => s + choose(6, k) * choose(39, 6 - k), 0) / TOTAL;

/**
 * Exact chance that at least one of `games` non-overlapping games wins 5th
 * prize or better. Six drawn numbers can give at most two disjoint games 3
 * matches each, so subtracting the pairwise overlap is exact.
 */
export function spreadPrizeOdds(games = SPREAD_GAME_COUNT): number {
  const bothWin = choose(6, 3) ** 2 / TOTAL;
  return games * SINGLE_GAME_PRIZE_ODDS - choose(games, 2) * bothWin;
}

/** Same chance for games picked independently at random (overlaps allowed). */
export function independentPrizeOdds(games = SPREAD_GAME_COUNT): number {
  return 1 - (1 - SINGLE_GAME_PRIZE_ODDS) ** games;
}

export interface SpreadGame {
  numbers: LottoNumber[];
  /** Null when popularity data is unavailable. */
  popularity: number | null;
}

/**
 * Splits 30 different numbers into 5 games so no number repeats, and among
 * random layouts keeps the one other players are least likely to share.
 * Neither step changes any single game's odds of 1st prize (1 / 8,145,060).
 */
export function generateSpreadGames(
  popularity: PopularityModel | null,
  rng: () => number = createRng(freshSeed()),
): SpreadGame[] {
  let best: SpreadGame[] = [];
  let bestScore = Infinity;
  const attempts = popularity ? SPREAD_POOL_SIZE : 1;

  for (let attempt = 0; attempt < attempts; attempt++) {
    const deck = [...ALL_NUMBERS];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const games = Array.from({ length: SPREAD_GAME_COUNT }, (_, g): SpreadGame => {
      const numbers = deck.slice(g * 6, g * 6 + 6).sort((a, b) => a - b);
      return { numbers, popularity: popularity ? relativePopularity(numbers, popularity) : null };
    });
    const score = games.reduce((s, g) => s + (g.popularity ?? 0), 0);
    if (score < bestScore) {
      best = games;
      bestScore = score;
    }
  }
  return best;
}
