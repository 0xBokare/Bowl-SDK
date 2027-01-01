import json
from unittest import TestCase

from bowl_sdk.submissions import confirmed_prefix, has_receipt, read_submission_csv


class SubmissionTests(TestCase):
    def test_csv(self):
        with self.assertRaises(ValueError):
            read_submission_csv(b"id\r\n\r\n", ["id"])
        header = ["id", "name"]
        raw = 'id,name\r\n1,"आरव, K"\r\n'.encode()
        self.assertEqual(read_submission_csv(raw, header)[0]["name"], "आरव, K")
        for data in [b"id,name\n\n1,A", b"id,name,x\n1,A,B", b'id,name\n1,A"b', b'id,name\n1,"A\nB"']:
            with self.assertRaises(ValueError):
                read_submission_csv(data, header)

    def test_receipt(self):
        ok = dict(visible=True, text="Registered [101]", children=1)
        for rows in [[ok, ok], [dict(ok, text="Not Registered [101]")], [dict(ok, visible=False)]]:
            with self.assertRaises(ValueError):
                has_receipt(dict(rows=rows, more=False), ok["text"])
        self.assertTrue(has_receipt(dict(rows=[ok], more=False), ok["text"]))
        self.assertFalse(has_receipt(dict(rows=[], more=False), ok["text"]))
        with self.assertRaises(ValueError):
            has_receipt(dict(rows=[], more=True), ok["text"])

    def test_resume(self):
        batch = "a" * 64
        states = ["eligible", "duplicate"]

        def line(status, row=1):
            return json.dumps(dict(row=row, status=status, batch=batch)) + "\n"

        valid = line("started") + line("confirmed")
        with self.assertRaises(ValueError):
            confirmed_prefix(valid.replace("{", '{"status":"review",', 1), batch, states)
        self.assertEqual(confirmed_prefix(valid + line("duplicate", 2), batch, states), 2)
        for text in ["", "\n", valid[:-1], line("started"), line("confirmed"), valid + valid, line("review")]:
            with self.assertRaises(ValueError):
                confirmed_prefix(text, batch, states)
