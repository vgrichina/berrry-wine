'use strict';
// Diagnostic side channel only: never returns guest state or grants authority.
const fs=require('node:fs');
function create(file,{byteLimit=65536}={}) {
  if(!Number.isSafeInteger(byteLimit)||byteLimit<1024||byteLimit>65536)throw Error('observer cost byte limit');
  const fd=fs.openSync(file,'wx'),totals=new Map();let bytes=0,closed=false,suppressed=false;
  function emit(row){
    if(closed)throw Error('observer cost closed');
    const text=JSON.stringify(row)+'\n',size=Buffer.byteLength(text);
    if(bytes+size>byteLimit-128){if(!suppressed){suppressed=true;const end='{"kind":"observer-cost-limit"}\n';fs.writeSync(fd,end);bytes+=Buffer.byteLength(end);}return;}
    fs.writeSync(fd,text);bytes+=size;
  }
  function measure(phase,name,fn){
    const t=process.hrtime.bigint();let threw=true;
    try {const value=fn();threw=false;return value;}finally{
      const elapsed=process.hrtime.bigint()-t,key=phase+'\0'+name;
      let row=totals.get(key);if(!row){
        // Guest names are exact exports/imports; cap even a hostile module's census.
        if(totals.size<256){row={phase,name,calls:0,nanoseconds:0n,throws:0};totals.set(key,row);}
      }
      if(row){row.calls++;row.nanoseconds+=elapsed;if(threw)row.throws++;
        // An inner observed crossing can fail and close the sink while outer
        // measured frames unwind. Never replace that original trap on unwind.
        if(!closed&&(row.calls<=2||(row.calls&(row.calls-1))===0))emit({kind:'observer-cost',phase,name,calls:row.calls,nanoseconds:String(row.nanoseconds),throws:row.throws});}
    }
  }
  function mark(batch){emit({kind:'observer-cost-batch',batch});}
  function close(){if(closed)return;try{fs.fsyncSync(fd);}finally{closed=true;fs.closeSync(fd);}}
  return {measure,mark,close};
}
module.exports={create};
