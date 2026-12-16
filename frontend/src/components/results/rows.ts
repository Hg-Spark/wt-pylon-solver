import type {Solution} from "../../types";
import {loadoutText, weaponTypeCount} from "../../domain/loadout";

export interface ResultRow {
  id: string;
  rank: number;
  damage: number | null;
  reward: number | null;
  total_weight_kg: number | null;
  slot_count: number | null;
  weapon_type_count: number;
  loadout_description: string;
  solution: Solution;
}

export function resultRow(solution: Solution, index: number): ResultRow {
  return {
    id: solution.id,
    rank: index + 1,
    damage: solution.damage ?? null,
    reward: solution.reward ?? null,
    total_weight_kg: solution.total_weight_kg ?? null,
    slot_count: solution.slot_count ?? solution.selections?.length ?? null,
    weapon_type_count: weaponTypeCount(solution),
    loadout_description: loadoutText(solution),
    solution,
  };
}
