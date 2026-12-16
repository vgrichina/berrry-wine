'use strict';
// Test-only exports around the compiled production handler. Existing function
// bodies, table, data, imports and globals retain their original indexes.
const a=require('node:assert/strict');
const Q=require('../../tools/perf-crossbuild-qualify.cjs');
const S=require('../../tools/wasm-replay/wasm-sigs.js');
const {gexport}=require('../../tools/wasm-replay/gexport');
const {walkCode}=require('../../tools/wasm-abi-diff');
const leb=n=>{const b=[];do{const x=n&127;n=Math.floor(n/128);b.push(x|(n?128:0));}while(n);return Buffer.from(b);};
const cat=(...xs)=>Buffer.concat(xs.map(x=>typeof x==='number'?Buffer.from([x]):x));
function u(b,p){let n=0,s=0,v;do{v=b[p.i++];n+=(v&127)*2**s;s+=7;}while(v&128);return n;}
function instrument(raw,facts){
 a.equal(Q.sha(raw),facts.artifact.sha256);
 const sig=S.parse(raw),fn=facts.module.functions.find(f=>f.name==='$th_fpu_mem_ro');
 a(fn);a.deepEqual(fn.params,['i32']);a.deepEqual(fn.results,[]);
 const bodies=Q.bodies(raw).map(b=>Buffer.from(b)),extra=[['__ro6872',0,fn.index]],newTypes=[];
 const bodyIndex=fn.index-sig.funcImports.length,body=bodies[bodyIndex];
 const reader={buf:body,pos:0,byte(){return this.buf[this.pos++];},u32(){const p={i:this.pos},n=u(this.buf,p);this.pos=p.i;return n;},skipLeb(){while(this.byte()&128){}},bytes(n){const b=this.buf.subarray(this.pos,this.pos+n);this.pos+=n;return b;}};
 const groups=reader.u32();for(let i=0;i<groups;i++){reader.u32();reader.byte();}
 const ops=[];while(reader.pos<body.length){const start=reader.pos;walkCode(reader,start+1,[],fn.index);ops.push({start,end:reader.pos,op:body[start]});}
 const tableAt=ops.findIndex(o=>o.op===0x0e);a(tableAt>=5);
 const table=ops[tableAt],tableReader={i:table.start+1},targetCount=u(body,tableReader);
 const expected=targetCount===48?[0x20,0x41,0x74,0x20,0x72]:[0x20,0x41,0x76];a([48,96].includes(targetCount));
 const expression=ops.slice(tableAt-expected.length,tableAt);a.deepEqual(expression.map(o=>o.op),expected,'production packed-index expression');
 const numericOps=expression.filter(o=>o.op>=0x45&&o.op<=0xc4).length;
 const logger=sig.funcImports.findIndex(i=>i.module==='host'&&i.name==='log_i32');a(logger>=0);
 // The index remains on the Wasm operand stack while this test-only call
 // records the exact numeric operators executed just before br_table.
 bodies[bodyIndex]=cat(body.subarray(0,table.start),0x41,leb(0x687200|numericOps),0x10,leb(logger),body.subarray(table.start));
 for(const g of sig.globals.filter(g=>g.mutable&&(g.type===0x7d||g.type===0x7c))){
  const index=sig.funcImports.length+bodies.length,is64=g.type===0x7c;
  bodies.push(cat(0,0x23,leb(g.index),is64?0xbd:0xbc,0x0b));
  newTypes.push(sig.types.length+(is64?1:0));extra.push(['__ro6872raw'+g.index,0,index]);
 }
 for(const g of facts.module.globals)extra.push(['__ro6872g'+g.name.slice(1),3,g.index]);
 const encoded=extra.map(([name,kind,index])=>{const b=Buffer.from(name);return cat(leb(b.length),b,kind,leb(index));});
 const bytes=gexport(cat(raw.subarray(0,8),...Q.parts(raw).flatMap(sec=>{let b=sec.body;
  if(sec.id===1){const p={i:0},n=u(b,p);b=cat(leb(n+2),b.subarray(p.i),Buffer.from([0x60,0,1,0x7f,0x60,0,1,0x7e]));}
  if(sec.id===3){const p={i:0},n=u(b,p);b=cat(leb(n+newTypes.length),b.subarray(p.i),...newTypes.map(leb));}
  if(sec.id===7){const p={i:0},n=u(b,p);b=cat(leb(n+encoded.length),b.subarray(p.i),...encoded);}
  if(sec.id===10)b=cat(leb(bodies.length),...bodies.flatMap(body=>[leb(body.length),body]));
  return[Buffer.from([sec.id]),leb(b.length),b];
 }))).bytes;
 return{bytes,fn,numericOps,targetCount,originalMutableGlobals:sig.globals.filter(g=>g.mutable)};
}
module.exports={instrument};
