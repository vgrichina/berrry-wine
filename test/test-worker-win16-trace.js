'use strict';
const assert=require('node:assert/strict');
const {makeWorkerApiLogger}=require('../lib/worker-imports');
const records=[];const bytes=Buffer.from('Sleep\0');const lines=[];
const make=on=>makeWorkerApiLogger({getBuffer:()=>bytes.buffer,threadId:1,emit:x=>lines.push(x),shouldLog:()=>false,onWin16Record:on});
const a=make(r=>records.push(r)),b=make(r=>records.push(r));
a.log_i32(0xca16a9f0);for(let i=0;i<14;i++)a.log_i32(i);assert.equal(records.length,0);
b.log_i32(0xca16a9ef);for(let i=0;i<6;i++)b.log_i32(30+i);
a.log_i32(14);assert.deepEqual(records,[{marker:0xca16a9ef,words:[30,31,32,33,34,35]},{marker:0xca16a9f0,words:Array.from({length:15},(_,i)=>i)}]);
a.log_i32(123);assert.equal(records.length,2);
a.log_i32(0xca16a9e5);[0x10001,42,99].forEach(a.log_i32);assert.equal(records.at(-1).words.length,3);
// An emitted payload may resemble a marker; it remains a payload.
a.log_i32(0xca16a9ef);[0xca16a9f0,1,2,3,4,5].forEach(a.log_i32);assert.equal(records.at(-1).words[0],0xca16a9f0);
const off=make(null);off.log_i32(0xca16a9f0);for(let i=0;i<15;i++)off.log_i32(i);assert.equal(lines.length,0);
console.log('PASS worker Win16 copied records, independent owners, exact frame bounds, disabled quiet mode');
