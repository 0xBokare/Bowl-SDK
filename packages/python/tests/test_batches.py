from unittest import TestCase

from bowl_sdk import plan_batches, stream_batches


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

    def test_stream(self):
        rows = ({"id": f"A{i:05}", **{f"f{k}": "x" for k in range(19)}} for i in range(1201))
        groups = list(stream_batches(rows, "id"))
        self.assertEqual(groups[-1]["positions"][-1], 1201)
        self.assertEqual(max(len(g["records"]) for g in groups), 28)
        with self.assertRaises(ValueError):
            list(stream_batches([{"id": "X"}, {"id": "X"}], "id", 1))

    def test_upload_budget(self):
        rows = [{"id": f"A{i:03}"} for i in range(100)]
        plan = plan_batches(rows, "id", writes_per_row=7)
        self.assertEqual([len(g["records"]) for g in plan["groups"]], [85, 15])
        self.assertEqual(list(stream_batches(rows, "id", writes_per_row=7)), plan["groups"])
        for invalid in (0, 1, 23, True):
            with self.assertRaises(ValueError):
                plan_batches(rows, "id", writes_per_row=invalid)
