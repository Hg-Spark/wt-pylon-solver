import type {BombingRewardProfile, FixedPylons, PreparedOption, PreparedPylon, QuantityConstraint, SortBy} from "../../types";

export interface SolverInput {
  pylons: PreparedPylon[];
  targetDamage: number;
  rewardProfile: BombingRewardProfile | null;
  top: number;
  maxOverkill: number;
  sortBy: SortBy;
  allowedOptions: ReadonlySet<string> | null;
  damageOverrides: Readonly<Record<string, number>>;
  quantityConstraints: QuantityConstraint[];
  fixedPylons?: Readonly<FixedPylons>;
}

export interface EffectiveOption {
  source: PreparedOption;
  optionId: string;
  damage: number;
  countedBaseDamage: number;
  count: number;
  weightKg: number;
}

export interface Candidate {
  damage: number;
  countedBaseDamage: number;
  weightKg: number;
  weaponCount: number;
  selectionCount: number;
  constraintCounts: Record<string, number>;
  relationChoices: Record<number, string>;
  relationKey: string;
  signature?: string;
  reward?: number | null;
  previous?: Candidate;
  slot?: number;
  option?: EffectiveOption;
}

export interface Relations {
  byId: Map<string, EffectiveOption>;
  slots: Map<string, number>;
  relevant: Set<string>;
}

export interface ConstraintTarget {
  key: string;
  count: number;
  mode: "exact" | "at_least";
  countBy: "selection" | "weapon";
}

export interface ConstraintSet {
  targets: Map<string, ConstraintTarget>;
  byOption: Map<string, ConstraintTarget[]>;
}
