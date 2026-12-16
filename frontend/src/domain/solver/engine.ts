import type {FixedPylons, PreparedPylon, SortBy} from "../../types";
import type {EffectiveOption, Candidate, Relations, ConstraintSet} from "./types.ts";
import {isCompatible, nextConstraintCounts, constraintsSatisfied} from "./validation.ts";
import {compareWeight, solutionSignature} from "./results.ts";

export function buildSuffixMaxDamage(maxDamageBySlot: number[]): number[] {
  const suffix = new Array<number>(maxDamageBySlot.length + 1).fill(0);
  for (let index = maxDamageBySlot.length - 1; index >= 0; index -= 1) {
    suffix[index] = suffix[index + 1] + maxDamageBySlot[index];
  }
  return suffix;
}

export function solveDP(
  initial: Candidate,
  activePylons: PreparedPylon[],
  optionsBySlot: EffectiveOption[][],
  suffixMaxDamage: number[],
  targetDamage: number,
  searchLimit: number,
  constraints: ConstraintSet,
  constraintKeys: string[],
  sortBy: SortBy,
  stateLimit: number,
  relations: Relations,
  fixed: Readonly<FixedPylons>,
): Candidate[] {
  const hasConstraints = constraints.targets.size > 0;
  let states = new Map<string, Candidate[]>();
  states.set(
    hasConstraints
      ? stateKey(0, 0, initial.constraintCounts, constraintKeys, sortBy, "")
      : stateKeyForSort(0, 0, sortBy, ""),
    [initial],
  );

  for (let index = 0; index < activePylons.length; index += 1) {
    const pylon = activePylons[index];
    const options = optionsBySlot[index];
    const remainingMaxDamage = suffixMaxDamage[index + 1];
    const nextStates = new Map<string, Candidate[]>();

    // Preserve the original DP insertion order: carry all viable states first,
    // then append states created by using the current pylon. Stable ordering is
    // relevant when otherwise-equal candidates reach the Top-N cutoff.
    for (const [key, candidates] of states) {
      const stateDamage = candidates[0]?.damage ?? 0;
      if ((!Object.prototype.hasOwnProperty.call(fixed, pylon.slot) || fixed[pylon.slot] === null)
        && (stateDamage >= targetDamage || stateDamage + remainingMaxDamage >= targetDamage)) {
        const compatible = candidates.filter((candidate) => isCompatible(candidate, pylon.slot, null, relations));
        if (compatible.length) nextStates.set(key, compatible);
      }
    }

    for (const candidates of states.values()) {
      for (const candidate of candidates) {
        for (const option of options) {
          if (!isCompatible(candidate, pylon.slot, option, relations)) continue;
          const damage = candidate.damage + option.damage;
          if (damage > searchLimit) continue;
          if (damage < targetDamage && damage + remainingMaxDamage < targetDamage) continue;

          const nextCounts = hasConstraints && fixed[pylon.slot] !== option.optionId
            ? nextConstraintCounts(candidate.constraintCounts, option, constraints)
            : candidate.constraintCounts;
          if (nextCounts === null) continue;

          const nextCandidate = extendCandidate(candidate, pylon.slot, option, nextCounts, relations);
          const nextKey = hasConstraints
            ? stateKey(damage, nextCandidate.countedBaseDamage, nextCounts, constraintKeys, sortBy, nextCandidate.relationKey)
            : stateKeyForSort(damage, nextCandidate.countedBaseDamage, sortBy, nextCandidate.relationKey);
          nextStates.set(
            nextKey,
            insertStateCandidate(
              nextStates.get(nextKey) || [],
              nextCandidate,
              sortBy,
              stateLimit,
            ),
          );
        }
      }
    }
    states = nextStates;
  }

  const result: Candidate[] = [];
  for (const candidates of states.values()) {
    for (const candidate of candidates) {
      if (candidate.damage >= targetDamage
        && (!hasConstraints || constraintsSatisfied(candidate.constraintCounts, constraints.targets))) {
        result.push(candidate);
      }
    }
  }
  return result;
}

