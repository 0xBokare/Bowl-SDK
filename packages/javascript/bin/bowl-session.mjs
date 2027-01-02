#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ReadStream } from "node:tty";
import { hiddenPair } from "../dist/client.js";
import { Browser } from "../dist/index.js";
import { readWorkbook } from "../dist/records/workbook.js";
import { parseDataJSON, prepare, transform, readTextRows, encodeRows } from "../dist/records/dataset.js";
import { randomUUID } from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import { parseArgs } from "node:util";

const help = `bowl-session [--json] [--socket PATH --instance ID] COMMAND
  data inspect|validate|preview|filter|transform|export FILE ... [--plan FILE]
    Offline. Use - for CSV stdin. --limit N --format csv|tsv|json|jsonl|txt|xlsx --output FILE --dry-run --rejected
  status
  tabs list
  inspect [fields|links]
  find SELECTOR
  Add --output report.json to a read command to create a new private file.
  extract text|links|tables|images
  workflow validate|run SAVED_ID [--data FILE --input records]
  workflow validate|run descriptor.json -d students.csv [--batch-size N --batch N] [--dry-run]
Use Settings → Automation for the instance, local socket and one-use code.
The pairing code is prompted privately. Only the approved tab is visible.`;
function load(path,limit=16384,binary=false) {
  const fd = path === "-" ? 0 : fs.openSync(path,fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    if(fd!==0 && !fs.fstatSync(fd).isFile())throw Error("File required");
    const buf=Buffer.alloc(limit+1);
    let offset=0;
    while(offset<buf.length){
      const n=fs.readSync(fd,buf,offset,buf.length-offset,null);
      if(!n)break;
      offset+=n;
    }
    if(offset>limit)throw Error("Input exceeds the allowed size");
    if(binary)return buf.subarray(0,offset);
    return new TextDecoder("utf8",{fatal:true}).decode(buf.subarray(0,offset));
  } finally { if(fd!==0)fs.closeSync(fd); }
}
// The session CLI takes one workflow dataset. Offline sources are positional.
// Repeating an option must never silently change the selected file or plan.
function uniqueOptions(tokens){
  const seen=new Set();
  for(const token of tokens){
    if(token.kind!=="option"||token.value===undefined)continue;
    if(seen.has(token.name)||!token.value.trim())throw Error("Supply one nonempty --"+token.name+" value");
    seen.add(token.name);
  }
}
async function offline(){
  const {values:v,positionals:[action,...files],tokens}=parseArgs({tokens:true,args:process.argv.slice(3),allowPositionals:true,options:{
    plan:{type:"string"},output:{type:"string"},format:{type:"string"},limit:{type:"string"},
    json:{type:"boolean"},help:{type:"boolean",short:"h"},"dry-run":{type:"boolean"},rejected:{type:"boolean"}
  }});
  if(v.help)return console.log(help);
  uniqueOptions(tokens);
  if(!["inspect","validate","preview","filter","transform","export"].includes(action)||!files.length||files.length>4||
     files.filter(f=>f==="-").length>1)throw Error("Choose a data command and 1–4 source files. Use - for CSV stdin.");
  if(v.plan==="-")throw Error("Choose a local plan file");
  const tables=[];
  for(const file of files){
    try{
      tables.push(/\.xlsx$/i.test(file)?await readWorkbook(load(file,2097152,true)):
        readTextRows(load(file,2097152),file==="-"?"csv":file));
    }catch(e){throw Error("Check source "+(tables.length+1)+" format, size, headers and permissions. "+(e instanceof SyntaxError?"Invalid JSON":e.message));}
  }
  let plan={version:1};
  if(v.plan)try{plan=parseDataJSON(load(v.plan));}catch{throw Error("Cannot read plan JSON");}
  const {rows,rejected,columns,groups}=transform(tables,plan);
  const summary={sources:tables.map(t=>t.length),columns,accepted:rows.length,rejected:rejected.length,groups:groups.length};
  const info=v["dry-run"]||["inspect","validate"].includes(action);
  const limit=Number(v.limit??(action==="preview"?10:40000));
  if(!Number.isInteger(limit)||limit<1||limit>40000)throw Error("Use --limit 1 to 40000");
  const selected=v.rejected?rejected.map(r=>({source:String(r.source),row:String(r.row),reason:r.reason})):rows;
  const headers=v.rejected?["source","row","reason"]:columns;
  const output=selected.slice(0,limit);
  const format=v.format??"json";
  if(info&&(v.rejected||v.limit||format!=="json"))throw Error("Metadata only. Use preview or export for rows.");
  if(v.json&&format!=="json")throw Error("Choose one output format");
  if(format==="xlsx"&&(!v.output||!v.output.endsWith(".xlsx")))throw Error("Use --output with a new .xlsx file");
  const result=format==="xlsx"?execFileSync("/usr/bin/python3",["-I","-S",fileURLToPath(new URL("./workbook.py",import.meta.url)),"write"],{
    input:JSON.stringify(output.length?output:{columns:headers}),timeout:6000,maxBuffer:4194304,env:{LANG:"C.UTF-8"}
  }):info?JSON.stringify(summary)+"\n":
    !output.length&&(format==="csv"||format==="tsv")?
      // Headers are validated public identifiers from transform(), never source values.
      headers.map(key=>JSON.stringify(key)).join(format==="csv"?",":"\t")+"\r\n":
      encodeRows(output,format);
  if(!info)console.error(JSON.stringify({...summary,truncated:selected.length>limit}));
  if(v.output&&v["dry-run"])throw Error("Dry run cannot write output");
  if(v.output){
    const temp=path.join(path.dirname(v.output),".bowl-"+randomUUID());
    const fd=fs.openSync(temp,"wx",0o600);
    try{
      try{fs.writeFileSync(fd,result);fs.fsyncSync(fd);}
      finally{fs.closeSync(fd);}
      fs.linkSync(temp,v.output);
    }finally{fs.unlinkSync(temp);}
  }else process.stdout.write(result);
  if(action==="validate"&&rejected.length)process.exitCode=1;
}
let client, job;
let code = 2;
process.once("SIGINT", async () => {
  process.exitCode = 130;
  try { await job?.cancel(); } finally { await client?.disconnect(); }
});
try {
  if(process.argv[2]==="data")await offline();
  else if(process.argv[2]==="--version")console.log("0.1.0-alpha.2");
  else {
  const { values, positionals, tokens } = parseArgs({
    tokens:true,
    allowPositionals: true,
    options: {
      output:{type:"string"},
      json: { type: "boolean" },
      data: { type: "string", short:"d" },
      "batch-size":{type:"string"},batch:{type:"string"},"dry-run":{type:"boolean"},
      input: { type: "string" },
      socket: { type: "string" },
      instance: { type: "string" },
      help: { type: "boolean", short: "h" }
    }
  });
  if (values.help) {
    console.log(help);
  } else {
    uniqueOptions(tokens);
    let [command, sub, id] = positionals;
    if(values["dry-run"]){
      if(command!=="workflow"||sub!=="run")throw Error("Use workflow run for validation-only mode");
      positionals[1]="validate";
    }
    const size=Number(values["batch-size"]??20),batch=Number(values.batch??1);
    if(!Number.isInteger(size)||size<1||size>20||!Number.isInteger(batch)||batch<1||batch>10000||
      ((values.batch||values["batch-size"])&&!values.data))throw Error("Use a data file and 1–20 rows per batch");
    let inputs;
    if(values.data || values.input){
      if(command!=="workflow" || !values.data)throw Error("Expected workflow and --data");
      let rules={}, name=values.input||"records";
      if(id?.endsWith(".json")){
        let descriptor;
        try{descriptor=parseDataJSON(load(id));}catch{throw Error("Invalid descriptor");}
        if(descriptor?.version!==1 || typeof descriptor.workflowId!=="string" ||
           Object.keys(descriptor).some(k=>!["version","workflowId","rules","input"].includes(k)))throw Error("Invalid descriptor");
        id=descriptor.workflowId;rules=descriptor.rules??{};name=descriptor.input??name;
      }
      if(typeof name!=="string" || !/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(name) ||
         !rules || typeof rules!=="object" || Array.isArray(rules) ||
         Object.entries(rules).some(([k,v])=>!["required","email","unique","numeric","minimum","sort","field","change","maximum","rename","search","find","replacement"].includes(k)||typeof v!=="string"||v.length>100))
        throw Error("Invalid input mapping");
      const rows=/[.]xlsx$/i.test(values.data)?await readWorkbook(load(values.data,2097152,true)):
        readTextRows(load(values.data,2097152),values.data==="-"?"csv":values.data);
      const result=prepare(rows,rules,true);
      const eligible=result.filter(r=>!r.issues.length);
      if(eligible.length>size&&!values.batch)throw Error("Select --batch 1 through "+Math.ceil(eligible.length/size));
      const accepted=eligible.slice((batch-1)*size,batch*size).map(r=>r.output);
      const value=JSON.stringify(accepted);
      if(!accepted.length||value.length>512)throw Error("Supply a nonempty batch of at most 512 serialized characters");
      console.error(JSON.stringify({accepted:accepted.length,batch,total:eligible.length,skippedCount:result.length-eligible.length,skipped:result.filter(r=>r.issues.length).slice(0,100).map(({index,issues})=>({index,issues}))}));
      inputs={[name]:value};
    }
    const actions = new Map([
      ["status", ["metadata", b => b.authorizedTab().info()]],
      ["tabs list", ["metadata", b => b.authorizedTabs()]],
      ["inspect fields", ["discover", async b => {
        const scan = await b.request("page.scan",{limit:100});
        const roles = new Set(["textbox","searchbox","spinbutton","combobox","listbox","checkbox","radio","switch","slider","button"]);
        return {...scan,elements:scan.elements.filter(e=>roles.has(e.role)||["input","textarea","select","button"].includes(e.tag))};
      }]],
      ["inspect links", ["dom", b => b.authorizedTab().dom({op:"links"})]],
      ["find", ["dom", b => b.authorizedTab().domFind(sub)]],
      ["inspect", ["discover", b => b.request("page.scan", {limit: 50})]],
      ["extract text", ["extract", b => b.authorizedTab().extractText()]],
      ["extract links", ["extract", b => b.authorizedTab().extractLinks()]],
      ["extract tables", ["extract", b => b.authorizedTab().extractTables()]],
      ["extract images", ["extract", b => b.authorizedTab().extractImages()]],
      ["workflow validate", ["interact", b => b.validateWorkflow(id,inputs)]],
      ["workflow run", ["interact", async b => {
        job = await b.runWorkflow(id,{inputs});
        return job.result;
      }]]
    ]);
    if (values.output!==undefined && (!values.output.endsWith(".json") || command==="workflow"))
      throw Error("Use a new .json output path for a read command");
    if(command==="find" && (!sub?.trim()||sub.length>200))throw Error("Supply a bounded DOM selector");
    const entry = actions.get(command==="find"?command:positionals.slice(0,2).join(" "));
    if (!entry || (command === "workflow" ?
      positionals.length !== 3 || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) :
      positionals.length > 2)) throw Error("INVALID_ARGUMENTS");
    const socketPath = values.socket ?? process.env.BOWL_SOCKET;
    const instance = values.instance ?? process.env.BOWL_INSTANCE;
    if (!socketPath || !instance) throw Error("Provide BOWL_SOCKET and BOWL_INSTANCE from Settings → Automation");
    code = 3;
    client = await Browser.connect({
      socketPath, instance,
      credentialProvider: async () => {
        if (process.stdin.isTTY) return hiddenPair();
        const terminal = new ReadStream(fs.openSync("/dev/tty","r"));
        try { return await hiddenPair(terminal); } finally { terminal.destroy(); }
      },
      label:"Bowl CLI", capabilities:command==="workflow"?["metadata","discover","extract","interact"]:[...new Set(["metadata",entry[0]])]
    });
    code = 4;
    const result = await entry[1](client);
    const encoded=JSON.stringify(result,null,values.json ? 0 : 2)+"\n";
    if(values.output){
      fs.writeFileSync(values.output,encoded,{flag:"wx",mode:0o600,flush:true});
      console.error("Saved JSON. Check more and truncated flags before using the results.");
    } else process.stdout.write(encoded);
  }
  }
} catch (error) {
  if (!process.exitCode) process.exitCode = code;
  console.error(code === 2 ? (error instanceof SyntaxError ? "Invalid JSON or syntax" : error.message) : error.code || "SESSION_FAILED");
} finally {
  await client?.disconnect();
}
