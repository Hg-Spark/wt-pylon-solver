import type {FixedPylons, PreparedOption, PreparedPylon, QuantityConstraint} from "../../types";
import type {
  SolverInput, EffectiveOption, Candidate, Relations, ConstraintTarget, ConstraintSet,
} from "./types.ts";

export function buildRelations(pylons: PreparedPylon[], optionsBySlot: EffectiveOption[][]): Relations {
  const byId = new Map<string, EffectiveOption>();
  const slots = new Map<string, number>();
  const relevant = new Set<string>();
  for (let i = 0; i < pylons.length; i++) {
    for (const option of optionsBySlot[i]) {
      byId.set(option.optionId, option);
      slots.set(option.optionId, pylons[i].slot);
    }
  }
  // Only relations between currently available options affect DP state identity.
  for (const option of byId.values()) {
    const required = option.source.required_option_ids || [];
    const banned = option.source.banned_option_ids || [];
    for (const id of [...required, ...banned]) {
      if (!byId.has(id)) continue;
      relevant.add(option.optionId);
      relevant.add(id);
    }
  }
  return {byId, slots, relevant};
}

export function isCompatible(
  candidate: Candidate,
  slot: number,
  option: EffectiveOption | null,
  relations: Relations,
): boolean {
  const id = option?.optionId;
  for (const priorId of Object.values(candidate.relationChoices)) {
    const prior = relations.byId.get(priorId);
    if (prior?.source.required_option_ids?.some((requiredId) =>
      relations.slots.get(requiredId) === slot && requiredId !== id)) return false;
    if (id && (prior?.source.banned_option_ids?.includes(id)
      || option?.source.banned_option_ids?.includes(priorId))) return false;
  }
  if (!option) return true;
  for (const requiredId of option.source.required_option_ids || []) {
    const requiredSlot = relations.slots.get(requiredId);
    if (requiredSlot == null) return false;
    if (requiredSlot === slot && requiredId !== id) return false;
    if (requiredSlot < slot && candidate.relationChoices[requiredSlot] !== requiredId) return false;
  }
  return true;
}

export function supportsAreRequired(candidate: Candidate, fixed: Readonly<FixedPylons>): boolean {
  const used = new Set<string>();
  const required = new Set<string>();
  for (let current: Candidate | undefined = candidate; current; current = current.previous) {
    if (!current.option) continue;
    if (current.option.source.support && fixed[current.slot ?? -1] !== current.option.optionId) {
      used.add(current.option.optionId);
    }
    for (const id of current.option.source.required_option_ids || []) required.add(id);
  }
  return [...used].every((id) => required.has(id));
}

export function buildConstraints(quantityConstraints: QuantityConstraint[]): ConstraintSet {
  const targets = new Map<string, ConstraintTarget>();
  const byOption = new Map<string, ConstraintTarget[]>();

  for (const constraint of quantityConstraints) {
    if (constraint.count < 1 || constraint.count > 64) continue;
    const optionIds = constraint.option_ids?.length
      ? constraint.option_ids.map(String)
      : constraint.option_id
        ? [String(constraint.option_id)]
        : [];
    if (!optionIds.length) continue;

    const key = String(constraint.constraint_id || constraint.option_id || optionIds.join("|"));
    const target: ConstraintTarget = {
      key,
      count: constraint.count,
      mode: constraint.mode,
      countBy: constraint.count_by === "weapon" ? "weapon" : "selection",
    };
    targets.set(key, target);

    for (const optionId of optionIds) {
      const bucket = byOption.get(optionId);
      if (bucket) bucket.push(target);
      else byOption.set(optionId, [target]);
    }
  }

  return {targets, byOption};
}

export function normalizeOption(source: PreparedOption, input: SolverInput, fixed = false): EffectiveOption | null {
  const optionId = String(source.option_id || "");
  if (!optionId) return null;
  if (input.allowedOptions && !input.allowedOptions.has(optionId) && !source.support && !fixed) return null;

  const hasOverride = Object.prototype.hasOwnProperty.call(input.damageOverrides, optionId);
  const damage = hasOverride ? input.damageOverrides[optionId] : source.damage;
  if (damage == null || !Number.isFinite(damage)) {
    if (!fixed) return null;
  } else if (damage <= 0 && !source.support && !fixed) {
    return null;
  }

  const countedBaseDamage = source.counted_base_damage;

  return {
    source,
    optionId,
    // A pinned non-bombing store must occupy its station even with no base damage.
    damage: damage != null && Number.isFinite(damage) ? Math.max(0, Number(damage)) : 0,
    countedBaseDamage: Math.max(0, Number(countedBaseDamage)),
    count: source.count,
    // Unknown totals sort after known ones and are serialized as null.
    weightKg: source.weight_known === false || source.weight_kg == null ? Infinity : source.weight_kg,
  };
}

export function nextConstraintCounts(
  current: Record<string, number>,
  option: EffectiveOption,
  constraints: ConstraintSet,
): Record<string, number> | null {
  const targets = constraints.byOption.get(option.optionId);
  if (!targets?.length) return current;

  let next: Record<string, number> | null = null;
  for (const target of targets) {
    const increment = target.countBy === "weapon" ? Math.max(option.count, 1) : 1;
    const nextCount = (current[target.key] || 0) + increment;
    if (target.mode === "exact" && nextCount > target.count) return null;
    if (!next) next = {...current};
    next[target.key] = Math.min(nextCount, target.count);
  }
  return next || current;
}

export function constraintsSatisfied(
  current: Record<string, number>,
  constraints: Map<string, ConstraintTarget>,
): boolean {
  for (const [key, target] of constraints) {
    const count = current[key] || 0;
    if (target.mode === "exact" ? count !== target.count : count < target.count) return false;
  }
  return true;
}
