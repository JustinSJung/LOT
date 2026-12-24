import { describe, it, expect } from "vitest";
import { generateSpreadGames, independentPrizeOdds, spreadPrizeOdds } from "./spread";
import { fitPopularity, relativePopularity, type SalesRecord } from "./popularity";
import { randomCombination } from "./monteCarlo";
import { createRng } from "./rng";
import { ALL_NUMBERS } from "./types";

/** Synthetic sales where low numbers are bought more often. */
function makeSales(count: number): SalesRecord[] {
  const rng = createRng(7);
  return Array.from({ length: count }, (_, i) => {
    const numbers = randomCombination(rng);
    const pull = numbers.reduce((s, n) => s + (23 - n) * 0.001, 0);
    const tickets = 100_000_000;
    return {
      drawNumber: 100 + i,
      numbers,
      tickets,
      firstWinners: 12,
      fifthWinners: tickets * (182_780 / 8_145_060) * Math.exp(pull),
    };
  });
}

describe("spread games", () => {
  it("5게임 30개 번호가 하나도 겹치지 않는다", () => {
    for (const model of [null, fitPopularity(makeSales(300))]) {
      const numbers = generateSpreadGames(model, createRng(3)).flatMap((g) => g.numbers);
      expect(numbers).toHaveLength(30);
      expect(new Set(numbers).size).toBe(30);
    }
  });

  it("확률 공식이 814만 조합 전수 계산값과 일치한다", () => {
    expect(spreadPrizeOdds()).toBeCloseTo(0.118679, 5);
    expect(independentPrizeOdds()).toBeLessThan(spreadPrizeOdds());
  });
});

describe("popularity", () => {
  it("인위적으로 넣은 번호별 쏠림을 복원한다", () => {
    const model = fitPopularity(makeSales(600))!;
    expect(model.weights[1]).toBeGreaterThan(model.weights[45]);
    expect(model.weights[1]).toBeCloseTo(0.044, 2);
    const mean = ALL_NUMBERS.reduce((s, n) => s + model.weights[n], 0) / 45;
    expect(mean).toBeCloseTo(0, 4);
    expect(relativePopularity([1, 2, 3, 4, 5, 6], model)).toBeGreaterThan(1);
  });

  it("데이터가 부족하면 추정하지 않는다", () => {
    expect(fitPopularity(makeSales(20))).toBeNull();
  });
});
