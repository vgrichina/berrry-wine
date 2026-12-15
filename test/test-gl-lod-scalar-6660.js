'use strict';
const fs=require('fs'),a=require('assert/strict'),{arithmetic}=require('./helpers/gl-6660-fixture.cjs'),{instrument}=require('./helpers/gl-6616-fixture.cjs'),{bootRenderHarness}=require('./render-helper');
async function main(){
 const raw=fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm'),facts=JSON.parse(fs.readFileSync(process.argv[3]||'build/watx-facts.json'));
 const fixture=arithmetic(raw,facts),h=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(fixture.bytes)}),e=h.exports;
 let cases=0;function check(word){e.__lod_rho.value=word;const actual=e.__lod_sample(0,0,0,0,0)>>>0,expected=e.__lod_log2(word)>>>0;if(actual!==expected)a.equal(actual,expected,'raw log2 word '+(word>>>0).toString(16));cases++;}
 // Negative operands bypass the established rho magnification guard, allowing
 // every subnormal and normal mantissa to exercise the exact scalar path.
 for(let m=1;m<=0x7fffff;m++)check(0x80000000|m);
 for(const exp of [1,126,127,254])for(let m=0;m<=0x7fffff;m++)check(0x80000000|(exp<<23)|m);
 for(const word of [0xbf000001,0x3f000001,0x3f800000,0x3fb504f3,0x40000000,0x7f7fffff,0x7f800000,0xff800000,0x7fc12345,0x7f812345,0xffc12345,0xff812345])check(word);
 // Both signs and all exponent fields, with reproducible mantissa coverage.
 let r=0x6660;for(let i=0;i<100000;i++){r=(Math.imul(r,1664525)+1013904223)|0;const word=r>>>0;if((word&0x80000000)||(word&0x7fffffff)>0x3f000000)check(word);}
 for(const word of [0,0x80000000,1,0x007fffff,0x00800000,0x3e800000,0x3f000000]){e.__lod_rho.value=word;a.equal(e.__lod_sample(0,0,0,0,0),0,'existing MAG guard');}
 // Full production sampler retains eager metadata reads and minification work.
 const full=instrument(raw,facts),v=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(full.bytes)}),x=v.exports,mem=new DataView(v.memory.buffer),wa=g=>x.__lod_g2w(g)>>>0,entry=x.__lod_alloc(2),slot=x.__lod_slotof(entry),wrapper=x.__lod_wrapper(slot,0x1234),ptr=wa(x.guest_alloc(16));mem.setUint32(ptr,wrapper,true);x.__lod_slot.value=ptr;const fields=require('../tools/layout-offsets.json').layouts.DxObject.fields,offset=n=>fields.find(f=>f.name===n).offset;mem.setUint32(entry+offset('width'),8,true);mem.setUint32(entry+offset('height'),8,true);const rows=[];
 for(const flags of [0,1,32,33,64,65,96,97,544,545,608,609])for(const rho of [0,0x80000000,1,0x007fffff,0x3e800000,0x3f000000,0x3f000001,0x3f800000,0x3fb504f3,0x40000000,0x41000000,0x7f7fffff,0x7f800000,0xff800000,0x7fc12345,0x7f812345,0xffc12345,0xbf800000]){x.__lod_flags.value=flags;x.__lod_rho.value=rho;x.__lod_texels.value=0;x.__lod_calls.value=0;const result=x.__lod_sample(0,3,-4,-0,1.25)>>>0;rows.push([flags,rho>>>0,result,x.__lod_level.value,x.__lod_linear.value,x.__lod_texels.value,x.__lod_u.value>>>0,x.__lod_v.value>>>0]);a.equal(x.__lod_u.value>>>0,0x80000000);a.equal(x.__lod_v.value>>>0,0x3fa00000);}
 x.__lod_slot.value=v.memory.buffer.byteLength-2;a.throws(()=>x.__lod_sample(0,0,0,0,0),WebAssembly.RuntimeError);x.__lod_slot.value=ptr;
 x.__lod_flags.value=33;x.__lod_rho.value=0x40000000;x.__lod_calls.value=0;x.__lod_sample(0,0,0,0,0);const calls=x.__lod_calls.value;
 console.log('SCALAR_LOD_STATE '+JSON.stringify({cases,rows,eagerFault:true}));
 a.equal(calls,0,'minification must eliminate the vector log2 call');
 console.log('PASS production scalar log2 raw IEEE words, full sampler decisions, eager fault and old-cost contract');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
