import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { records } from "./dataset.js";

export function readWorkbook(data: Uint8Array): Promise<Record<string,string>[]> {
  return new Promise((resolve,reject)=>{
    if(!data.length||data.byteLength>2097152) return reject(Error("Supply a workbook up to 2 MiB"));
    const worker=fileURLToPath(new URL("../../bin/workbook.py",import.meta.url));
    const child=execFile("/usr/bin/python3",["-I","-S",worker],{
      timeout:6000,killSignal:"SIGKILL",env:{LANG:"C.UTF-8"},maxBuffer:4194304,encoding:"utf8"
    },(error,stdout)=>{
      if(error)return reject(Error("Invalid or unsupported workbook or missing Python 3"));
      try{resolve(records(stdout,true,",",true));}catch(err){reject(err);}
    });
    child.stdin?.on("error",()=>{});
    child.stdin?.end(data);
  });
}
