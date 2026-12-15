'use strict';
// Instrument the compiled production functions; no retained-run inputs.
const a=require('assert/strict'),c=require('crypto'),S=require('../../tools/wasm-replay/wasm-sigs'),Q=require('../../tools/perf-crossbuild-qualify.cjs'),{gexport}=require('../../tools/wasm-replay/gexport');
const leb=n=>{const out=[];do{const x=n&127;n=Math.floor(n/128);out.push(x|(n?128:0));}while(n);return Buffer.from(out)},uint=(b,p)=>{let n=0,s=0,x;do{x=b[p.i++];n+=(x&127)*2**s;s+=7;}while(x&128);return n;},cat=(...xs)=>Buffer.concat(xs.map(x=>typeof x==='number'?Buffer.from([x]):x));
function instrument(raw,facts,{synthetic=true}={}){
 a.equal(Q.sha(raw),facts.artifact.sha256);const sigs=S.parse(raw),index=n=>{const f=facts.module.functions.find(f=>f.name===n);a(f,n);return f.index},bs=Q.bodies(raw).map(b=>Buffer.from(b)),base=sigs.globals.length;
 const keys=['rho','flags','slot','calls','level','linear','u','v','border','texels'];const global=Object.fromEntries(keys.map((k,i)=>[k,base+i])),get=k=>cat(0x23,leb(global[k])),set=k=>cat(0x24,leb(global[k])),ret=(...xs)=>cat(0,...xs,0x0b),replace=(name,body)=>{bs[index(name)-sigs.funcImports.length]=body;};
 const log2=index('$d3d_shader_vm_log2'),logBody=bs[log2-sigs.funcImports.length],p={i:0},n=uint(logBody,p);for(let i=0;i<n;i++){uint(logBody,p);p.i++;}bs[log2-sigs.funcImports.length]=cat(logBody.subarray(0,p.i),get('calls'),Buffer.from([0x41,1,0x6a]),set('calls'),logBody.subarray(p.i));
 if(synthetic){replace('$gl_sw_bound_slot',ret(get('slot')));replace('$gl_sw_draw_flags',ret(get('flags')));replace('$gl_sw_lod_rho',ret(get('rho'),0xbe));replace('$gl_sw_draw_border',ret(get('border')));
 replace('$gl_sw_lod_texel',ret(Buffer.from([0x20,1]),set('level'),Buffer.from([0x20,6]),set('linear'),Buffer.from([0x20,2,0xbc]),set('u'),Buffer.from([0x20,3,0xbc]),set('v'),get('texels'),Buffer.from([0x41,1,0x6a]),set('texels'),Buffer.from([0x41,0x33])));}
 // New scalar bridge to the unmodified arithmetic of the SIMD function.
 const type=sigs.exports.find(x=>x.kind==='func'&&x.params.length===1&&x.params[0]===0x7f&&x.results.length===1&&x.results[0]===0x7f);a(type);const typeIndex=sigs.funcTypes?.[type.index];
 const bridge=ret(Buffer.from([0x20,0,0xbe,0xfd]),leb(19),0x10,leb(log2),0xfd,leb(31),0,0xbc),bridgeIndex=sigs.funcImports.length+bs.length;
 // Function section type is read by index, avoiding assumptions about parser extras.
 const funcSec=Q.parts(raw).find(s=>s.id===3).body,fp={i:0},fn=uint(funcSec,fp),types=[];for(let i=0;i<fn;i++)types.push(uint(funcSec,fp));const bridgeType=types[type.index-sigs.funcImports.length];a(Number.isInteger(bridgeType));bs.push(bridge);
 const extra=[['__lod_sample',0,index('$gl_sw_lod_sample')],['__lod_alloc',0,index('$dx_alloc')],['__lod_slotof',0,index('$dx_slot_of')],['__lod_wrapper',0,index('$dx_get_wrapper_for_vtbl')],['__lod_g2w',0,index('$g2w')],['__lod_log2',0,bridgeIndex],...keys.map(k=>['__lod_'+k,3,global[k]])].map(([name,kind,i])=>{const b=Buffer.from(name);return cat(leb(b.length),b,kind,leb(i))});
 const sections=Q.parts(raw).flatMap(sec=>{let b=sec.body,p={i:0};if(sec.id===3){uint(b,p);b=cat(leb(fn+1),b.subarray(p.i),leb(bridgeType));}if(sec.id===6){const n=uint(b,p);b=cat(leb(n+keys.length),b.subarray(p.i),...keys.map(()=>Buffer.from([0x7f,1,0x41,0,0x0b])));}if(sec.id===7){const n=uint(b,p);b=cat(leb(n+extra.length),b.subarray(p.i),...extra);}if(sec.id===10)b=cat(leb(bs.length),...bs.flatMap(b=>[leb(b.length),b]));return[Buffer.from([sec.id]),leb(b.length),b];});
 const bytes=gexport(cat(raw.subarray(0,8),...sections)).bytes;a(WebAssembly.validate(bytes));return{bytes,globals:global,synthetic};
}
module.exports={instrument};
