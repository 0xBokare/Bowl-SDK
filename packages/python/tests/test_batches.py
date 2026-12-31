from unittest import TestCase

from bowl_sdk import plan_batches


class BatchTest(TestCase):
    def test_groups(self):
        rows = [{"id": str(i)} for i in range(204)]
        rows[0]["id"] = rows[1]["id"]
        rows[2]["id"] = ""
        plan = plan_batches(rows, "id")
        self.assertEqual(plan["rejected"], [1, 2, 3])
        self.assertEqual([len(g["records"]) for g in plan["groups"]], [100, 100, 1])
        self.assertEqual(plan["groups"][-1]["positions"], [204])
        with self.assertRaises(ValueError):
            plan_batches(rows, "id", 101)

    def test_unicode(self):
        rows = [{"id": str(i), "name": "म" * 120} for i in range(100)]
        self.assertEqual(len(plan_batches(rows, "id")["groups"]), 2)
