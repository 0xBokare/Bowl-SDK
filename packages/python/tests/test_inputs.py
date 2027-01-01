from unittest import TestCase
from unittest.mock import Mock

from bowl_sdk import Browser


class InputTest(TestCase):
    def test_inputs_reviewed_before_dispatch(self):
        client = Mock()
        browser = Browser(client)
        browser.run_workflow("id", inputs={"records": "[]"})
        client.request.assert_any_call("workflow.support", {"inputsVersion": 1})
        payload = {"workflowId": "id", "inputs": [{"name": "records", "value": "[]"}]}
        client.request.assert_called_with("workflow.validate", payload)
        client.start.assert_called_once_with("workflow.run", payload)

    def test_refused_probe_never_dispatches(self):
        client = Mock()
        client.request.side_effect = ValueError("unsupported")
        with self.assertRaises(ValueError):
            Browser(client).run_workflow("id", inputs={"records": "[]"})
        client.request.assert_called_once_with("workflow.support", {"inputsVersion": 1})
        client.start.assert_not_called()

    def test_legacy_request(self):
        client = Mock()
        client.request.return_value = {"version": 2}
        Browser(client).validate_workflow("id")
        client.request.assert_any_call("workflow.support", None)
        client.request.assert_called_with("workflow.validate", {"workflowId": "id"})


class NamedInputTest(TestCase):
    def test_last_alias_and_limits(self):
        from pathlib import Path

        from bowl_sdk.records import named_inputs

        files = [str(i) for i in range(100)]
        self.assertEqual(named_inputs(files, ["last=100"])["last"], Path("99"))
        with self.assertRaises(ValueError):
            named_inputs(files, ["last=101"])
        with self.assertRaises(ValueError):
            named_inputs(files + ["extra"], [])
