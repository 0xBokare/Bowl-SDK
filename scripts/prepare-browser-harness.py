"""Patch disposable pinned browser test harnesses, never the browser repository."""

import os
import sys
from pathlib import Path

browser = Path(sys.argv[1]).resolve()


def replace_once(src, old, new):
    if src.count(old) != 1:
        raise RuntimeError("Pinned harness anchor changed: " + old[:70])
    return src.replace(old, new, 1)


src = (browser / "tests/phase13-desktop.cjs").read_text()
src = replace_once(
    src,
    " await stage('external-reference-clients',async()=>{",
    (
        Path(__file__).resolve().parents[1] / "tests/fixtures/navigation-stage.inc"
    ).read_text()
    + " await stage('installed-process-clients',async()=>{",
)
src = replace_once(
    src,
    "  for(const [label,exe,file,marker] of [['Python','python3','python.py','PYTHON'],['Node','node','node.cjs','NODE']]){",
    """  const sdkRoot=process.env.OWL_SDK_PROJECT;
  assert(sdkRoot&&fs.existsSync(sdkRoot));
  const project=path.join(sdkRoot,'native');
  assert(fs.existsSync(path.join(project,'typed.mjs')));
  for(const [label,exe,file,marker] of [['Python',path.join(project,'.venv/bin/python'),'fixture.py','PYTHON'],['Node','node','fixture.mjs','NODE'],['TypeScript','node','fixture.mjs.ts-not-used','TYPESCRIPT']]){""",
)
# tsc fixture.mts emits fixture.mjs, conflicting with JS example. Rename TS input and output.
src = src.replace("'fixture.mjs.ts-not-used'", "'typed.mjs'")
src = replace_once(
    src,
    "{stdio:'pipe'}",
    "{stdio:'pipe',cwd:project}",
)
src = replace_once(
    src,
    "script=path.join(__dirname,'reference-clients',file)",
    "script=path.join(project,file)",
)
src = replace_once(
    src,
    "assert.equal(await count(),label==='Python'?2:4);",
    "assert.equal(await count(),label==='Python'?2:label==='Node'?4:6);assert(text.includes(marker+'_EVENT_CANCEL_PASS'));const metric=text.match(new RegExp(marker+'_METRICS (\\\\{[^\\\\r\\\\n]+\\\\})'));assert(metric,'Missing SDK client metrics');report.sdkMetrics??=[];report.sdkMetrics.push({language:label,source:'native',...JSON.parse(metric[1])});",
)
src = replace_once(
    src,
    " await stage('complete-method-registry',async()=>{",
    """ await stage('external-installed-sdk',async()=>{
  const sdkRoot=process.env.OWL_SDK_PROJECT,project=path.join(sdkRoot,'external');
  for(const [label,exe,file,marker] of [['Python',path.join(project,'.venv/bin/python'),'fixture.py','PYTHON'],['Node','node','fixture.mjs','NODE'],['TypeScript','node','typed.mjs','TYPESCRIPT']]){
   const pair=await issue(),script=path.join(project,file);let out='';
   const child=spawn('script',['-qefc',[exe,script,pair.socketPath,pair.instance,...(label==='Python'?['--records','alpha1','alpha2']:['--fixture'])].map(JSON.stringify).join(' '),'/dev/null'],{cwd:project,stdio:['pipe','pipe','pipe']});
   child.stdout.on('data',x=>out+=x);child.stderr.on('data',x=>out+=x);
   const done=new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);});done.catch(()=>{});
   try{await until(()=>out.includes('One-use pairing code (hidden):'),'external private prompt');child.stdin.write(pair.code+'\\n');const d=dialog('allow','external-'+label.toLowerCase());await approvePending();await d;for(let i=1;i<4;i++)await dialog('allow');
    assert.equal(await done,0);assert(out.includes(marker+'_CLIENT_PASS')&&out.includes(marker+'_EVENT_CANCEL_PASS'));assert(!out.includes(pair.code));console.log('SDK_EXTERNAL_PASS '+label);const metric=out.match(new RegExp(marker+'_METRICS (\\\\{[^\\\\r\\\\n]+\\\\})'));assert(metric,'Missing SDK external metrics');report.sdkMetrics??=[];report.sdkMetrics.push({language:label,source:'external',...JSON.parse(metric[1])});
    assert.equal(await count(),label==='Python'?8:label==='Node'?10:12);report.clients.push({language:label,nativePty:false,externalPty:true,installed:true,success:true});
    await until(async()=> (await status()).clients.length===0,'external disconnect');
   }finally{if(child.exitCode===null)child.kill();}
  }
 });
 await stage('installed-sdk-revocation',async()=>{
  const project=path.join(process.env.OWL_SDK_PROJECT,'external');
  for(const [label,exe,file] of [['Python',path.join(project,'.venv/bin/python'),'revocation.py'],['Node','node','revocation.mjs']]){
   const pair=await issue();let out='';const child=spawn('script',['-qefc',[exe,path.join(project,file),pair.socketPath,pair.instance].map(JSON.stringify).join(' '),'/dev/null'],{cwd:project,stdio:['pipe','pipe','pipe']});child.stdout.on('data',x=>out+=x);child.stderr.on('data',x=>out+=x);
   const done=new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',resolve);});done.catch(()=>{});
   try{await until(()=>out.includes('One-use pairing code (hidden):'),'revocation private prompt');child.stdin.write(pair.code+'\\n');await approvePending();await until(()=>out.includes('SDK_REVOCATION_READY'),'SDK subscription');await click('Revoke client');assert.equal(await done,0);assert(out.includes('SDK_REVOCATION_PASS '+label)&&!out.includes(pair.code));console.log('SDK_REVOCATION_PASS '+label);await until(async()=> (await status()).clients.length===0,'revoked SDK cleanup');}
   finally{if(child.exitCode===null)child.kill();}
  }
 });
 await stage('complete-method-registry',async()=>{""",
)
# The original subsequent denial assertions expected four form submissions.
src = src.replace("assert.equal(await count(),4)", "assert.equal(await count(),12)")
src = src.replace(
    "externalProcess:true,fixtureOperations:4",
    "externalProcess:true,installed:true,fixtureOperations:4",
)
src = src.replace("PHASE13_REPORT ", "SDK_BROWSER_REPORT ").replace(
    "PHASE13_STAGE_PASS ", "SDK_BROWSER_STAGE_PASS "
)
anchor = " await stage('disable-and-cleanup',async()=>{"
src = replace_once(
    src,
    anchor,
    (
        Path(__file__).resolve().parents[1] / "tests/fixtures/program-stage.inc"
    ).read_text()
    + anchor,
)
(browser / "tests/phase14-sdk.cjs").write_text(src)
pack = (browser / "tests/phase13-packaged.py").read_text()
pack = replace_once(
    pack,
    'child = subprocess.Popen([exe, str(ROOT / "tests/reference-clients" / file), *endpoint, "--fixture"]',
    'child = subprocess.Popen([exe, str(Path(os.environ["OWL_SDK_PROJECT"]) / "external" / file), *endpoint, "--fixture"]',
)
pack = replace_once(
    pack,
    'fixture_client("/usr/bin/python3", "python.py", "PYTHON", endpoint)',
    'fixture_client(str(Path(os.environ["OWL_SDK_PROJECT"])/"external/.venv/bin/python"), "fixture.py", "PYTHON", endpoint)',
)
pack = replace_once(
    pack,
    'fixture_client(shutil.which("node"), "node.cjs", "NODE", endpoint)',
    'fixture_client(shutil.which("node"), "fixture.mjs", "NODE", endpoint)\n            fixture_client(shutil.which("node"), "typed.mjs", "TYPESCRIPT", endpoint)',
)
pack = replace_once(
    pack,
    'assert prefix + "_FIXTURE_PASS" in output, "Fixture result missing"',
    'assert prefix + "_FIXTURE_PASS" in output and prefix + "_EVENT_CANCEL_PASS" in output, "Installed SDK result missing"',
)
pack = pack.replace("PHASE13_PACKAGED_CLIENT_PASS", "SDK_PACKAGED_CLIENT_PASS").replace(
    "PHASE13_PACKAGED_PROTOCOL_PASS", "SDK_PACKAGED_PROTOCOL_PASS"
)
(browser / "tests/phase14-sdk-packaged.py").write_text(pack)
