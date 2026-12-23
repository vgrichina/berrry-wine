'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {create}=require('../tools/perf-observer-cost.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'observer-terminal-'));
let serial=0;
function run(limit,fn){
 const file=path.join(dir,`${serial++}.jsonl`),c=create(file,{byteLimit:limit});fn(c);c.close();c.close();
 const bytes=fs.readFileSync(file);assert(bytes.length<=limit,`${bytes.length} > ${limit}`);
 assert.equal(bytes.at(-1),10);const rows=bytes.toString('utf8').trim().split('\n').map(s=>JSON.parse(s));
 assert.equal(rows.filter(r=>r.kind==='observer-cost-terminal').length,1);
 assert(rows.filter(r=>r.kind==='observer-cost-limit').length<=1);
 const terminal=rows.at(-1);assert.equal(terminal.kind,'observer-cost-terminal');
 if(terminal.totals)for(const r of terminal.totals){assert(BigInt(r.nanoseconds)>=0n);assert(r.throws<=r.calls);}
 return {rows,terminal,bytes};
}
try{
 // Reproduce LF2's 99-name, repeated power-of-two prefix pressure. Optional
 // rows alone exceed the cap; the complete census must retain every call.
 const names=Array.from({length:99},(_,i)=>'get_lf2_observed_export_'+i);
 const pressured=run(65536,c=>{
  for(let n=0;n<99;n++){for(let k=0;k<256;k++)c.measure('export',names[n],()=>n);c.mark(5175+n);}
 });
 assert.equal(pressured.terminal.complete,true);assert.equal(pressured.terminal.totals.length,99);
 assert.deepEqual(pressured.terminal.totals.map(({name,calls,throws})=>({name,calls,throws})),names.map(name=>({name,calls:256,throws:0})));
 assert(pressured.rows.some(r=>r.kind==='observer-cost-limit'));
 // Names arriving after prefix saturation still receive complete terminal space.
 const late=run(65536,c=>{for(let i=0;i<10000;i++)c.mark(i);for(const n of names)c.measure('host',n,()=>0);});
 assert.equal(late.terminal.complete,true);assert.equal(late.terminal.totals.length,99);
 // Precisely exercise byte boundaries using a fixed monotonic clock. UTF-8
 // bytes and JSON escaping (quotes, newline, NUL) must determine admission.
 const clock=process.hrtime.bigint;let tick=0n;
 process.hrtime.bigint=()=>++tick;
 try{
  const name='雪🕹"\n\0'+ 'é'.repeat(500);
  const expected={kind:'observer-cost-terminal',complete:true,totals:[{phase:'host',name,calls:1,nanoseconds:'1',throws:0}]};
  const length=Buffer.byteLength(JSON.stringify(expected)+'\n');assert(length>=1024);
  for(const delta of [-1,0,1,29,30]){
   const {terminal,bytes}=run(length+delta,c=>{for(let i=0;i<200;i++)c.mark(i);c.measure('host',name,()=>0);});
   assert.equal(terminal.complete,delta>=0);
   if(delta>=0){assert.deepEqual(terminal,expected);assert(bytes.length>=length);}
   else assert.equal(terminal.reason,'byte-limit');
  }
  // 256 exact distinct phase/name pairs remain distinct even with embedded NUL.
  const exact=run(65536,c=>{
   c.measure('a\0b','c',()=>0);c.measure('a','b\0c',()=>0);
   for(let i=2;i<256;i++)c.measure('p','n'+i,()=>0);
  });
  assert.equal(exact.terminal.complete,true);assert.equal(exact.terminal.totals.length,256);
  const over=run(65536,c=>{for(let i=0;i<257;i++)c.measure('p','n'+i,()=>0);c.measure('p','n0',()=>0);});
  assert.equal(over.terminal.complete,false);assert.equal(over.terminal.reason,'name-limit');
  assert.equal(over.terminal.totals.length,256);assert.equal(over.terminal.totals[0].calls,2);
  for(const count of [1,257]){
   const refusal=run(1024,c=>{for(let i=0;i<count;i++)c.measure('p','雪'.repeat(500)+i,()=>0);});
   assert.equal(refusal.terminal.complete,false);assert.equal(refusal.terminal.reason,count===1?'byte-limit':'byte-and-name-limit');
   assert.equal(refusal.terminal.trackedNames,Math.min(count,256));
  }
 }finally{process.hrtime.bigint=clock;}
 // Close during a failing inner crossing, under pressure, counts every outer
 // unwinding frame and preserves the exact original trap. Success also closes.
 const err=new Error('original guest trap');
 const nested=run(1024,c=>{
  for(let i=0;i<200;i++)c.mark(i);
  assert.throws(()=>c.measure('export','outer',()=>c.measure('host','middle',()=>c.measure('reader','inner',()=>{c.close();throw err;}))),e=>e===err);
 });
 assert.equal(nested.terminal.complete,true);assert.equal(nested.terminal.totals.length,3);
 assert(nested.terminal.totals.every(r=>r.calls===1&&r.throws===1));
 const ok=run(1024,c=>assert.equal(c.measure('export','outer',()=>c.measure('reader','inner',()=>{c.close();return 7;})),7));
 assert.equal(ok.terminal.complete,true);assert(ok.terminal.totals.every(r=>r.calls===1&&r.throws===0));
 console.log('PASS terminal priority: 99-name pressure, late census, byte/name boundaries, Unicode, nested unwind, valid bounded JSONL');
}finally{fs.rmSync(dir,{recursive:true,force:true});}
