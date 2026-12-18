'use strict';
const a=require('assert/strict'),Q=require('../../tools/perf-crossbuild-qualify.cjs'),S=require('../../tools/wasm-replay/wasm-sigs'),{instrument}=require('./gl-6616-fixture.cjs');
const leb=n=>{const b=[];do{const x=n&127;n=Math.floor(n/128);b.push(x|(n?128:0));}while(n);return Buffer.from(b)},uint=(b,p)=>{let n=0,s=0,x;do{x=b[p.i++];n+=(x&127)*2**s;s+=7;}while(x&128);return n;},cat=(...xs)=>Buffer.concat(xs.map(x=>typeof x==='number'?Buffer.from([x]):x));
function selection(raw,facts,{faultUnit=null}={}){
 const full=instrument(raw,facts),bytes=full.bytes,sigs=S.parse(bytes),bs=Q.bodies(bytes),fn=n=>facts.module.functions.find(f=>f.name===n).index-sigs.funcImports.length;
 const globals=[];for(let unit=0;unit<2;unit++)for(const axis of ['u','v','q'])for(const component of ['a','b','c']){const g=facts.module.globals.find(g=>g.name==='$gl_sw_lod_'+axis+unit+component);a(g&&g.type==='f32'&&g.mutable&&!g.imported);globals.push({...g,unit});}
 // Capture all four raw lanes of each actual production argument vector.
 // The existing fixture's border global supplies an allocated output pointer.
 const stores=[];for(let vector=0;vector<3;vector++)for(let lane=0;lane<4;lane++)stores.push(cat(0x23,leb(full.globals.border),0x20,vector,0xfd,leb(27),lane,0x36,2,leb((vector*4+lane)*4)));
 bs[fn('$gl_sw_lod_rho')]=cat(0,...stores,0x23,leb(full.globals.rho),0xbe,0x0b);
 if(faultUnit!==null){const g=globals.find(g=>g.unit===faultUnit),needle=cat(0x23,leb(g.index)),body=bs[fn('$gl_sw_lod_sample')],at=body.indexOf(needle);a(at>=0&&body.indexOf(needle,at+1)===-1,'unique coefficient read anchor');bs[fn('$gl_sw_lod_sample')]=cat(body.subarray(0,at),0x00,0x43,0,0,0,0,body.subarray(at+needle.length));}
 const func=Q.parts(bytes).find(s=>s.id===3).body,p={i:0},count=uint(func,p),types=[];for(let i=0;i<count;i++)types.push(uint(func,p));const bridge=sigs.exports.find(e=>e.name==='__lod_log2'),type=types[bridge.index-sigs.funcImports.length],extra=[];
 for(const [i,g]of globals.entries()){const name=Buffer.from('__coefficient_set_'+i),index=sigs.funcImports.length+bs.length;extra.push(cat(leb(name.length),name,0,leb(index)));bs.push(cat(0,0x20,0,0xbe,0x24,leb(g.index),0x41,0,0x0b));}
 const out=cat(bytes.subarray(0,8),...Q.parts(bytes).flatMap(sec=>{let b=sec.body,p={i:0};if(sec.id===3){uint(b,p);b=cat(leb(count+globals.length),b.subarray(p.i),...globals.map(()=>leb(type)));}if(sec.id===7){const n=uint(b,p);b=cat(leb(n+extra.length),b.subarray(p.i),...extra);}if(sec.id===10)b=cat(leb(bs.length),...bs.flatMap(b=>[leb(b.length),b]));return[Buffer.from([sec.id]),leb(b.length),b];}));a(WebAssembly.validate(out));return{bytes:out,globals};
}
module.exports={selection};
