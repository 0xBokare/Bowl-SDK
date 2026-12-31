# Bowl SDK Alpha 2 quick start

Use Linux x86_64, Python 3.10+ with venv, Node.js 22+ and the matching Bowl 0.1.0-alpha.2 AppImage. The distribution is bowl-sdk on Python and @bowl/sdk on Node. Protocol v1 is experimental. Check [the browser pin](../protocol/pin.json) before mixing builds. Alpha 1 filenames and checksums belong to the historical release.

## Set up an isolated project

Verify the complete release set with `sha256sum -c SHA256SUMS`. Stop on any mismatch. Extract Bowl-SDK-examples.zip once. Start in the verified download directory. Use a fresh project directory that you own.

```bash
assets="$PWD"
mkdir -m 700 bowl-practice && cd bowl-practice
python3 -m venv .venv
.venv/bin/python -m pip install "$assets/bowl_sdk-0.1.0a2-py3-none-any.whl"
npm init -y
npm install --ignore-scripts "$assets/bowl-sdk-0.1.0-alpha.2.tgz"
cp "$assets/Bowl-SDK-examples/python/active.py" .
cp "$assets/Bowl-SDK-examples/javascript/active.mjs" .
cp "$assets/Bowl-SDK-examples/college/"{college.py,college.mjs,class.csv,form.json} .
export PATH="$assets/Bowl-SDK-examples/bin:$PWD/node_modules/.bin:$PATH"
export BOWL_APPIMAGE="$assets/Bowl-0.1.0-alpha.2-linux-x86_64.AppImage"
chmod u+x "$BOWL_APPIMAGE" "$assets/Bowl-SDK-examples/bin/bowl"
```

The wheel is the normal Python install. The source archive is an alternative for builders. The npm tarball includes TypeScript declarations and bowl-session. The examples ZIP supplies the separate bowl launcher.

## Verify offline calculations

```bash
.venv/bin/python college.py --data "$PWD/class.csv"
mv grades.csv grades-python.csv
node college.mjs --data "$PWD/class.csv"
```

Compare the records in the two CSV reports. The examples refuse to overwrite existing files. They do not submit anything by default.

## Read the current page title

Launch `bowl --profile alpha2 open`. Open an authorized regular HTTP or HTTPS tab, enable Automation in Settings and select **Project** from the workspace tool selector. Open bowl-practice, inspect its files and trust only code you have reviewed. Select active.py and choose the absolute path to .venv/bin/python, or open active.mjs with Node. Select **Run on active tab**, review access and check Output.

From the same directory in the external terminal, run one command at a time.

```bash
bowl --profile alpha2 -a -s active.py --interpreter "$PWD/.venv/bin/python"
bowl --profile alpha2 -a -s active.mjs
```

Browser.current() consumes the one-use launch request. A standalone program needs Browser.connect with explicit pairing. Use a Python context manager or disconnect in a JavaScript finally block. After navigation, select the current document again and inspect fresh references. Check the website for a receipt before retrying an interrupted write. See [project APIs](automation-first.md) and [protocol compatibility](protocol-compatibility.md).
