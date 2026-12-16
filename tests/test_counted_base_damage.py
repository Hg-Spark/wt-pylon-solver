import unittest

from datamine.metrics import official_counted_damage


class CountedBaseDamageTests(unittest.TestCase):
    def setUp(self):
        self.weapons = {
            "fuel_tank": {"weaponDamage": 0},
            "rack": {},
            "bomb_a": {"weaponDamage": 250},
            "bomb_b": {"weaponDamage": 125.5},
            "invalid": {"weaponDamage": -10},
        }

    def test_mixed_preset_is_independent_of_entry_order(self):
        items = [("fuel_tank", 1), ("bomb_a", 2), ("rack", 1)]
        for mapping in (dict(items), dict(reversed(items))):
            with self.subTest(mapping=mapping):
                self.assertEqual(official_counted_damage(mapping, self.weapons), 500.0)

    def test_all_damaging_weapon_types_and_counts_are_included(self):
        mapping = {"bomb_a": 2, "bomb_b": 3, "missing": 1}
        self.assertEqual(official_counted_damage(mapping, self.weapons), 876.5)

    def test_non_damaging_or_unknown_entries_contribute_zero(self):
        for mapping in ({}, {"fuel_tank": 2, "rack": 1, "missing": 1, "invalid": 1}):
            with self.subTest(mapping=mapping):
                self.assertEqual(official_counted_damage(mapping, self.weapons), 0.0)

    def test_single_weapon_preserves_existing_damage(self):
        self.assertEqual(official_counted_damage({"bomb_a": 3}, self.weapons), 750.0)

    def test_nonpositive_counts_contribute_zero(self):
        mapping = {"bomb_a": -1, "bomb_b": 0}
        self.assertEqual(official_counted_damage(mapping, self.weapons), 0.0)


if __name__ == "__main__":
    unittest.main()
