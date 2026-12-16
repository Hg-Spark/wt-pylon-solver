import assert from "node:assert/strict";
import {test} from "node:test";
import {solvePylonLoadout} from "../src/domain/solver/index.ts";
import {prepareOption} from "../src/domain/options.ts";

const option = (slot, name, damage, extra = {}) => ({
  option_id: name,
  weapon_id: name,
  weapon_display_name: name,
  count: 1,
  damage,
  counted_base_damage: damage,
  weight_kg: 1,
  ...extra,
});
const pylon = (slot, ...options) => ({slot, options});
function solve(pylons, targetDamage, extra = {}) {
  return solvePylonLoadout({
    pylons, targetDamage, rewardProfile: null,
    top: 20, maxOverkill: 0, sortBy: "weapons",
    allowedOptions: new Set(
      pylons.flatMap((p) => p.options.filter((o) => !o.support).map((o) => o.option_id))),
    damageOverrides: {}, quantityConstraints: [], ...extra,
  });
}
const names = (solution) => new Set(solution.selections?.map((s) => s.option_id));

test("equal permutations do not displace a distinct second result", () => {
  const rows = [pylon(1, option(1, "a1", 1, {weapon_id: "A"})),
    pylon(2, option(2, "a2", 1, {weapon_id: "A"}), option(2, "B", 1))];
  for (const sortBy of ["weight", "high_yield", "weapons"]) {
    const results = solve(rows, 1, {top: 2, sortBy});
    assert.deepEqual(results.map((s) => s.selections[0].weapon_id), ["A", "B"]);
  }
});

test("unknown weight cannot win as zero and stays unknown when returned", () => {
  const a = prepareOption(option(1, "A", 1, {weight_kg: null}));
  const b = prepareOption(option(1, "B", 1));
  assert.equal(solve([pylon(1, a, b)], 1, {sortBy: "weight"})[0].total_weight_kg, 1);
  assert.equal(solve([pylon(1, a)], 1)[0].total_weight_kg, null);
});

test("banned pairs are rejected without losing same-damage valid alternatives", () => {
  const pylons = [
    pylon(1, option(1, "A", 100, {banned_option_ids: ["B"]}), option(1, "C", 100)),
    pylon(2, option(2, "B", 100)),
  ];
  const results = solve(pylons, 200);
  assert.ok(results.length > 0);
  assert.ok(results.every((r) => names(r).has("C") && names(r).has("B") && !names(r).has("A")));
  const reversed = [
    pylon(1, option(1, "A", 100)),
    pylon(2, option(2, "B", 100, {banned_option_ids: ["A"]})),
  ];
  assert.deepEqual(solve(reversed, 200), []);
  assert.deepEqual(solve(reversed, 200, {fixedPylons: {1: "A", 2: "B"}}), []);
});

test("dependency in a later slot automatically selects a zero-damage pod", () => {
  const pylons = [
    pylon(1, option(1, "GBU", 100, {required_option_ids: ["POD"]})),
    pylon(2, option(2, "POD", 0, {support: true, counted_base_damage: 0})),
  ];
  const results = solve(pylons, 100);
  assert.ok(results.length > 0);
  assert.ok(results.every((r) => names(r).has("GBU") && names(r).has("POD")));
  assert.deepEqual(solve(pylons, 100, {fixedPylons: {2: null}}), []);
});

test("dependency in an earlier slot requires preselecting its pod", () => {
  const pylons = [
    pylon(1, option(1, "POD", 0, {support: true, counted_base_damage: 0})),
    pylon(2, option(2, "MISSILE", 100, {required_option_ids: ["POD"]})),
  ];
  const results = solve(pylons, 100);
  assert.ok(results.length > 0);
  assert.ok(results.every((r) => names(r).has("MISSILE") && names(r).has("POD")));
});

test("non-required support stores are absent from results", () => {
  const pylons = [
    pylon(1, option(1, "POD", 0, {support: true, counted_base_damage: 0})),
    pylon(2, option(2, "BOMB", 100)),
  ];
  const results = solve(pylons, 100);
  assert.ok(results.length > 0);
  assert.ok(results.every((r) => !names(r).has("POD")));
  const fixedResults = solve(pylons, 100, {fixedPylons: {1: "POD"}});
  assert.ok(fixedResults.length > 0);
  assert.ok(fixedResults.every((r) => names(r).has("POD") && names(r).has("BOMB")));
});

test("fixed preset stays in its slot despite allowed-weapon filtering", () => {
  const pylons = [
    pylon(1, option(1, "A", 100)),
    pylon(2, option(2, "B", 100)),
  ];
  const results = solve(pylons, 200, {
    allowedOptions: new Set(["B"]),
    fixedPylons: {1: "A"},
  });
  assert.ok(results.length > 0);
  assert.ok(results.every((r) => r.selections.some((s) => s.option_id === "A" && s.slot === 1)));
  assert.ok(results.every((r) => names(r).has("B")));
});

test("fixed empty slot is never filled", () => {
  const pylons = [
    pylon(1, option(1, "A", 100)),
    pylon(2, option(2, "B", 100)),
  ];
  assert.deepEqual(solve(pylons, 200, {fixedPylons: {1: null}}), []);
  const results = solve(pylons, 100, {fixedPylons: {1: null}});
  assert.ok(results.length > 0);
  assert.ok(results.every((r) => !names(r).has("A") && names(r).has("B")));
});

