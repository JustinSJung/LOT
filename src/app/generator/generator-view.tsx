"use client";

import { useEffect, useMemo, useState } from "react";
import {
  buildScoringContext,
  computeEnsembleScore,
  computeLuckProfile,
  computeNextDrawDateTime,
  computeNextDrawNumber,
  generateCombinations,
  generateSpreadGames,
  scoreCombination,
  type Draw,
  type LottoNumber,
  type LuckProfile,
  type PopularityModel,
  type SpreadGame,
} from "@/lib/lottery";
import {
  getSavedSets,
  saveSet,
  deleteSet,
  computeReadyResults,
  getPendingSets,
  type SavedSet,
} from "@/lib/savedSets";
import { incrementCounter } from "@/lib/achievements";
import { publicAsset } from "@/lib/basePath";
import { GENERATOR_PATHS, type GeneratorPathOption } from "@/lib/generatorPaths";
import { PathCard } from "./path-card";
import { SavedSetsPanel } from "./saved-sets-panel";
import { SpreadGames } from "./spread-games";

type Mode = "spread" | "paths";

const MODES: { value: Mode; label: string; description: string }[] = [
  {
    value: "spread",
    label: "분산 5게임",
    description: "30개 번호를 겹치지 않게 5게임으로 나눕니다.",
  },
  {
    value: "paths",
    label: "5가지 경로",
    description: "과거 통계를 보는 관점별로 한 게임씩 뽑습니다. 재미용입니다.",
  },
];

interface GeneratedEntry {
  path: GeneratorPathOption;
  numbers: LottoNumber[];
  ensembleScore: number;
  luckProfile: LuckProfile;
}

