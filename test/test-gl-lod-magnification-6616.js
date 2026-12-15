'use strict';
const fs=require('fs'),a=require('assert/strict'),{instrument}=require('./helpers/gl-6616-fixture.cjs'),{bootRenderHarness}=require('./render-helper');
async function main(){const raw=fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm'),facts=JSON.parse(fs.readFileSync(process.argv[3]||'build/watx-facts.json')),fixture=instrument(raw,facts),h=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(fixture.bytes),beforeInstantiate:async(ctx)=>{ctx.entropySeed=6616;ctx.guestNowMs=()=>123456;ctx.realNowMs=()=>123456;}}),e=h.exports,v=new DataView(h.memory.buffer),bits=new DataView(new ArrayBuffer(4)),f=x=>{bits.setFloat32(0,x,true);return bits.getUint32(0,true)},number=x=>{bits.setUint32(0,x,true);return bits.getFloat32(0,true)},wa=g=>e.__lod_g2w(g)>>>0;
const entry=e.__lod_alloc(2),slot=e.__lod_slotof(entry),wrapper=e.__lod_wrapper(slot,0x1234),ptr=wa(e.guest_alloc(16));v.setUint32(ptr,wrapper,true);e.__lod_slot.value=ptr;const fields=require('../tools/layout-offsets.json').layouts.DxObject.fields,offset=n=>fields.find(f=>f.name===n).offset;v.setUint32(entry+offset('width'),8,true);v.setUint32(entry+offset('height'),8,true);
let samples=0;const rows=[];function sample(rho,flags){e.__lod_rho.value=rho;e.__lod_flags.value=flags;e.__lod_calls.value=0;e.__lod_texels.value=0;e.__lod_level.value=-1;e.__lod_linear.value=-1;const result=e.__lod_sample(0,3,-4,-0,1.25)>>>0;rows.push([rho>>>0,flags,result,e.__lod_level.value,e.__lod_linear.value,e.__lod_texels.value,e.__lod_u.value>>>0,e.__lod_v.value>>>0]);a.equal(e.__lod_u.value>>>0,f(-0));a.equal(e.__lod_v.value>>>0,f(1.25));samples++;return e.__lod_calls.value;}
for(const flags of [0,1,32,33,64,65,96,97,512|32,512|33,512|96,512|97]){
 for(const rho of [0,0x80000000,1,0x007fffff,0x00800000,f(0.25),0x3effffff,f(0.5)]){sample(rho,flags);a.equal(e.__lod_level.value,0);a.equal(e.__lod_linear.value,flags&1);a.equal(e.__lod_texels.value,1);}
 for(const rho of [0x3f000001,f(1),0x3f800001,f(Math.SQRT2),f(2),f(8),0x7f7fffff,0x7f800000,0xff800000,0x7fc12345,0x7f812345,0xffc12345,f(-0.25),f(-2)])sample(rho,flags);
}
// All subnormal mantissas, then the largest relevant normal exponent's
// mantissas. Smaller normal exponents only subtract a larger exact integer.
let maximum=-Infinity;for(let mantissa=1;mantissa<=0x7fffff;mantissa++){const x=number(e.__lod_log2(mantissa));a(x<0);const y=number(e.__lod_log2(0x3e800000|mantissa));a(y<0);if(y>maximum)maximum=y;}a(maximum<0);a.equal(number(e.__lod_log2(f(0.5))),-1);a.equal(number(e.__lod_log2(0)),-Infinity);a.equal(number(e.__lod_log2(0x80000000)),-Infinity);
// An invalid original eager slot load still traps before pure arithmetic.
const save=e.__lod_slot.value;e.__lod_slot.value=h.memory.buffer.byteLength-2;a.throws(()=>e.__lod_sample(0,0,0,0,0),WebAssembly.RuntimeError);e.__lod_slot.value=save;
const calls=sample(f(0.25),33);if(process.env.GL6616_CONTROL==='1')a.equal(calls,1);else a.equal(calls,0,'magnification must eliminate the old log2 cost');
console.log('LOD_STATE '+JSON.stringify({samples,maximum,rows,subnormalAndMantissaCases:16777214,eagerFault:true}));console.log('PASS exact magnification decisions and old-cost contract');}
main().catch(e=>{console.error(e);process.exitCode=1;});