function extendCandidate(
  candidate: Candidate,
  slot: number,
  option: EffectiveOption,
  constraintCounts: Record<string, number>,
  relations: Relations,
): Candidate {
  const related = relations.relevant.has(option.optionId);
  return {
    relationChoices: related
      ? {...candidate.relationChoices, [slot]: option.optionId}
      : candidate.relationChoices,
    relationKey: related ? `${candidate.relationKey}|${slot}:${option.optionId}` : candidate.relationKey,
    damage: candidate.damage + option.damage,
    countedBaseDamage: candidate.countedBaseDamage + option.countedBaseDamage,
    weightKg: candidate.weightKg + option.weightKg,
    weaponCount: candidate.weaponCount + option.count,
    selectionCount: candidate.selectionCount + 1,
    constraintCounts,
    previous: candidate,
    slot,
    option,
  };
}

function stateKeyForSort(damage: number, countedBaseDamage: number, sortBy: SortBy, relationKey: string): string {
  const base = sortBy === "high_yield" ? `${damage}|${countedBaseDamage}` : String(damage);
  return `${base}|${relationKey}`;
}

function stateKey(
  damage: number,
  countedBaseDamage: number,
  counts: Record<string, number>,
  constraintKeys: string[],
  sortBy: SortBy,
  relationKey: string,
): string {
  let key = `${stateKeyForSort(damage, countedBaseDamage, sortBy, relationKey)}|`;
  for (let index = 0; index < constraintKeys.length; index += 1) {
    if (index > 0) key += ",";
    const constraintKey = constraintKeys[index];
    key += `${constraintKey}:${counts[constraintKey] || 0}`;
  }
  return key;
}

function insertStateCandidate(
  candidates: Candidate[],
  candidate: Candidate,
  sortBy: SortBy,
  stateLimit: number,
): Candidate[] {
  for (const existing of candidates) {
    if (dominatesState(existing, candidate)) return candidates;
    // Equal-cost permutations of one composition must not consume the Top-N budget.
    // The bucket key already accounts for active relations and quantity constraints.
    if (compareStateCandidate(existing, candidate, sortBy) === 0
        && solutionSignature(existing) === solutionSignature(candidate)) return candidates;
  }

  const kept: Candidate[] = [];
  for (const existing of candidates) {
    if (!dominatesState(candidate, existing)) kept.push(existing);
  }

  let insertAt = kept.length;
  for (let index = 0; index < kept.length; index += 1) {
    if (compareStateCandidate(candidate, kept[index], sortBy) < 0) {
      insertAt = index;
      break;
    }
  }
  kept.splice(insertAt, 0, candidate);
  if (kept.length > stateLimit) kept.length = stateLimit;
  return kept;
}

function dominatesState(left: Candidate, right: Candidate): boolean {
  return left.selectionCount <= right.selectionCount
    && left.weightKg <= right.weightKg
    && left.weaponCount <= right.weaponCount
    && (
      left.selectionCount < right.selectionCount
      || left.weightKg < right.weightKg
      || left.weaponCount < right.weaponCount
    );
}

function compareStateCandidate(
  left: Candidate,
  right: Candidate,
  sortBy: SortBy,
): number {
  let difference: number;

  if (sortBy === "high_yield") {
    // Actual damage and display damage are both part of the state key, so reward
    // and overkill are identical inside this bucket. Only final tie-breakers
    // are needed, and no reward formula is evaluated during DP.
    difference = left.selectionCount - right.selectionCount;
    if (difference !== 0) return difference;
    difference = compareWeight(left, right);
    if (difference !== 0) return difference;
    return left.weaponCount - right.weaponCount;
  }

  if (sortBy === "weight") {
    difference = compareWeight(left, right);
    if (difference !== 0) return difference;
    difference = left.weaponCount - right.weaponCount;
    if (difference !== 0) return difference;
    return left.selectionCount - right.selectionCount;
  }

  difference = left.selectionCount - right.selectionCount;
  if (difference !== 0) return difference;
  difference = compareWeight(left, right);
  if (difference !== 0) return difference;
  return left.weaponCount - right.weaponCount;
}
