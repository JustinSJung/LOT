import Link from "next/link";
import { NumberBall } from "@/components/number-ball";
import {
  independentPrizeOdds,
  spreadPrizeOdds,
  type LottoNumber,
  type SpreadGame,
} from "@/lib/lottery";

interface SpreadGamesProps {
  games: SpreadGame[];
  isSaved: (numbers: LottoNumber[]) => boolean;
  onSave: (indexes: number[]) => void;
}

function percent(value: number): string {
  return `${(value * 100).toFixed(2)}%`;
}

/** With ~15 winners a draw, one winner's share moves roughly inversely with popularity. */
function shareLabel(popularity: number): string {
  const change = Math.round((1 / popularity - 1) * 100);
  if (change === 0) return "평균 수준";
  return `평균보다 약 ${Math.abs(change)}% ${change > 0 ? "많음" : "적음"}`;
}

export function SpreadGames({ games, isSaved, onSave }: SpreadGamesProps) {
  const allSaved = games.every((g) => isSaved(g.numbers));

  return (
    <div className="mt-8">
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-5">
        <p className="text-sm text-neutral-300">5게임 중 하나라도 5등 이상일 확률</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums text-neutral-50">
          {percent(spreadPrizeOdds())}
        </p>
        <p className="mt-1 text-xs text-neutral-400">
          무작위 5게임은 {percent(independentPrizeOdds())}입니다. 1등 확률은 어떻게 골라도
          같습니다.{" "}
          <Link href="/methodology/" className="underline hover:text-neutral-200">
            계산 방법
          </Link>
        </p>
      </div>

      <ul className="mt-4 space-y-3">
        {games.map((game, index) => {
          const saved = isSaved(game.numbers);
          return (
            <li
              key={game.numbers.join("-")}
              className="rounded-xl border border-neutral-800 bg-neutral-900 p-4 sm:p-5"
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-neutral-50">{index + 1}게임</h3>
                <button
                  type="button"
                  onClick={() => onSave([index])}
                  disabled={saved}
                  className="text-xs font-medium text-emerald-400 hover:text-emerald-300 disabled:cursor-default disabled:text-neutral-500"
                >
                  {saved ? "저장됨" : "저장"}
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 sm:gap-2">
                {game.numbers.map((n, i) => (
                  <NumberBall key={n} number={n} revealDelayMs={i * 70} className="max-sm:h-10 max-sm:w-10" />
                ))}
              </div>
              {game.popularity !== null && (
                <p className="mt-3 text-xs text-neutral-400">
                  1등일 때 예상 당첨금: {shareLabel(game.popularity)}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={() => onSave(games.map((_, i) => i))}
        disabled={allSaved}
        className="mt-4 w-full rounded-full border border-neutral-700 py-3 text-sm font-semibold text-neutral-100 transition-colors hover:border-neutral-500 disabled:cursor-default disabled:text-neutral-500"
      >
        {allSaved ? "5게임 저장됨" : "5게임 모두 저장"}
      </button>
    </div>
  );
}
