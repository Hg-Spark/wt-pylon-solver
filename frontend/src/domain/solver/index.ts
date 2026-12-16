import type {Solution} from "../../types";
import type {SolverInput, EffectiveOption, Candidate} from "./types.ts";
import {buildRelations, supportsAreRequired, buildConstraints, normalizeOption} from "./validation.ts";
import {buildSuffixMaxDamage, solveDP} from "./engine.ts";
import {filterDominatedSolutions, compareSolutionScore, solutionSignature, formatSolution} from "./results.ts";

export type {SolverInput} from "./types";

export function solvePylonLoadout(input: SolverInput): Solution[] {
  const constraints = buildConstraints(input.quantityConstraints);
  const constraintKeys = [...constraints.targets.keys()].sort();
  const resultLimit = Math.max(1, Math.trunc(input.top));
  const fixed = input.fixedPylons || {};
  const availableSlots = new Set(input.pylons.map((pylon) => pylon.slot));
  for (const key of Object.keys(fixed)) {
    const slot = Number(key);
    if (!availableSlots.has(slot)) return [];
    const optionId = fixed[slot];
    if (optionId != null && !input.pylons.find((pylon) => pylon.slot === slot)?.options
      .some((option) => option.option_id === optionId)) return [];
  }
  const activePylons = [...input.pylons].sort((a, b) => a.slot - b.slot);
  const optionsBySlot = activePylons.map((pylon) => pylon.options
    .filter((option) => !Object.prototype.hasOwnProperty.call(fixed, pylon.slot)
      || option.option_id === fixed[pylon.slot])
    .map((option) => normalizeOption(option, input, fixed[pylon.slot] === option.option_id))
    .filter((option): option is EffectiveOption => option !== null));
  const relations = buildRelations(activePylons, optionsBySlot);

  let maxOptionDamage = 0;
  const maxDamageBySlot = optionsBySlot.map((options) => {
    let slotMax = 0;
    for (const option of options) {
      if (option.damage > slotMax) slotMax = option.damage;
      if (option.damage > maxOptionDamage) maxOptionDamage = option.damage;
    }
    return slotMax;
  });

  const targetDamage = Math.max(1, Math.trunc(input.targetDamage));
  const searchLimit = targetDamage + Math.max(0, Math.trunc(input.maxOverkill ?? maxOptionDamage));
  const suffixMaxDamage = buildSuffixMaxDamage(maxDamageBySlot);
  const initialCounts: Record<string, number> = {};
  for (const key of constraintKeys) initialCounts[key] = 0;

  const initial: Candidate = {
    damage: 0,
    countedBaseDamage: 0,
    weightKg: 0,
    weaponCount: 0,
    selectionCount: 0,
    constraintCounts: initialCounts,
    relationChoices: {},
    relationKey: "",
  };

  const finalCandidates = solveDP(
    initial,
    activePylons,
    optionsBySlot,
    suffixMaxDamage,
    targetDamage,
    searchLimit,
    constraints,
    constraintKeys,
    input.sortBy,
    resultLimit,
    relations,
    fixed,
  );

  const solutions = filterDominatedSolutions(
    finalCandidates.filter((candidate) => supportsAreRequired(candidate, fixed)),
    targetDamage,
    input.sortBy,
    input.rewardProfile,
  );
  solutions.sort((left, right) => compareSolutionScore(
    left,
    right,
    targetDamage,
    input.sortBy,
    input.rewardProfile,
  ));

  const unique = new Map<string, Candidate>();
  for (const candidate of solutions) {
    const signature = solutionSignature(candidate);
    if (!unique.has(signature)) unique.set(signature, candidate);
  }

  return [...unique.values()]
    .slice(0, resultLimit)
    .map((candidate) => formatSolution(candidate, targetDamage, input.rewardProfile));
}
