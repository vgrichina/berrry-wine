'use strict';
// Add only test exports and per-instance counters to a compiled module. No
// source edits, guest memory reservations, sampler replacements, or saved runs.
const assert=require('node:assert/strict');
const {parse}=require('../../tools/wasm-replay/wasm-sigs');
const {gexport}=require('../../tools/wasm-replay/gexport');
const uleb=n=>{const a=[];do{let b=n&127;n>>>=7;if(n)b|=128;a.push(b);}while(n);return Buffer.from(a);};
function read(b,p){let n=0,s=0,v;do{v=b[p.i++];n+=(v&127)*2**s;s+=7;}while(v&128);return n;}
function instrument(bytes,facts){
 assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),facts.artifact.sha256,'module/facts identity');
 const m=parse(bytes), functions=facts.module.functions;
 const targets=['$gl_sw_lod_texel','$gl_2d_border_record'];
 const indices=targets.map(name=>{const f=functions.find(f=>f.name===name);assert(f,'compiler identity '+name);return f.index;});
 const extraNames=['$gl_sw_lod_texel','$gl_sw_bound_slot','$dx_from_this','$dx_alloc','$dx_slot_of','$dx_get_wrapper_for_vtbl','$dx_surf_pal_set','$dx_surf_fmt_set'];
 const extra=extraNames.map((name,i)=>{const f=functions.find(f=>f.name===name);assert(f,name);const label=Buffer.from('__gl6440_fn'+i);return Buffer.concat([uleb(label.length),label,Buffer.from([0]),uleb(f.index)]);});
 const base=m.globals.length+m.imports.filter(i=>i.kind==='global').length;
 const sections=[];
 for(const sec of m.sections){let body=Buffer.from(bytes.subarray(sec.bodyStart,sec.end));
  if(sec.id===6){const p={i:0},n=read(body,p);body=Buffer.concat([uleb(n+targets.length),body.subarray(p.i),...targets.map(()=>Buffer.from([0x7f,1,0x41,0,0x0b]))]);}
  if(sec.id===7){const p={i:0},n=read(body,p);body=Buffer.concat([uleb(n+targets.length+extra.length),body.subarray(p.i),...extra,...targets.map((_,i)=>{const name=Buffer.from('__gl6440_'+i);return Buffer.concat([uleb(name.length),name,Buffer.from([3]),uleb(base+i)]);})]);}
  if(sec.id===10){const p={i:0},n=read(body,p),out=[uleb(n)];for(let i=0;i<n;i++){const size=read(body,p),f=body.subarray(p.i,p.i+size);p.i+=size;let code=f;const target=indices.indexOf(i+m.funcImports.length);if(target>=0){const q={i:0},locals=read(f,q);for(let j=0;j<locals;j++){read(f,q);q.i++;}const idx=uleb(base+target);code=Buffer.concat([f.subarray(0,q.i),Buffer.from([0x23]),idx,Buffer.from([0x41,1,0x6a,0x24]),idx,f.subarray(q.i)]);}out.push(uleb(code.length),code);}body=Buffer.concat(out);}
  sections.push(Buffer.concat([Buffer.from([sec.id]),uleb(body.length),body]));
 }
 const result=gexport(Buffer.concat([bytes.subarray(0,8),...sections])).bytes;
 assert(WebAssembly.validate(result));return result;
}
module.exports={instrument};
