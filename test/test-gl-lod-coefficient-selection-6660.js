'use strict';
const fs=require('fs'),a=require('assert/strict'),{selection}=require('./helpers/gl-6660-selector-fixture.cjs'),{bootRenderHarness}=require('./render-helper');
async function main(){
 const raw=fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm'),facts=JSON.parse(fs.readFileSync(process.argv[3]||'build/watx-facts.json'));
 async function boot(options){const fixture=selection(raw,facts,options),h=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(fixture.bytes)}),x=h.exports,entry=x.__lod_alloc(2),slot=x.__lod_slotof(entry),wrapper=x.__lod_wrapper(slot,0x1234),ptr=x.__lod_g2w(x.guest_alloc(16))>>>0,output=x.__lod_g2w(x.guest_alloc(48))>>>0,mem=new DataView(h.memory.buffer),fields=require('../tools/layout-offsets.json').layouts.DxObject.fields,offset=n=>fields.find(f=>f.name===n).offset;mem.setUint32(ptr,wrapper,true);mem.setUint32(entry+offset('width'),8,true);mem.setUint32(entry+offset('height'),8,true);x.__lod_slot.value=ptr;x.__lod_flags.value=0;x.__lod_rho.value=0;x.__lod_border.value=output;const slots=facts.module.globals.find(g=>g.name==='$gl_2d_draw_slots');x['__wrg'+slots.index].value=0;return{x,mem,output,fixture};}
 const h=await boot(),words=[0,0x80000000,1,0x80000001,0x007fffff,0x807fffff,0x00800000,0x80800000,0x3f800000,0xbf800000,0x7f7fffff,0xff7fffff,0x7f800000,0xff800000,0x7fc12345,0x7f812345,0xffc12345,0xff812345],rows=[];
 for(let c=0;c<64;c++){const values=h.fixture.globals.map((g,i)=>words[(c*7+i)%words.length]);values.forEach((v,i)=>h.x['__coefficient_set_'+i](v));for(const unit of [0,1,2,-1,-2147483648]){const result=h.x.__lod_sample(unit,3,-4,-0,1.25)>>>0,actual=Array.from({length:12},(_,i)=>h.mem.getUint32(h.output+i*4,true)),base=unit?9:0,expected=[];for(let v=0;v<3;v++)expected.push(values[base+v*3],values[base+v*3+1],values[base+v*3+2],values[base+v*3]);a.deepEqual(actual,expected,'selected raw vector tuple is fresh and exact');rows.push([c,unit,result,actual]);}}
 console.log('COEFFICIENT_SELECTION_STATE '+JSON.stringify({rows}));
 // A fault injected into a pure unselected global.get is a cost witness:
 // eager construction executes it; lazy construction leaves it untouched.
 const faultFixtures=new Map();for(const [unit,faultUnit]of [[0,1],[1,0],[-1,0]]){if(!faultFixtures.has(faultUnit))faultFixtures.set(faultUnit,await boot({faultUnit}));const f=faultFixtures.get(faultUnit);a.doesNotThrow(()=>f.x.__lod_sample(unit,0,0,0,0),'unselected unit coefficient must stay unexecuted');}
 console.log('PASS production unit selection, 320 raw tuple cases, live per-call updates and unselected construction cost');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
