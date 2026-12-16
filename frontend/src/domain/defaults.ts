import type {SortBy} from "../types";

export const DEFAULTS = {
  targetDamage: 23310,
  top: 10,
  maxOverkill: 5000,
  sortBy: "high_yield" as SortBy,
} as const;

export function safeInteger(value: number, fallback: number, minimum: number): number {
  return Number.isInteger(Number(value)) && Number(value) >= minimum ? Number(value) : fallback;
}
