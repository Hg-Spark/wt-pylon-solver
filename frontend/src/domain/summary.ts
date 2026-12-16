import type {BombingRewardProfile, FixedPylons, PreparedOption} from "../types";
import {calculateReward} from "./reward.ts";

export function summarizeInitial(
  fixedPylons: Readonly<FixedPylons>,
  optionById: ReadonlyMap<string, PreparedOption>,
  damageOverrides: Readonly<Record<string, number>>,
  rewardProfile: BombingRewardProfile | null,
) {
  let damage = 0;
  let countedBaseDamage = 0;
  let weightKg = 0;
  let damageKnown = true;
  let weightKnown = true;
  let slotCount = 0;
  for (const optionId of Object.values(fixedPylons)) {
    if (optionId == null) continue;
    const option = optionById.get(optionId);
    if (!option) continue;
    const actual = Object.prototype.hasOwnProperty.call(damageOverrides, optionId)
      ? damageOverrides[optionId] : option.damage;
    if (actual == null || !Number.isFinite(actual)) damageKnown = false;
    else damage += actual;
    countedBaseDamage += option.counted_base_damage;
    weightKg += option.weight_kg;
    if (!option.weight_known) weightKnown = false;
    slotCount += 1;
  }
  return {
    damage: damageKnown ? damage : null,
    counted_base_damage: countedBaseDamage,
    total_weight_kg: weightKnown ? Math.round(weightKg * 10) / 10 : null,
    reward: calculateReward(countedBaseDamage, rewardProfile),
    slot_count: slotCount,
  };
}
