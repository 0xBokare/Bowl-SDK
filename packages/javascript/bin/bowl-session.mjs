#!/usr/bin/env node
import { ReadStream } from "node:tty";
import { hiddenPair } from "../dist/client.js";
import { Browser } from "../dist/index.js";
import { readWorkbook } from "../dist/records/workbook.js";
import { records, prepare } from "../dist/records/dataset.js";
import fs from "node:fs";
import { parseArgs } from "node:util";

const help = `bowl-session [--json] [--socket PATH --instance ID] COMMAND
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
let client, job;
let code = 2;
process.once("SIGINT", async () => {
  process.exitCode = 130;
  try { await job?.cancel(); } finally { await client?.disconnect(); }
});
try {
  const { values, positionals } = parseArgs({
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
        try{descriptor=JSON.parse(load(id));}catch{throw Error("Invalid descriptor");}
        if(descriptor?.version!==1 || typeof descriptor.workflowId!=="string" ||
           Object.keys(descriptor).some(k=>!["version","workflowId","rules","input"].includes(k)))throw Error("Invalid descriptor");
        id=descriptor.workflowId;rules=descriptor.rules??{};name=descriptor.input??name;
      }
      if(typeof name!=="string" || !/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(name) ||
         !rules || typeof rules!=="object" || Array.isArray(rules) ||
         Object.entries(rules).some(([k,v])=>!["required","email","unique","numeric","minimum","sort","field","change","maximum","rename","search","find","replacement"].includes(k)||typeof v!=="string"||v.length>100))
        throw Error("Invalid input mapping");
      const rows=/[.]xlsx$/i.test(values.data)?await readWorkbook(load(values.data,2097152,true)):
        records(load(values.data,2097152),/[.]json$/i.test(values.data),/[.]tsv$/i.test(values.data)?"\t":",",true);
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
} catch (error) {
  if (!process.exitCode) process.exitCode = code;
  console.error(code === 2 ? error.message : error.code || "SESSION_FAILED");
} finally {
  await client?.disconnect();
}