function arraysEqual(a: LottoNumber[], b: LottoNumber[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort((x, y) => x - y);
  const sortedB = [...b].sort((x, y) => x - y);
  return sortedA.every((v, i) => v === sortedB[i]);
}

function formatCountdown(target: Date): string {
  const totalMinutes = Math.max(0, Math.floor((target.getTime() - Date.now()) / 60_000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  return `${days}일 ${hours}시간 ${minutes}분`;
}

export function GeneratorView() {
  const [draws, setDraws] = useState<Draw[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savedSets, setSavedSets] = useState<SavedSet[]>([]);
  const [entries, setEntries] = useState<GeneratedEntry[] | null>(null);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [mode, setMode] = useState<Mode>("spread");
  const [popularity, setPopularity] = useState<PopularityModel | null>(null);
  const [isPopularityReady, setIsPopularityReady] = useState(false);
  const [spreadGames, setSpreadGames] = useState<SpreadGame[] | null>(null);
  // Null until mounted: the static HTML is built once a week, so a round
  // number computed at build time could already be out of date.
  const [nextDraw, setNextDraw] = useState<{ number: number; countdown: string } | null>(null);

  useEffect(() => {
    fetch(publicAsset("data/draws.json"))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: Draw[]) => setDraws(data))
      .catch((err) => setLoadError(String(err.message || err)));

    // Optional: without it the spread mode still works, it just can't rank by popularity.
    fetch(publicAsset("data/popularity.json"))
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PopularityModel | null) => setPopularity(data))
      .catch(() => setPopularity(null))
      .finally(() => setIsPopularityReady(true));

    // Deliberately read localStorage after mount, not from useState's
    // initializer: the static export has no per-user data at build time, so
    // an initializer would mismatch this browser's actual saved sets during
    // hydration. This is the standard "sync from an external store on mount"
    // effect the lint rule's own guidance describes as legitimate.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSavedSets(getSavedSets());
  }, []);

  useEffect(() => {
    function tick() {
      setNextDraw({
        number: computeNextDrawNumber(),
        countdown: formatCountdown(computeNextDrawDateTime()),
      });
    }
    tick();
    const id = setInterval(tick, 15_000);
    return () => clearInterval(id);
  }, []);

  const scoringContext = useMemo(() => (draws ? buildScoringContext(draws) : null), [draws]);

  const readyResults = useMemo(
    () => (draws ? computeReadyResults(savedSets, draws) : []),
    [draws, savedSets],
  );
  const pendingSets = useMemo(
    () => (draws ? getPendingSets(savedSets, draws) : savedSets),
    [draws, savedSets],
  );

  function handleGenerate() {
    if (mode === "spread") {
      setSpreadGames(generateSpreadGames(popularity));
      return;
    }
    if (!draws || !scoringContext) return;
    setIsGenerating(true);
    setExpandedIndex(null);

    // Defer one tick so the "generating" state has a chance to paint before
    // the (synchronous) simulation work runs.
    setTimeout(() => {
      const next = GENERATOR_PATHS.map<GeneratedEntry>((path) => {
        const [combo] = generateCombinations(draws, {
          model: path.model,
          count: 1,
        });
        return {
          path,
          numbers: combo.numbers,
          ensembleScore: combo.ensembleScore,
          luckProfile: computeLuckProfile(combo.numbers, scoringContext),
        };
      });
      setEntries(next);
      setIsGenerating(false);
    }, 30);
  }

  function handleSwap(index: number, slotIndex: number, newNumber: LottoNumber) {
    if (!entries || !scoringContext) return;
    setEntries((prev) => {
      if (!prev) return prev;
      const target = prev[index];
      const updatedNumbers = [...target.numbers];
      updatedNumbers[slotIndex] = newNumber;
      updatedNumbers.sort((a, b) => a - b);

      const breakdown = scoreCombination(updatedNumbers, scoringContext);
      const next = [...prev];
      next[index] = {
        ...target,
        numbers: updatedNumbers,
        ensembleScore: computeEnsembleScore(breakdown),
        luckProfile: computeLuckProfile(updatedNumbers, scoringContext),
      };
      return next;
    });
    incrementCounter("whatIfEdits");
  }

  function handleToggleExpand(index: number) {
    setExpandedIndex((current) => {
      const next = current === index ? null : index;
      if (next !== null) incrementCounter("luckProfilesViewed");
      return next;
    });
  }

  function handleSave(index: number) {
    if (!entries) return;
    const entry = entries[index];
    saveSet({
      numbers: entry.numbers,
      drawNumber: computeNextDrawNumber(),
      pathLabel: entry.path.label,
      model: entry.path.model,
      name: null,
    });
    setSavedSets(getSavedSets());
    incrementCounter("setsSaved");
  }

  function handleSaveSpread(indexes: number[]) {
    if (!spreadGames) return;
    for (const index of indexes) {
      const { numbers } = spreadGames[index];
      if (isSaved(numbers)) continue;
      saveSet({
        numbers,
        drawNumber: computeNextDrawNumber(),
        pathLabel: `분산 ${index + 1}게임`,
        model: "spread",
        name: null,
      });
      incrementCounter("setsSaved");
    }
    setSavedSets(getSavedSets());
  }

  function handleDelete(id: string) {
    deleteSet(id);
    setSavedSets(getSavedSets());
  }

  function isSaved(numbers: LottoNumber[]): boolean {
    return savedSets.some(
      (s) => s.drawNumber === nextDraw?.number && arraysEqual(s.numbers, numbers),
    );
  }

  const isReady = mode === "spread" ? isPopularityReady : draws !== null;
  const hasResult = mode === "spread" ? spreadGames !== null : entries !== null;

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-12">
      <div className="mb-8">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-emerald-400">
          번호 생성기
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-neutral-50 sm:text-3xl">
          내 번호 뽑기
        </h1>
        <p className="mt-2 text-sm text-neutral-400">
          {nextDraw ? `${nextDraw.number}회차 — ${nextDraw.countdown} 후 추첨` : "…"}
        </p>
        <p className="mt-3 text-xs text-neutral-500">
          모든 6/45 조합의 1등 확률은 814만분의 1로 같고, 이 도구는 당첨번호를 예측하지
          않습니다. 추첨 결과는 보통 일요일에 반영됩니다.
        </p>
      </div>

      <SavedSetsPanel readyResults={readyResults} pendingSets={pendingSets} onDelete={handleDelete} />

      {loadError && (
        <p className="mb-6 rounded-lg border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-300">
          회차 데이터를 불러오지 못했습니다: {loadError}
        </p>
      )}

      {!draws && !loadError && (
        <p className="mb-6 text-sm text-neutral-500">회차 데이터를 불러오는 중…</p>
      )}

      <div className="mb-4">
        <div className="grid grid-cols-2 gap-1 rounded-full border border-neutral-800 bg-neutral-900 p-1">
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              aria-pressed={mode === m.value}
              onClick={() => setMode(m.value)}
              className={`rounded-full py-2 text-sm font-medium transition-colors ${
                mode === m.value
                  ? "bg-neutral-700 text-neutral-50"
                  : "text-neutral-400 hover:text-neutral-200"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-center text-xs text-neutral-400">
          {MODES.find((m) => m.value === mode)?.description}
        </p>
      </div>

      <button
        type="button"
        onClick={handleGenerate}
        disabled={!isReady || isGenerating}
        className="w-full rounded-full bg-emerald-500 py-3 text-sm font-semibold text-neutral-950 transition-colors hover:bg-emerald-400 disabled:cursor-default disabled:bg-neutral-700 disabled:text-neutral-400"
      >
        {isGenerating ? "생성 중…" : hasResult ? "다시 뽑기" : "내 번호 뽑기"}
      </button>

      {mode === "spread" && spreadGames && (
        <SpreadGames games={spreadGames} isSaved={isSaved} onSave={handleSaveSpread} />
      )}

      {mode === "paths" && entries && (
        <div className="mt-8 space-y-4">
          {entries.map((entry, index) => (
            <PathCard
              key={entry.path.label}
              path={entry.path}
              numbers={entry.numbers}
              ensembleScore={entry.ensembleScore}
              luckProfile={entry.luckProfile}
              isSaved={isSaved(entry.numbers)}
              isExpanded={expandedIndex === index}
              onToggleExpand={() => handleToggleExpand(index)}
              onSave={() => handleSave(index)}
              onSwap={(slotIndex, newNumber) => handleSwap(index, slotIndex, newNumber)}
            />
          ))}
        </div>
      )}
    </main>
  );
}
