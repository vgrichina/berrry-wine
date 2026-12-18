'use strict';
// Compare arithmetic cut directly from the compiled production sampler to
// the existing vector helper. The full sampler remains in the companion
// fixture; no retained-run input is needed here.
const a=require('assert/strict'),Q=require('../../tools/perf-crossbuild-qualify.cjs'),{instrument}=require('./gl-6616-fixture.cjs');
const leb=n=>{const out=[];do{const x=n&127;n=Math.floor(n/128);out.push(x|(n?128:0));}while(n);return Buffer.from(out)},uint=(b,p)=>{let n=0,s=0,x;do{x=b[p.i++];n+=(x&127)*2**s;s+=7;}while(x&128);return n;};
function arithmetic(raw,facts){
 const full=instrument(raw,facts),bs=Q.bodies(full.bytes),S=require('../../tools/wasm-replay/wasm-sigs'),sigs=S.parse(full.bytes),index=facts.module.functions.find(f=>f.name==='$gl_sw_lod_sample').index-sigs.funcImports.length,b=bs[index],p={i:0},n=uint(b,p);for(let i=0;i<n;i++){uint(b,p);p.i++;}
 // The selected production function has five parameters and these stable
 // local indices. Assert both instruction anchors rather than guessing cuts.
 const start=Buffer.from([0x20,16,0x43,0,0,0,0,0x60]),end=Buffer.from([0x20,6,0x41,1,0x71,0x21,12]),lo=b.indexOf(start),hi=b.indexOf(end);a(lo>=p.i&&hi>lo);a.equal(b.indexOf(start,lo+1),-1);a.equal(b.indexOf(end,hi+1),-1);
 bs[index]=Buffer.concat([b.subarray(0,p.i),Buffer.from([0x23]),leb(full.globals.rho),Buffer.from([0xbe,0x21,16]),b.subarray(lo,hi),Buffer.from([0x20,17,0xbc,0x0b])]);
 // The function's result is i32, so returning raw log2 words is type-correct.
 const out=Buffer.concat([full.bytes.subarray(0,8),...Q.parts(full.bytes).flatMap(sec=>{const body=sec.id===10?Buffer.concat([leb(bs.length),...bs.flatMap(v=>[leb(v.length),v])]):sec.body;return[Buffer.from([sec.id]),leb(body.length),body];})]);a(WebAssembly.validate(out));return{...full,bytes:out,cut:{lo,hi,bytes:hi-lo}};
}
module.exports={arithmetic};
