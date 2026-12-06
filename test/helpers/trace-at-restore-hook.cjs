'use strict';
const fs=require('fs'),M=require('module'),assert=require('assert/strict');

const load=M._load; M._load=function(spec,parent,main){
 const v=load.apply(this,arguments);
 if(spec.includes('wasm-state') && v.restoreMemory && !v.__coverage){
  v.__coverage=true;const rm=v.restoreMemory,rg=v.restoreGlobals;
  v.restoreMemory=function(memory,data){const ret=rm.apply(this,arguments),n=data.readUInt32LE(0),map=data.subarray(8,8+Math.ceil(n/8)),live=Buffer.from(memory.buffer),zero=Buffer.alloc(4096);let off=8+map.length;
   for(let i=0;i<n;i++){const expected=map[i>>3]&(1<<(i&7))?data.subarray(off,off+=4096):zero;assert(live.subarray(i*4096,(i+1)*4096).equals(expected),'restore page '+i);}
   fs.appendFileSync(process.env.COVERAGE_STRICT,JSON.stringify({memoryBytes:live.length,pages:n})+'\n');return ret;};
  v.restoreGlobals=function(natives,gl,saved){const ret=rg.apply(this,arguments);assert.deepEqual(v.saveGlobals(natives,gl),saved);fs.appendFileSync(process.env.COVERAGE_STRICT,JSON.stringify({instances:natives.length,globals:gl.length})+'\n');return ret;};
 }
 return v;
};
