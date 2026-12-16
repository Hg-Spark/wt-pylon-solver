import type {BombingRewardProfile, Selection, Solution, SortBy} from "../../types";
import {calculateReward} from "../reward.ts";
import type {EffectiveOption, Candidate} from "./types.ts";

export function compareWeight(left: Candidate, right: Candidate): number {
  return left.weightKg === right.weightKg ? 0 : left.weightKg - right.weightKg;
}

export function filterDominatedSolutions(
  candidates: Candidate[],
  targetDamage: number,
  sortBy: SortBy,
  rewardProfile: BombingRewardProfile | null,
): Candidate[] {
  const ordered = [...candidates];
  ordered.sort((left, right) => compareSolutionDominance(
    left,
    right,
    targetDamage,
    sortBy,
    rewardProfile,
  ));

  const filtered: Candidate[] = [];
  for (const candidate of ordered) {
    let dominated = false;
    for (const existing of filtered) {
      if (dominatesSolution(existing, candidate, targetDamage, sortBy, rewardProfile)) {
        dominated = true;
        break;
      }
    }
    if (dominated) continue;

    let writeIndex = 0;
    for (let readIndex = 0; readIndex < filtered.length; readIndex += 1) {
      const existing = filtered[readIndex];
      if (!dominatesSolution(candidate, existing, targetDamage, sortBy, rewardProfile)) {
        filtered[writeIndex] = existing;
        writeIndex += 1;
      }
    }
    filtered.length = writeIndex;
    filtered.push(candidate);
  }
  return filtered;
}

function dominatesSolution(
  left: Candidate,
  right: Candidate,
  targetDamage: number,
  sortBy: SortBy,
  rewardProfile: BombingRewardProfile | null,
): boolean {
  const leftOverkill = left.damage - targetDamage;
  const rightOverkill = right.damage - targetDamage;

  if (sortBy === "high_yield") {
    const leftReward = candidateReward(left, rewardProfile);
    const rightReward = candidateReward(right, rewardProfile);
    if (leftReward == null || rightReward == null) return false;
    return leftReward >= rightReward
      && leftOverkill <= rightOverkill
      && left.selectionCount <= right.selectionCount
      && left.weightKg <= right.weightKg
      && left.weaponCount <= right.weaponCount
      && (
        leftReward > rightReward
        || leftOverkill < rightOverkill
        || left.selectionCount < right.selectionCount
        || left.weightKg < right.weightKg
        || left.weaponCount < right.weaponCount
      );
  }

  return left.selectionCount <= right.selectionCount
    && leftOverkill <= rightOverkill
    && left.weightKg <= right.weightKg
    && left.weaponCount <= right.weaponCount
    && (
      left.selectionCount < right.selectionCount
      || leftOverkill < rightOverkill
      || left.weightKg < right.weightKg
      || left.weaponCount < right.weaponCount
    );
}

function compareSolutionDominance(
  left: Candidate,
  right: Candidate,
  targetDamage: number,
  sortBy: SortBy,
  rewardProfile: BombingRewardProfile | null,
): number {
  if (sortBy === "high_yield") {
    const difference = compareRewardDescending(left, right, rewardProfile);
    if (difference !== 0) return difference;
  }

  let difference = left.selectionCount - right.selectionCount;
  if (difference !== 0) return difference;
  difference = (left.damage - targetDamage) - (right.damage - targetDamage);
  if (difference !== 0) return difference;
  difference = compareWeight(left, right);
  if (difference !== 0) return difference;
  return left.weaponCount - right.weaponCount;
}

