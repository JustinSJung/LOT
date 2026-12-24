"use client";

import { useState } from "react";
import { NumberBall } from "@/components/number-ball";
import { PRIZE_LABELS } from "@/lib/lottery";
import type { SavedSet, SavedSetResult } from "@/lib/savedSets";

interface SavedSetsPanelProps {
  readyResults: SavedSetResult[];
  pendingSets: SavedSet[];
  onDelete: (id: string) => void;
}

const VISIBLE_RESULTS = 2;

function DeleteButton({ onDelete }: { onDelete: () => void }) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="shrink-0 text-xs text-neutral-400 hover:text-neutral-200"
      >
        삭제
      </button>
    );
  }
  return (
    <span className="flex shrink-0 gap-3 text-xs">
      <button type="button" onClick={onDelete} className="font-medium text-red-400 hover:text-red-300">
        삭제하기
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="text-neutral-400 hover:text-neutral-200"
      >
        취소
      </button>
    </span>
  );
}

export function SavedSetsPanel({ readyResults, pendingSets, onDelete }: SavedSetsPanelProps) {
  const [showAll, setShowAll] = useState(false);
  if (readyResults.length === 0 && pendingSets.length === 0) return null;

  const visibleResults = showAll ? readyResults : readyResults.slice(0, VISIBLE_RESULTS);
  const hiddenCount = readyResults.length - visibleResults.length;

  return (
    <div className="mb-8 space-y-3">
      {visibleResults.map((result) => (
        <div
          key={result.savedSet.id}
          className="rounded-xl border border-emerald-700/50 bg-emerald-950/30 p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-400">
              결과가 도착했어요
            </p>
            <DeleteButton onDelete={() => onDelete(result.savedSet.id)} />
          </div>
          <p className="mt-1 text-sm text-neutral-300">
            {result.savedSet.name ?? result.savedSet.pathLabel} — {result.savedSet.drawNumber}회차
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-neutral-500">내 번호</span>
            {result.savedSet.numbers.map((n) => (
              <NumberBall key={n} number={n} size="sm" />
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-xs text-neutral-500">실제 당첨번호</span>
            {result.actualNumbers.map((n) => (
              <NumberBall key={n} number={n} size="sm" />
            ))}
            <span className="text-xs text-neutral-500">+</span>
            <NumberBall number={result.actualBonus} size="sm" />
          </div>

          <p className="mt-3 text-sm font-medium text-neutral-100">
            {result.matches}개 번호 일치 — {PRIZE_LABELS[result.prizeTier]}
          </p>
        </div>
      ))}

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="w-full rounded-lg border border-neutral-800 py-2 text-xs text-neutral-400 hover:text-neutral-200"
        >
          지난 결과 {hiddenCount}개 더 보기
        </button>
      )}

      {pendingSets.map((set) => (
        <div key={set.id} className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-4">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs text-neutral-400">
              {set.name ?? set.pathLabel} — {set.drawNumber}회차로 저장됨
            </p>
            <DeleteButton onDelete={() => onDelete(set.id)} />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {set.numbers.map((n) => (
              <NumberBall key={n} number={n} size="sm" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
