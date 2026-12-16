import type {BombingRewardProfile} from "../types";

export function calculateReward(
  damage: number,
  profile: BombingRewardProfile | null,
): number | null {
  if (!profile || damage <= 0) return null;

  const curve = profile.piecewise_linear_table;
  if (curve.length && damage >= curve[0][0]) {
    if (damage >= curve[curve.length - 1][0]) return 10 * curve[curve.length - 1][1];
    for (let index = 1; index < curve.length; index += 1) {
      if (damage <= curve[index][0]) {
        const [x0, y0] = curve[index - 1];
        const [x1, y1] = curve[index];
        return 10 * (y0 + (y1 - y0) * (damage - x0) / (x1 - x0));
      }
    }
  }

  return 10 * Math.min(
    (profile.is_premium ? profile.prem_bombing_reward_mul : 1)
      * (profile.low_reward_constant + profile.low_reward_inverse_damage / damage),
    1,
  ) * (profile.is_fighter ? profile.fighter_bombing_reward_mul : 1);
}