export function compareSolutionScore(
  left: Candidate,
  right: Candidate,
  targetDamage: number,
  sortBy: SortBy,
  rewardProfile: BombingRewardProfile | null,
): number {
  const leftOverkill = left.damage - targetDamage;
  const rightOverkill = right.damage - targetDamage;

  if (sortBy === "weapons") {
    let difference = left.selectionCount - right.selectionCount;
    if (difference !== 0) return difference;
    difference = leftOverkill - rightOverkill;
    if (difference !== 0) return difference;
    difference = compareWeight(left, right);
    if (difference !== 0) return difference;
    return left.weaponCount - right.weaponCount;
  }

  if (sortBy === "weight") {
    let difference = compareWeight(left, right);
    if (difference !== 0) return difference;
    difference = left.weaponCount - right.weaponCount;
    if (difference !== 0) return difference;
    difference = leftOverkill - rightOverkill;
    if (difference !== 0) return difference;
    return left.selectionCount - right.selectionCount;
  }

  let difference = compareRewardDescending(left, right, rewardProfile);
  if (difference !== 0) return difference;
  difference = left.selectionCount - right.selectionCount;
  if (difference !== 0) return difference;
  difference = compareWeight(left, right);
  if (difference !== 0) return difference;
  difference = leftOverkill - rightOverkill;
  if (difference !== 0) return difference;
  return left.weaponCount - right.weaponCount;
}

function compareRewardDescending(
  left: Candidate,
  right: Candidate,
  rewardProfile: BombingRewardProfile | null,
): number {
  const leftReward = candidateReward(left, rewardProfile);
  const rightReward = candidateReward(right, rewardProfile);
  if (leftReward == null) return rightReward == null ? 0 : 1;
  if (rightReward == null) return -1;
  return rightReward - leftReward;
}

function candidateReward(
  candidate: Candidate,
  rewardProfile: BombingRewardProfile | null,
): number | null {
  if (candidate.reward !== undefined) return candidate.reward;
  candidate.reward = calculateReward(candidate.countedBaseDamage, rewardProfile);
  return candidate.reward;
}

function toSelection(option: EffectiveOption, slot: number): Selection {
  return {
    option_id: option.optionId,
    slot,
    support: option.source.support || undefined,
    weapon_id: option.source.weapon_id,
    weapon_display_name: option.source.displayName,
    count: option.count,
    damage: option.damage,
  };
}

export function solutionSignature(candidate: Candidate): string {
  if (candidate.signature !== undefined) return candidate.signature;
  const counts = new Map<string, number>();
  let current: Candidate | undefined = candidate;
  while (current) {
    if (current.option) {
      const source = current.option.source;
      const key = String(source.weapon_id || source.displayName || current.option.optionId);
      counts.set(key, (counts.get(key) || 0) + Math.max(1, current.option.count));
    }
    current = current.previous;
  }

  candidate.signature = JSON.stringify(
    [...counts.entries()].sort(([left], [right]) => left.localeCompare(right)),
  );
  return candidate.signature;
}

export function formatSolution(
  candidate: Candidate,
  targetDamage: number,
  rewardProfile: BombingRewardProfile | null,
): Solution {
  const selected = selections(candidate);
  const weaponCounts: Record<string, number> = {};
  for (const selection of selected) {
    const name = selection.weapon_display_name || selection.weapon_id || "未知挂载";
    weaponCounts[name] = (weaponCounts[name] || 0) + Number(selection.count || 1);
  }
  return {
    id: solutionSignature(candidate),
    damage: candidate.damage,
    counted_base_damage: candidate.countedBaseDamage,
    overkill: candidate.damage - targetDamage,
    reward: candidateReward(candidate, rewardProfile),
    total_weight_kg: Number.isFinite(candidate.weightKg) ? Math.round(candidate.weightKg * 10) / 10 : null,
    slot_count: candidate.selectionCount,
    weapon_count: candidate.weaponCount,
    weapon_counts: weaponCounts,
    selections: selected,
  };
}

function selections(candidate: Candidate): Selection[] {
  const result: Selection[] = [];
  let current: Candidate | undefined = candidate;
  while (current) {
    if (current.option && current.slot != null) result.push(toSelection(current.option, current.slot));
    current = current.previous;
  }
  return result.reverse();
}
