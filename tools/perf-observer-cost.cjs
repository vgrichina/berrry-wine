'use strict';
// Diagnostic side channel only: never returns guest state or grants authority.
const fs=require('node:fs');
function create(file,{byteLimit=65536}={}) {
  if(!Number.isSafeInteger(byteLimit)||byteLimit<1024||byteLimit>65536)throw Error('observer cost byte limit');
  const fd=fs.openSync(file,'wx'),totals=new Map();
  const prefixes=[],limitText='{"kind":"observer-cost-limit"}\n',limitBytes=Buffer.byteLength(limitText);
  let bytes=0,prefixBytes=0,closed=false,finalized=false,suppressed=false,censusIncomplete=false,active=0;
  const write=text=>{fs.writeFileSync(fd,text);bytes+=Buffer.byteLength(text);};
  function emit(row){
    if(closed)throw Error('observer cost closed');
    const text=JSON.stringify(row)+'\n',size=Buffer.byteLength(text);
    // Future names and counters can grow the terminal census. Defer optional
    // prefixes in a bounded buffer; only close() knows its exact reservation.
    if(prefixBytes+size>byteLimit){suppressed=true;return;}
    prefixes.push({text,size});prefixBytes+=size;
  }
  function finalize(){
    if(finalized)return;finalized=true;
    try{
      const terminal={kind:'observer-cost-terminal',complete:!censusIncomplete,
        ...(censusIncomplete?{reason:'name-limit'}:{}),
        totals:[...totals.values()].map(r=>({...r,nanoseconds:String(r.nanoseconds)}))};
      let text=JSON.stringify(terminal)+'\n';
      if(bytes+Buffer.byteLength(text)>byteLimit)text=JSON.stringify({kind:'observer-cost-terminal',complete:false,
        reason:censusIncomplete?'byte-and-name-limit':'byte-limit',trackedNames:totals.size})+'\n';
      const room=byteLimit-Buffer.byteLength(text);
      const limited=suppressed||prefixBytes>room;
      let available=room-(limited?limitBytes:0);
      for(const row of prefixes){if(row.size>available)break;write(row.text);available-=row.size;}
      if(limited&&room>=limitBytes)write(limitText);
      write(text);fs.fsyncSync(fd);
    }finally{fs.closeSync(fd);}
  }
  function measure(phase,name,fn){
    if(finalized)return fn();
    const t=process.hrtime.bigint();let threw=true;active++;
    try {const value=fn();threw=false;return value;}finally{
      const elapsed=process.hrtime.bigint()-t,key=JSON.stringify([phase,name]);
      let row=totals.get(key);if(!row){
        // Guest names are exact exports/imports; cap even a hostile module's census.
        if(totals.size<256){row={phase,name,calls:0,nanoseconds:0n,throws:0};totals.set(key,row);}
        else censusIncomplete=true;
      }
      if(row){row.calls++;row.nanoseconds+=elapsed;if(threw)row.throws++;
        // An inner observed crossing can fail and close the sink while outer
        // measured frames unwind. Never replace that original trap on unwind.
        if(!closed&&(row.calls<=2||(row.calls&(row.calls-1))===0))emit({kind:'observer-cost',phase,name,calls:row.calls,nanoseconds:String(row.nanoseconds),throws:row.throws});}
      // close() may be called by an inner crossing's failure path. Retain all
      // unwinding frames in the terminal totals without replacing their trap.
      active--;if(closed&&!active){try{finalize();}catch(e){if(!threw)throw e;}}
    }
  }
  function mark(batch){emit({kind:'observer-cost-batch',batch});}
  function close(){if(closed)return;closed=true;if(!active)finalize();}
  return {measure,mark,close};
}
module.exports={create};
