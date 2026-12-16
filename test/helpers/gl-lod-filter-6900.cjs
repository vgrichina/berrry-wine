'use strict';
// Add a test-only observation immediately after the compiled production filter
// expression, preserving the condition on the Wasm operand stack.
const a=require('node:assert/strict'),Q=require('../../tools/perf-crossbuild-qualify.cjs'),S=require('../../tools/wasm-replay/wasm-sigs.js'),{walkCode}=require('../../tools/wasm-abi-diff'),{instrument:lod}=require('./gl-6616-fixture.cjs');
const leb=n=>{const b=[];do{const v=n&127;n=Math.floor(n/128);b.push(v|(n?128:0));}while(n);return Buffer.from(b);},cat=(...xs)=>Buffer.concat(xs.map(x=>typeof x==='number'?Buffer.from([x]):x));
function uint(b,p){let n=0,s=0,v;do{v=b[p.i++];n+=(v&127)*2**s;s+=7;}while(v&128);return n;}
function instrument(raw,facts){
 a.equal(Q.sha(raw),facts.artifact.sha256);const sig=S.parse(raw),fn=facts.module.functions.find(f=>f.name==='$gl_sw_lod_sample');a(fn);
 const bs=Q.bodies(raw).map(b=>Buffer.from(b)),ix=fn.index-sig.funcImports.length,body=bs[ix],reader={buf:body,pos:0,byte(){return this.buf[this.pos++];},u32(){const p={i:this.pos},n=uint(this.buf,p);this.pos=p.i;return n;},skipLeb(){while(this.byte()&128){}},bytes(n){const b=this.buf.subarray(this.pos,this.pos+n);this.pos+=n;return b;}};
 const groups=reader.u32();for(let i=0;i<groups;i++){reader.u32();reader.byte();}const ops=[];while(reader.pos<body.length){const start=reader.pos;walkCode(reader,start+1,[],fn.index);ops.push({start,end:reader.pos,op:body[start]});}
 const matches=ops.map((o,i)=>({o,i})).filter(({o,i})=>o.op===0x43&&body.readUInt32LE(o.start+1)===0x3f000000&&ops[i-1]?.op===0x04&&ops[i+1]?.op===0x21);a.equal(matches.length,1,'unique literal half threshold');const at=matches[0].i-1;
 const old=[0x20,0x20,0x41,0x71,0x41,0x47,0x20,0x41,0x71,0x45,0x71,0x71],next=[0x20,0x41,0x71,0x41,0x46],isNew=ops[at-1].op===0x46,expected=isNew?next:old,expr=ops.slice(at-expected.length,at);a.deepEqual(expr.map(x=>x.op),expected,'exact compiled production predicate');
 const numericOps=expr.filter(x=>x.op>=0x45&&x.op<=0xc4).length;a.equal(numericOps,isNew?2:6);const logger=sig.funcImports.findIndex(i=>i.module==='host'&&i.name==='log_i32');a(logger>=0);
 const offset=ops[at].start;bs[ix]=cat(body.subarray(0,offset),0x41,leb(0x688000|numericOps),0x10,leb(logger),body.subarray(offset));
 const observed=cat(raw.subarray(0,8),...Q.parts(raw).flatMap(sec=>{let b=sec.body;if(sec.id===10)b=cat(leb(bs.length),...bs.flatMap(b=>[leb(b.length),b]));return[Buffer.from([sec.id]),leb(b.length),b];}));
 const fixture=lod(observed,{...facts,artifact:{...facts.artifact,sha256:Q.sha(observed)}});
 return{...fixture,numericOps,fn,originalMutableGlobals:sig.globals.filter(g=>g.mutable)};
}
module.exports={instrument};
