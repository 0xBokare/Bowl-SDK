# Automation first · development SDK

[Alpha 2 installation, offline CSV calculations and active-tab scripts](alpha-2.md)

Use the matching browser pin in protocol/pin.json. Both clients require an explicitly approved local session. The JavaScript tarball includes bowl-session. The separate bowl launcher ships in the browser checkout and the Alpha 2 examples ZIP. Install the tarball in a user-owned npm prefix and add its bin directory to PATH. Node 22+ and Python 3.10+ remain supported.

Use Browser.current() once in a trusted script launched for the active page. It reads a one-use pairing request from descriptor 3. Use Browser.connect with the socket and instance for a separately launched program. Never put the pairing code in command arguments. Close Python connections with a context manager and await disconnect() in a JavaScript finally block.

## Test the active tab on a public page

Use the [matching browser checkout](https://github.com/0xBokare/Bowl/tree/phase-17/automation-first) at the revision in protocol/pin.json. Follow its [Linux setup](https://github.com/0xBokare/Bowl/blob/phase-17/automation-first/docs/script-runner.md) to install both SDKs in a clean project. The public examples are in the browser checkout. The SDK examples named active.py and active.mjs are shorter title-only examples.

From the Linux terminal used for setup, with BOWL_SOURCE pointing to the browser checkout, copy the examples to a new folder within the project. Use the project root as the trusted folder in Bowl.

```sh
cd "$HOME/bowl-practice"
mkdir public-check
cp "$BOWL_SOURCE"/tests/public/active.{py,mjs} public-check/
```

Review both files. Enable the automation server, open https://www.python.org/ in a regular tab and run one command at a time.

```sh
bowl -a -s public-check/active.py --interpreter "$PWD/.venv/bin/python"
bowl -a -s public-check/active.mjs
```

Check the origin before approving metadata and read-only DOM access. Each program checks the title, finds links and prints `www.python.org 80`. The number is the average of three sample marks in the code. Repeat on https://playwright.dev/ for `playwright.dev 80`. To run graphically, open public-check/active.mjs in Project and select **Run on active tab**. Inspect Output.

The launcher supplies a single-use request. Do not set socket variables for these examples. If you switch tabs during review, stop and relaunch on the intended document. A blocked or unloaded page can fail the link check. Never use private data in a public form.

## Pair the standalone bowl-session CLI

Set BOWL_SOCKET and BOWL_INSTANCE from Toolbox preferences → Automation. A fresh code is requested privately on a TTY. Each invocation connects to that specified instance and disconnects afterwards. No remote transport or automatic grants.

```sh
bowl-session status
bowl-session tabs list --json
bowl-session inspect
bowl-session extract tables --json
bowl-session workflow validate "$WORKFLOW_ID"
bowl-session workflow run "$WORKFLOW_ID" -d students.csv --input records
```

Use `-d -` for CSV on stdin with a controlling terminal. The file can also be JSON, TSV or XLSX. A descriptor file in place of the saved ID is supported with data. It identifies a previously saved and reviewed program. It cannot import or execute embedded code.

```json
{"version":1,"workflowId":"00000000-0000-4000-8000-000000000001","input":"records","rules":{"required":"name","unique":"roll_number","email":"email","numeric":"marks","minimum":"40"}}
```

Replace the ID with the saved program ID. Errors go to stderr. Exit 2 means bad usage, 3 means pairing failed, 4 means an operation failed. Review page effects before any retry. Only authorized tabs are visible.

## Saved program input

Python accepts `browser.run_workflow(workflow_id, inputs={"records": json.dumps(rows)})`. In JavaScript and TypeScript use `await browser.runWorkflow(id, {inputs: {records: JSON.stringify(rows)}})`. Wait on the returned operation's result and retain the handle for cancellation. Values are strings, with JSON text for typed fields. Bound values require the inputsVersion 1 negotiation and successful browser validation. The existing 12-operation reviewed plan limit and maximum 512 characters per input apply.

## Capability audit

| Area | Python, JavaScript and generated TypeScript | Restrictions |
|---|---|---|
| Session | connect, current, disconnect, metadata and events | Explicit pairing and scoped active document |
| Navigation | Approved navigation and page information | No general profile or window management |
| Discovery | Scan, names, roles, DOM queries, inspection | DOM handles are read-only. Rescan after stale references |
| Actions | Click, fill, select, check, clear, focus and supported keys | No arbitrary evaluation, file upload or automatic retries |
| Extraction | Text, tables, links, images and scoped DOM data | No raw page credentials, cookies or unrestricted HTML |
| Waiting | Bounded conditions and operation cancellation | No general network interception or download control |
| Workflow | Validate, run, pause, resume, status, typed inputs | Saved IDs only. No extension or navigation expansion |

The v1 schema drives both installed clients. Runtime input support is tested separately from historical Alpha 1 compatibility. Browser defaults, local execution setup and limitations are in the [browser guide](https://github.com/0xBokare/Bowl/blob/phase-17/automation-first/docs/script-runner.md).

## Local Excel preparation

The Python and Node readers work offline. Use a flat XLSX with one visible sheet and unique public column names. Keep dates and IDs as text. The readers return raw cell strings. They reject formulas, hidden rows or columns, merged cells and macro projects. Use up to 10,000 rows, ten columns, 200 characters per cell and 2 MiB of input. Expanded ZIP contents must fit 16 MiB and decoded JSON must fit 4 MiB. Linux is the target. Node also needs /usr/bin/python3.

```python
from pathlib import Path
from bowl_sdk.records import read_workbook

rows = read_workbook(Path("students.xlsx").read_bytes())
print(len(rows))
```

```js
import { readFile } from "node:fs/promises";
import { readWorkbook } from "@bowl/sdk/workbook";

const rows = await readWorkbook(await readFile("students.xlsx"));
console.log(rows.length);
```

Select a one-based batch after filtering. Choose 1–20 rows and reduce the size to fit the serialized input limit. The following command only validates the request against a saved workflow. It cannot predict the live page or verify future receipts.

```sh
bowl-session workflow run "$WORKFLOW_ID" -d students.xlsx --input records --batch-size 2 --batch 1 --dry-run
```

Inspect the selected records before removing --dry-run. Reconcile each receipt before changing batches. The bowl-session CLI cannot launch host processors or claim a prior approval. For larger receipt batches use the reviewed project API below. For those tasks use the [browser project guide](https://github.com/0xBokare/Bowl/blob/phase-17/automation-first/docs/script-runner.md).

## Schedule a read-only check on Linux

The included user service requests metadata through active.py. It discards stdout and stderr so the tab title stays out of the journal. It needs Node 22+ on the service PATH, an active graphical user session, a running practice profile, the trusted project, the automation server and a person available to approve access. A scheduler cannot grant access. A missing session, denial or timeout can fail the run. No automatic replay or catch-up is configured.

From the SDK root, review examples/scheduling first. The service expects the browser launcher at ~/Bowl/bin/bowl and the verified executable image at ~/bowl-practice/Bowl.AppImage. Install the matching wheel into ~/bowl-practice/.venv and copy examples/python/active.py into that project. Open it in Bowl with --profile practice. Use a synthetic page. Confirm the user service manager has the current display environment. Never store a pairing code in a unit or crontab.

```sh
mkdir -p ~/.config/systemd/user
install -m 600 examples/scheduling/bowl-check.{service,timer} ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user start bowl-check.service
systemctl --user status bowl-check.service
```

After a successful manual check, use `systemctl --user enable --now bowl-check.timer` for 09:00 local time. Stop future requests with `systemctl --user disable --now bowl-check.timer`. Alternatively leave the timer disabled and add the following line to your own crontab on a system with an active user bus at /run/user/UID.

```sh
0 9 * * * XDG_RUNTIME_DIR=/run/user/$(id -u) /usr/bin/systemctl --user start bowl-check.service
```

Remove the cron entry to stop those requests. Neither approach installs a Bowl daemon. Do not schedule blind retries of writes.

## Map an authorized form

Use these commands from the operating system terminal after setting BOWL_SOCKET and BOWL_INSTANCE. Each command asks for its own pairing code. The browser launcher also forwards these subcommands when bowl-session is on PATH.

```sh
bowl-session inspect fields
bowl-session find 'input'
bowl-session inspect links
bowl-session extract links --output links.json
bowl-session extract tables --output tables.json
```

Field discovery filters the first 100 scanned elements. Check possiblyTruncated. The DOM commands return bounded read-only results. Inspect more and truncated before relying on a list. Use the SDK for pagination. Map exact accessible names, never temporary references. The output option creates a new owner-only JSON file without overwriting an existing one. Treat exported content as private.

Project → Choose data passes 1–100 regular project files of any format as repeated --data and absolute path pairs. For multiple inputs, repeat -d on the CLI. Use argparse with action="append" in Python or parseArgs with multiple:true in Node. Your script and its dependencies handle parsing, filtering and writing. See [two inputs and two exports](https://github.com/0xBokare/Bowl/tree/phase-17/automation-first/examples/file-reports) for working examples. The same script works with `bowl -a -s script.py -d records.csv`. Run File is a local process with no active tab connection. Design a preview mode that never pairs or submits. Review the [college example](https://github.com/0xBokare/Bowl/tree/phase-17/automation-first/examples/college) before adapting it to your form.

## Data automation on the development branches

Read the [Excel and website tutorials](https://github.com/0xBokare/Bowl/blob/phase-17/automation-first/docs/data-automation.md) and [complete plan reference](https://github.com/0xBokare/Bowl/blob/phase-17/automation-first/docs/data-transformation.md). The internal data kit contains matched distributions. Install only reviewed packages locally. For Python use a virtual environment and its python -m pip install -r requirements.txt or python -m pip install . for a pyproject.toml project. Select that interpreter in Project. For Node use npm install or pnpm add with the SDK tarball in package.json projects. Run .mjs or configure ESM. From CommonJS use dynamic import("@bowl/sdk"). Compile TypeScript locally. Local processes have account access to files and the network. A webpage does not receive these capabilities.

### Aliases and files

After the launcher separator pass --alias students=1 --alias marks=2 for two ordered inputs. Aliases do not replace --data. Project generates the same arguments. These helpers only decode paths. They do not pair or grant access.

```python
import argparse
from bowl_sdk.records import named_inputs

parser = argparse.ArgumentParser()
parser.add_argument("--data", action="append", default=[])
parser.add_argument("--alias", action="append", default=[])
args = parser.parse_args()
files = named_inputs(args.data, args.alias)
```

```js
import { parseArgs } from "node:util";
import { namedInputs } from "@bowl/sdk/records";

const repeated = { type: "string", multiple: true };
const { values } = parseArgs({ options: { data: repeated, alias: repeated } });
const files = namedInputs(values.data ?? [], values.alias ?? []);
```

### Offline and live commands

When no records match, CSV, TSV and XLSX exports still contain the selected column headers in order. Empty `--rejected` reports contain source, row and reason. No placeholder record is added. JSON stays an empty array. Use a nonempty workbook for data import.

Use bowl-session data inspect, validate, preview, transform, filter or export before pairing. Supply 1–4 source paths, --plan rules.json, --format json, --limit 10 or --output NEW_FILE. CSV stdin uses -. A validated plan can join sources, calculate fields and export separate rejections. The Python tutorial invokes the installed CLI to share the exact TypeScript algorithm. Plain Python scripts can instead use their preferred libraries. Use bowl-session workflow run with the saved workflow ID and a small prepared data file for explicit reviewed execution. Validate inputs and inspect receipts before attempting any continuation.

### Multiple project files

In the development browser open a trusted Project and choose a .py, .js, .mjs or .cjs source file. Use Insert page fields for individual SDK calls. See [reusable projects](https://github.com/0xBokare/Bowl/tree/phase-17/automation-first/examples/project) for a Python helper and data example, plus a Node Markdown queue. Local scripts have normal account permissions. Additional local execution time does not extend SDK pairing, grants or request limits.

## Preparing 100-row browser runs

Python and Node projects can prepare CSV files for the browser's Workflows panel. In the internal kit, follow docs/batch-processing.md with examples/registration/hundred.csv and hundred.json. The larger reviewed mode requires a unique mapped receipt ID, exact per-row confirmations, stable controls and the same active document. Run it through Workflows or the reviewed project API below. Ordinary SDK write quotas and the bowl-session batch size are unchanged. Use the completed receipt count and masked row report for reconciliation.

### Reviewed project API

Use Browser.current in a launched project. With metadata, discover, extract and interact call `browser.run_batch(workflow_id, rows).result()` or `await (await browser.runBatch(workflowId, rows)).result`. Rows are string dictionaries. This negotiates workflow.batchSupport and submits the saved browser receipt workflow for review. It consumes all remaining write authority and requires an unused write quota. The record JSON must fit 28,000 characters and the 32 KiB wire frame. Status, pause, resume and cancellation use the same operation handle as run_workflow. Ordinary scripts retain the 12-write cap.

Use `page.attach("fileId")` with discover and interact to open a browser-owned chooser. Never pass a path. With navigate and interact, page.download(url) requests a reviewed same-origin download. Verify completion in Downloads. With extract, page.save_evidence("pdf") or page.saveEvidence("pdf") opens a save dialog. Use full for a PNG or element with a fresh scan reference for a crop. Check the visible page for private content. JavaScript calls return promises.

After an approved same-origin navigate or reload in a project, request a fresh client with Browser.next_stage in Python or await Browser.nextStage in Node. Pass capabilities again and check the new destination. Old grants and references expire. Up to nine additional stages are possible within the original script deadline. Stop All prevents further pairing on that launch. A failed operation may have committed. Never automatically submit again.

### Mixed form groups

Use `from bowl_sdk import plan_batches` or `import { planBatches } from "@bowl/sdk"`. Call the function with plain string records, a unique ID column name and an optional group size from 1 to 100. It accepts 1–1,000 rows with a uniform set of 1–20 mapped fields. The result contains groups with records and one-based positions, plus rejected source positions. Both copies of duplicate IDs are rejected. Check all rejected positions before choosing whether to continue. The planner does not check live site options or send data.

Open http://127.0.0.1:8766/enrol.html under the practice server as described in the [batch guide](https://github.com/0xBokare/Bowl/blob/phase-17/automation-first/docs/batch-processing.md). Use enrol.py or enrol.mjs in the matching browser kit. Save the mixed workflow with allowPartial enabled for smaller groups. Each run_batch or runBatch consumes the session write quota. Close the completed client and use next_stage or nextStage to request a new reviewed session after a confirmed group. Both the active document and origin must remain unchanged for this transition. Up to ten stages share the launch timeout. Keep any interrupted group unresolved until you have checked receipts.

For short same-origin downloads use `page.download_verified(url)` or `await page.downloadVerified(url)` with metadata, navigate and interact. The method probes page.downloadSupport before requesting page.downloadVerified. The result includes saved, suggestedName and bytes. The website proposes the name. Only the user chooses the actual path. A missing or late acknowledgement requires checking Downloads before any new request.

### Streaming large sources

Use the matching browser revision for forms above five controls. Each plan allows 600 writes. For 15 inputs and a submit button choose at most 37 records per group, or 35 with an attachment. Use the same maximum in the saved plan and enable smaller final groups. The planners account for source columns and one submit. For uploads or repeated mappings, supply the total writes per row including submit and upload. Use `plan_batches(rows, "id", writes_per_row=7)` in Python or `planBatches(rows, "id", 100, 7)` in JavaScript. The streaming functions accept the same option. Seven writes permit at most 85 rows. Source width and encoded size can reduce the group further.

Python supports `for group in stream_batches(csv.DictReader(source), "id", 35)` after importing the helper from bowl_sdk. In Node use `for await (const group of streamBatches(rows, "id", 35))` from @bowl/sdk with an iterable or async iterable of objects. Both helpers read at most 100 source records per window and preserve absolute one-based positions. IDs must increase in ASCII order. Pad numeric IDs to equal width. Preflight the whole source before writing when later invalid rows should stop the entire job. A late error cannot undo earlier groups. Streaming does not extend the browser session or submit data.

After a reviewed click that replaces a document, disconnect the old client and request next_stage or nextStage promptly (within ten seconds of approval). Confirm the new same-origin page separately. A click can commit even when the old connection reports a document change. Verify the receipt on the new page before continuing and never repeat an uncertain click.

### Restrict a follow-up session to one path

For a multi-page form, disconnect the previous client and request a fresh stage after an approved navigation. With the matching browser you can restrict the next document to the expected same-origin pathname. In Python use `Browser.next_stage(capabilities=["metadata"], expected_path="/registration/stage-two")`. In Node use `await Browser.nextStage(["metadata"], "/registration/stage-two")`. Omit the path for the existing behavior. The optional path accepts up to 160 plain ASCII characters and excludes queries and fragments. A mismatch prevents pairing. A later path change ends the scoped session. These checks do not verify submission success. Check the site's receipt separately.

### Resume a reviewed batch

Use the original saved workflow, record order and values. An edited pending record cannot be skipped as confirmed. The browser binds the pending values to a private digest and checks for overlapping IDs, including identical renamed plans on the same URL path. If a document was replaced, establish fresh authority and reconcile the previous receipt before retrying. A missing receipt does not prove that a write failed. Use the browser's Run history to export separate position reports. Use Data to mark explicit website rejections separately from unresolved records.

### Reviewed page transitions

From a project launched on the active tab, request metadata and navigation for the current page. Python can use `with browser.navigate_stage("/step-two", capabilities=["metadata"]) as second:` and read `second.authorized_tab().title()` inside the block. In Node use `const second = await browser.navigateStage("/step-two", ["metadata"])` and disconnect it in a finally block. This starts a single navigation, disconnects the first client and requests separate approval for the exact destination path. Use a simple same-origin absolute path without a query or fragment. If navigation or approval fails, inspect the tab. Never replay a previous submission based on an exception.

For an exact path transition, the browser offers **Allow and request pairing**. This combines the navigation and pairing request on the reviewed URL. The new client still needs a fresh capability decision. Unexpected redirects, query parameters or fragments cannot inherit that request. Use **Allow once** for the separate pairing prompt.

### Validate short submission batches

Python scripts can import read_submission_csv, has_receipt and confirmed_prefix from bowl_sdk.submissions. Node scripts can import readSubmissionCsv, hasReceipt and confirmedPrefix from @bowl/sdk/submissions. Use the matching SDK packages included with the current browser build.

- Pass the CSV bytes and the ordered field names. The reader accepts up to 16 KiB, 20 data rows and 10 columns. Use simple public headers and single-line printable values of up to 200 UTF-16 units.
- Query an authorized receipt list by the validated record ID. Pass the DOM result page and the exact expected message to the receipt check. Only an empty, complete page means absent. An ambiguous, hidden, incomplete or conflicting result raises an error. A text wait alone cannot establish success.
- Pass the original JSONL report, SHA-256 batch digest and ordered row classifications to the history check. It returns the number of resolved rows including skips. Empty, partial, conflicting and out-of-order reports stop recovery. Compare independent attempt markers and check the destination before continuing. Treat lost local state as an unknown outcome.

The helpers have no browser or filesystem access. The registration examples handle pairing, private journal storage and the final destination check.
