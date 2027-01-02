[Post-alpha script and workflow guide](docs/automation-first.md) · Development branch only.

[Alpha 2 installation, offline CSV calculations and active-tab scripts](docs/alpha-2.md)

# Bowl SDK

**Alpha 2 feature freeze is in effect.** Limit changes to bug fixes, targeted improvements to existing behavior, tests and documentation. Defer new features until the maintainer lifts the freeze.

See the [development guide](docs/automation-first.md) for [live Python and Node checks](docs/automation-first.md#test-the-active-tab-on-a-public-page), offline Excel readers, explicit batch selection and validation before a run.

[Run reviewed batches and save evidence](docs/automation-first.md#reviewed-project-api) with a matching development build.

**Alpha 2 candidate · 0.1.0-alpha.2** (unpublished). Use the matching Bowl candidate, Python 0.1.0a2 and JavaScript 0.1.0-alpha.2. Candidate files are `bowl_sdk-0.1.0a2-py3-none-any.whl`, `bowl_sdk-0.1.0a2.tar.gz`, `bowl-sdk-0.1.0-alpha.2.tgz` and `Bowl-SDK-examples.zip`. Both clients now explain how to recover from stale element references. Verify candidate files with the SHA256SUMS provided alongside them. The published Alpha 1 checksums apply only to Alpha 1 downloads.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/branding/bowl-sdk-logo-dark.svg"><img src="docs/branding/bowl-sdk-logo.svg" width="300" alt="Bowl SDK overhead symbol and wordmark"></picture></p>

Inspect an authorized page, fill a local form or run a saved Bowl workflow from Python, JavaScript or TypeScript. Bowl controls page access and interactive permissions.

[![MIT license](https://img.shields.io/badge/license-MIT-394451)](LICENSE) [Pairing](docs/alpha/connect.md) · [18 exercises](docs/alpha/examples.md) · [Python](docs/alpha/python.md) · [JavaScript](docs/alpha/javascript.md) · [TypeScript](docs/alpha/typescript.md) · [Contributing](CONTRIBUTING.md)

**[Alpha 1 downloads](https://github.com/0xBokare/Bowl-SDK/releases/tag/v0.1.0-alpha.1)** · [SHA256SUMS](docs/alpha/SHA256SUMS) · [Release notes and matching source](docs/alpha/notes.md)

The public Alpha 1 tag points to older source. Use the build link in the release notes for reproduction. If a downloaded filename ends in `.tgz.tar` or `.tar.gz.tar`, remove only the last `.tar` before verification.

## Which actions need approval?

External Python, JavaScript and TypeScript clients must pair with Bowl. Development browser builds can offer **Allow field (60s)** for repeated edits to one control. The browser workspace also has a separate Field script editor for bounded form edits without intermediate popups. [Compare the two paths](docs/api.md#field-approvals-on-development-builds). Alpha 1 retains its original prompts.

## Alpha 1 compatibility

| Component | Development and compatibility |
| --- | --- |
| Browser | [Bowl 0.1.0-alpha.1 for Linux x64](https://github.com/0xBokare/Bowl/commit/da63ec64b465134184e0893930bbad0f13801894) |
| SDK | Python 0.1.0a1 · npm 0.1.0-alpha.1 · experimental protocol v1 · [current Alpha 2 pin](protocol/pin.json) |
| Clients | Python 3.10+ · Node 22+ ESM · bundled TypeScript declarations |

Use the GitHub release archives. Follow [package verification and filename instructions](docs/alpha/connect.md) before installing. Verify the checksum list and unpack the matching examples first. Serve the loopback demo in [the connection guide](docs/alpha/connect.md). Enable Automation in Settings. Copy only the endpoint and instance into Bash variables as described there. Enter each fresh pairing code at the hidden prompt.

## Python

```bash
python3 -m venv .venv
.venv/bin/python -m pip install ./bowl_sdk-0.1.0a1-py3-none-any.whl
.venv/bin/python python/first_connection.py "$socket" "$instance"
```

The distribution is bowl-sdk. Import `Browser` from `bowl_sdk`. Check the browser version, title and origin before interacting.

## JavaScript

```bash
npm install --ignore-scripts ./bowl-sdk-0.1.0-alpha.1.tgz
node javascript/first-connection.mjs "$socket" "$instance"
```

Use `import { Browser } from "@bowl/sdk"` and disconnect in finally.

## TypeScript

Install the Node package above. Use NodeNext with a .mts file.

```bash
npm install --ignore-scripts -D typescript@5.9.3 @types/node@24.19.5
./node_modules/.bin/tsc --strict --skipLibCheck --target ES2022 --module NodeNext typescript/first-connection.mts
node typescript/first-connection.mjs "$socket" "$instance"
```

## Automate a local form

Reload the sample, then run `node javascript/fixture.mjs "$socket" "$instance"`. Inspect the grant list and each action. The client checks DOM metadata, submits synthetic records, extracts the table and cancels a pending wait. Inspect the JSON and CSV next to the script. Review prior effects after an interruption.

[Saved workflows](docs/studio-workflows.md) · [Extension authoring](docs/extension-development.md) · [Offline diagnostics](docs/diagnostics.md) · [Events and errors](docs/event-lifecycle.md) · [Security](SECURITY.md) · [Draft notes](docs/alpha/notes.md)

Maintained by [0xBokare](https://github.com/0xBokare). No automatic discovery, standing browser grant or remote listener.

[Offline data commands, project aliases and browser scripting](docs/automation-first.md)

### Two-way automation on the development branch

Use the trusted project interpreter and ordinary libraries alongside `from bowl_sdk import Browser` or `import { Browser } from "@bowl/sdk"`. Scripts run with the permissions of your OS account. Review them before running. Use the project environment for optional dependencies. Browser authorization covers the target document only.

Use `bowl-session data export students.xlsx marks.csv attendance.json --plan rules.json --format xlsx --output selected.xlsx` offline with the browser tutorial files. XLSX requires Linux Python 3. Data is written as literal text to a new file and verified by reading the workbook back. Repeat with a fresh destination for another format. A left join uses `"join":"left"` with a shared key and blanks for unmatched secondary fields. Reject duplicate keys. Group predicates with `groups` entries containing `match` and `filters`. JavaScript and TypeScript can import `transform` from `@bowl/sdk/records`. Python can use Decimal and ordinary table libraries or invoke the same offline CLI.

### Reviewed project snapshots

Use the matching development browser. With extract access, call page.evidence("png") in Python or await page.evidence("png") in JavaScript. Choose html for simplified untrusted text and structure, png for base64 viewport pixels, or responses for JSON status records with Network capture enabled before pairing. Inspect incomplete and the returned format before saving data. Each export requires separate approval. Older browsers may return UNSUPPORTED_METHOD. Timed Browser.current launches can request up to 7,800 seconds from Bowl. Ordinary sessions retain the five-minute limit and all sessions retain their action quotas.