test("at-least quantity counts only added weapons, never pinned weapons", () => {
  const pylons = [
    pylon(1, option(1, "PIN", 100, {weapon_id: "bomb", count: 2})),
    pylon(2, option(2, "NEW", 100, {weapon_id: "bomb", count: 2})),
  ];
  const quantityConstraints = [{
    constraint_id: "bomb", option_ids: ["PIN", "NEW"],
    count_by: "weapon", count: 2, mode: "at_least",
  }];
  const results = solve(pylons, 100, {
    fixedPylons: {1: "PIN"}, quantityConstraints, maxOverkill: 100,
  });
  assert.ok(results.length > 0);
  assert.ok(results.every((r) => names(r).has("PIN") && names(r).has("NEW")));
  assert.deepEqual(solve(pylons, 100, {
    fixedPylons: {1: "PIN", 2: null}, quantityConstraints,
  }), []);
});

test("exact additional quantity ignores fixed mount and requires the specified new count", () => {
  const pylons = [
    pylon(1, option(1, "PIN", 100, {count: 2})),
    pylon(2, option(2, "NEW", 100, {count: 2})),
    pylon(3, option(3, "EXTRA", 100, {count: 1})),
  ];
  const quantityConstraints = [{
    constraint_id: "bomb", option_ids: ["PIN", "NEW", "EXTRA"],
    count_by: "weapon", count: 2, mode: "exact",
  }];
  const results = solve(pylons, 100, {
    fixedPylons: {1: "PIN"}, quantityConstraints, maxOverkill: 200,
  });
  assert.ok(results.length > 0);
  assert.ok(results.every((r) => names(r).has("PIN") && names(r).has("NEW") && !names(r).has("EXTRA")));

  // All three mounts can reach the target, but exceed the exact added count.
  assert.ok(solve(pylons, 300, {fixedPylons: {1: "PIN"}}).length > 0);
  assert.deepEqual(solve(pylons, 300, {fixedPylons: {1: "PIN"}, quantityConstraints}), []);
});

test("a fixed weapon still receives its required support pod", () => {
  const pylons = [
    pylon(1, option(1, "GBU", 100, {required_option_ids: ["POD"]})),
    pylon(2, option(2, "POD", 0, {support: true, counted_base_damage: 0})),
  ];
  const results = solve(pylons, 100, {fixedPylons: {1: "GBU"}});
  assert.ok(results.length > 0);
  assert.ok(results.every((r) => names(r).has("GBU") && names(r).has("POD")));
  assert.deepEqual(solve(pylons, 100, {fixedPylons: {1: "GBU", 2: null}}), []);
});

test("invalid fixed preset cannot silently disappear", () => {
  const pylons = [pylon(1, option(1, "A", 100)), pylon(2, option(2, "B", 100))];
  assert.deepEqual(solve(pylons, 100, {fixedPylons: {1: "MISSING"}}), []);
});

test("fixed air-to-air or other non-bombing stores consume a station", () => {
  const pylons = [
    pylon(1, option(1, "AAM", 0, {weapon_subcategory: "air_to_air"})),
    pylon(2, option(2, "BOMB", 100)),
  ];
  const results = solve(pylons, 100, {fixedPylons: {1: "AAM"}});
  assert.ok(results.length > 0);
  assert.ok(results.every((r) => names(r).has("AAM") && names(r).has("BOMB")));
  assert.deepEqual(results[0].selections.map((item) => item.slot), [1, 2]);

  const unknown = [
    pylon(1, option(1, "UNKNOWN", null)),
    pylon(2, option(2, "BOMB", 100)),
  ];
  const kept = solve(unknown, 100, {fixedPylons: {1: "UNKNOWN"}});
  assert.ok(kept.length > 0);
  assert.ok(kept.every((r) => names(r).has("UNKNOWN")));
});

test("mixed quantity constraints exclude fixed mounts and retain required support", () => {
  const pylons = [
    pylon(1, option(1, "PIN", 10, {count: 2})),
    pylon(2, option(2, "GBU", 100, {count: 2, required_option_ids: ["POD"]})),
    pylon(3, option(3, "POD", 0, {support: true, counted_base_damage: 0})),
    pylon(4, option(4, "RKT", 40)),
  ];
  const quantityConstraints = [
    {constraint_id: "bombs", option_ids: ["PIN", "GBU"], count_by: "weapon", count: 2, mode: "exact"},
    {option_id: "RKT", count_by: "selection", count: 1, mode: "at_least"},
  ];
  // The pinned mount alone meets the damage target; both constraints must
  // independently require the extra selections.
  const result = solve(pylons, 10, {
    fixedPylons: {1: "PIN"}, quantityConstraints, maxOverkill: 140,
  });
  assert.ok(result.length > 0);
  assert.ok(result.every((solution) =>
    ["PIN", "GBU", "POD", "RKT"].every((id) => names(solution).has(id))));

  const impossible = quantityConstraints.map((constraint) =>
    constraint.constraint_id === "bombs" ? {...constraint, count: 1} : constraint);
  assert.deepEqual(solve(pylons, 10, {
    fixedPylons: {1: "PIN"}, quantityConstraints: impossible, maxOverkill: 140,
  }), []);
});
