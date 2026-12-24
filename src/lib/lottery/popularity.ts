import { ALL_NUMBERS, type LottoNumber } from "./types";

/**
 * Which numbers other players tend to pick, estimated from published winner
 * counts. This says nothing about which numbers will be drawn: it only
 * affects how many people a pari-mutuel prize would be split with.
 *
 * Idea: when the drawn numbers are popular ones, more tickets than expected
 * land on 3 matches. Regressing log(actual / expected 5th-tier winners) on the
 * six drawn numbers recovers a per-number popularity. A 3-match ticket holds
 * half of the drawn numbers, so a number's effect on a whole ticket is twice
 * its regression coefficient.
 */
export interface SalesRecord {
  drawNumber: number;
  numbers: LottoNumber[];
  /** Tickets sold (sales amount / 1,000 KRW). */
  tickets: number;
  firstWinners: number;
  fifthWinners: number;
}

export interface PopularityValidation {
  trainDraws: [number, number];
  testDraws: [number, number];
  /** Predicted vs actual 5th-tier winner ratio on unseen draws. */
  correlation: number;
  /** Actual / expected 1st-tier winners where the drawn numbers were least popular (bottom quarter). */
  unpopularFirstWinnerRatio: number;
  /** Same, for the most popular quarter. */
  popularFirstWinnerRatio: number;
}

export interface PopularityModel {
  /** Log popularity per number, centered so an average number is 0. */
  weights: Record<LottoNumber, number>;
  drawRange: [number, number];
  validation: PopularityValidation | null;
}

/** Price per game was halved to 1,000 KRW from this draw on. */
export const FIRST_1000_WON_DRAW = 88;
const FIT_WINDOW = 600;
const VALIDATION_WINDOW = 250;
const RIDGE = 2;

const TOTAL_COMBINATIONS = 8_145_060;
const FIFTH_TIER_ODDS = 182_780 / TOTAL_COMBINATIONS; // C(6,3) * C(39,3)

function solve(matrix: number[][], rhs: number[]): number[] {
  const n = rhs.length;
  const m = matrix.map((row, i) => [...row, rhs[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    }
    [m[col], m[pivot]] = [m[pivot], m[col]];
    for (let r = col + 1; r < n; r++) {
      const factor = m[r][col] / m[col][col];
      for (let c = col; c <= n; c++) m[r][c] -= factor * m[col][c];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let value = m[r][n];
    for (let c = r + 1; c < n; c++) value -= m[r][c] * x[c];
    x[r] = value / m[r][r];
  }
  return x;
}

function fifthTierLogRatio(r: SalesRecord): number {
  return Math.log(r.fifthWinners / (r.tickets * FIFTH_TIER_ODDS));
}

function fitWeights(records: SalesRecord[]): Record<LottoNumber, number> {
  const size = ALL_NUMBERS.length;
  const y = records.map(fifthTierLogRatio);
  const meanY = y.reduce((s, v) => s + v, 0) / y.length;
  const base = 6 / size;

  const xtx = Array.from({ length: size }, (_, i) =>
    Array.from({ length: size }, (_, j) => (i === j ? RIDGE : 0)),
  );
  const xty = new Array<number>(size).fill(0);
  records.forEach((record, k) => {
    const row = ALL_NUMBERS.map((n) => (record.numbers.includes(n) ? 1 - base : -base));
    for (let i = 0; i < size; i++) {
      xty[i] += row[i] * (y[k] - meanY);
      for (let j = 0; j < size; j++) xtx[i][j] += row[i] * row[j];
    }
  });

  const beta = solve(xtx, xty).map((b) => b * 2);
  const meanBeta = beta.reduce((s, v) => s + v, 0) / size;
  return Object.fromEntries(
    ALL_NUMBERS.map((n, i) => [n, Math.round((beta[i] - meanBeta) * 1e5) / 1e5]),
  );
}

function logPopularity(numbers: LottoNumber[], weights: Record<LottoNumber, number>): number {
  return numbers.reduce((s, n) => s + weights[n], 0);
}

function correlation(a: number[], b: number[]): number {
  const ma = a.reduce((s, v) => s + v, 0) / a.length;
  const mb = b.reduce((s, v) => s + v, 0) / b.length;
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < a.length; i++) {
    ab += (a[i] - ma) * (b[i] - mb);
    aa += (a[i] - ma) ** 2;
    bb += (b[i] - mb) ** 2;
  }
  return ab / Math.sqrt(aa * bb);
}

function rangeOf(records: SalesRecord[]): [number, number] {
  return [records[0].drawNumber, records[records.length - 1].drawNumber];
}

/** Fits on older draws only, then scores draws the fit has never seen. */
function validate(records: SalesRecord[]): PopularityValidation | null {
  const test = records.slice(-VALIDATION_WINDOW);
  const train = records.slice(-(VALIDATION_WINDOW + FIT_WINDOW), -VALIDATION_WINDOW);
  if (train.length < FIT_WINDOW / 2) return null;

  const weights = fitWeights(train);
  const scored = test
    .map((record) => ({ record, score: logPopularity(record.numbers, weights) }))
    .sort((a, b) => a.score - b.score);
  const quarter = Math.floor(scored.length / 4);
  const firstWinnerRatio = (group: typeof scored) =>
    group.reduce((s, g) => s + g.record.firstWinners, 0) /
    (group.reduce((s, g) => s + g.record.tickets, 0) / TOTAL_COMBINATIONS);
  const round = (v: number) => Math.round(v * 1000) / 1000;

  return {
    trainDraws: rangeOf(train),
    testDraws: rangeOf(test),
    correlation: round(
      correlation(
        scored.map((s) => s.score),
        scored.map((s) => fifthTierLogRatio(s.record)),
      ),
    ),
    unpopularFirstWinnerRatio: round(firstWinnerRatio(scored.slice(0, quarter))),
    popularFirstWinnerRatio: round(firstWinnerRatio(scored.slice(-quarter))),
  };
}

export function fitPopularity(records: SalesRecord[]): PopularityModel | null {
  const usable = records
    .filter((r) => r.drawNumber >= FIRST_1000_WON_DRAW && r.tickets > 0 && r.fifthWinners > 0)
    .sort((a, b) => a.drawNumber - b.drawNumber);
  if (usable.length < 100) return null;
  const recent = usable.slice(-FIT_WINDOW);
  return { weights: fitWeights(recent), drawRange: rangeOf(recent), validation: validate(usable) };
}

/** Estimated buyers of this combination relative to an average one (1 = average). */
export function relativePopularity(numbers: LottoNumber[], model: PopularityModel): number {
  return Math.exp(logPopularity(numbers, model.weights));
}
