'use strict';
// Export and count calls in compiled production code, without replacing blend arithmetic.
const a=require('assert/strict'),S=require('../../tools/wasm-replay/wasm-sigs'),Q=require('../../tools/perf-crossbuild-qualify.cjs'),{gexport}=require('../../tools/wasm-replay/gexport');
const leb=n=>{const b=[];do{const x=n&127;n=Math.floor(n/128);b.push(x|(n?128:0));}while(n);return Buffer.from(b)},u=(b,p)=>{let n=0,s=0,v;do{v=b[p.i++];n+=(v&127)*2**s;s+=7;}while(v&128);return n;},cat=(...xs)=>Buffer.concat(xs.map(x=>typeof x==='number'?Buffer.from([x]):x));
function instrument(raw,facts){
 a.equal(Q.sha(raw),facts.artifact.sha256);const sig=S.parse(raw),bs=Q.bodies(raw).map(b=>Buffer.from(b)),idx=name=>{const f=facts.module.functions.find(f=>f.name===name);a(f,name);return f.index},count=sig.globals.length;
 const k=idx('$gl_sw_blend_factor')-sig.funcImports.length,b=bs[k],p={i:0},n=u(b,p);for(let i=0;i<n;i++){u(b,p);p.i++;}bs[k]=cat(b.subarray(0,p.i),0x23,leb(count),Buffer.from([0x41,1,0x6a,0x24]),leb(count),b.subarray(p.i));
 const extra=[['__blend',0,idx('$gl_sw_blend_rgba')],['__factor',0,idx('$gl_sw_blend_factor')],['__factorCalls',3,count]].map(([name,kind,index])=>{const b=Buffer.from(name);return cat(leb(b.length),b,kind,leb(index))});
 const bytes=gexport(cat(raw.subarray(0,8),...Q.parts(raw).flatMap(sec=>{let b=sec.body,p={i:0};if(sec.id===6){const n=u(b,p);b=cat(leb(n+1),b.subarray(p.i),Buffer.from([0x7f,1,0x41,0,0x0b]));}if(sec.id===7){const n=u(b,p);b=cat(leb(n+extra.length),b.subarray(p.i),...extra);}if(sec.id===10)b=cat(leb(bs.length),...bs.flatMap(b=>[leb(b.length),b]));return[Buffer.from([sec.id]),leb(b.length),b];}))).bytes;
 a(WebAssembly.validate(bytes));return{bytes};
}
module.exports={instrument};
