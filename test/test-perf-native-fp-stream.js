'use strict';
const a=require('node:assert/strict'),c=require('node:crypto'),vm=require('node:vm');
const {compile}=require('../tools/watx.js'),W=require('../lib/snapshot/wasm-state.js');
const S=require('../tools/wasm-replay/wasm-sigs.js'),{create}=require('../tools/perf-sha256-stream.cjs'),{observe}=require('../tools/perf-native-fp-stream.cjs');
async function main(){
const source=`
(import "host" "memory" (memory 1 1 shared))
(import "host" "ping" (func $ping))
(export "memory" (memory 0))
(global $single (mut f32) (f32.const 0))
(global $double (mut f64) (f64.const 0))
(global $fpu_base (mut i32) (i32.const 256))
(global $mmx_base (mut i32) (i32.const 384))
(global $fpu_image_base (mut i32) (i32.const 448))
(global $fpu_top (mut i32) (i32.const 0))
(global $fpu_cw (mut i32) (i32.const 895))
(global $fpu_sw (mut i32) (i32.const 0))
(global $fpu_tag (mut i32) (i32.const 65535))
(global $fpu_ext (mut i32) (i32.const 0))
${['fpu_base','mmx_base','fpu_image_base','fpu_top','fpu_cw','fpu_sw','fpu_tag','fpu_ext'].map(n=>`(export "${n}" (global $${n}))`).join('\n')}
(func (export "run") (param $trap i32) (effects)
(global.set $single (f32.const -0)) (global.set $double (f64.const inf))
(call $ping) (if (local.get $trap) (then (unreachable))))
(func (export "bad") (effects) (global.set $single (f32.const nan)))
(func (export "get") (result i32) (global.get $fpu_top))`;
const bytes=W.prepareModuleBytes(Buffer.from(compile(source,new Map(),{mode:'production'}).wasmBinary)),sigs=S.parse(bytes);
const facts={globals:sigs.exports.filter(e=>e.kind==='global'&&(e.name.startsWith('fpu_')||e.name==='mmx_base')).map(e=>({name:'$'+e.name,index:e.index}))};
function execute(factory){
 const observer=factory(WebAssembly,S.parse,facts,create),WA=observer.webAssembly;
 const module=new WA.Module(bytes),memory=new WebAssembly.Memory({initial:1,maximum:1,shared:true});
 const raw=new Uint8Array(memory.buffer);for(let i=256;i<480;i++)raw[i]=(i*19)&255;
 const reference=c.createHash('sha256');let expectedEvents=0,capturing=true;
 function capture(kind,name,phase){if(!capturing)return;expectedEvents++;reference.update(JSON.stringify([kind,name,phase]));
  for(const row of observer.instances){const out=Buffer.alloc(sigs.globals.filter(g=>g.mutable&&(g.type===0x7d||g.type===0x7c)).reduce((n,g)=>n+(g.type===0x7d?4:8),0));let at=0;
   for(const g of sigs.globals.filter(g=>g.mutable&&(g.type===0x7d||g.type===0x7c))){const value=row.exports['__wrg'+g.index].value;if(g.type===0x7d){out.writeFloatLE(value,at);at+=4;}else{out.writeDoubleLE(value,at);at+=8;}}reference.update(out);
   for(const [name,size]of [['fpu_base',128],['mmx_base',64],['fpu_image_base',32]]){const start=row.exports[name].value;reference.update(raw.subarray(start,start+size));}
   const ctl=Buffer.alloc(20);['fpu_top','fpu_cw','fpu_sw','fpu_tag','fpu_ext'].forEach((n,i)=>ctl.writeUInt32LE(row.exports[n].value>>>0,i*4));reference.update(ctl);
  }
 }
 const all=[];let calls=0,throwHost=false;
 function ping(){capture('import','ping','call');raw[256+calls%128]^=0x83;calls++;for(const [i,row]of observer.instances.entries()){
  ['fpu_top','fpu_cw','fpu_sw','fpu_tag','fpu_ext'].forEach((n,j)=>row.exports[n].value=calls*(11+j*2)+i*31+j);
  for(const g of sigs.globals.filter(g=>g.mutable&&(g.type===0x7d||g.type===0x7c)))row.exports['__wrg'+g.index].value=g.type===0x7d?(i?-Infinity:-0):(i?-0:Infinity);
 }if(throwHost){capture('import','ping','throw');throw Error('raw host failure');}capture('import','ping','return');}
 for(let i=0;i<2;i++)all.push(new WA.Instance(module,{host:{memory,ping}}));
 observer.start();a.throws(()=>observer.start(),/duplicate start/);
 for(const [i,trap,hostFail,exposed]of [[0,0,false],[1,1,false],[0,0,false],[1,0,true],[0,0,false,true]]){const target=exposed?observer.instances[i].exports:all[i].exports;throwHost=hostFail;capture('export','run','call');if(trap||hostFail){a.throws(()=>target.run(trap),hostFail?/raw host failure/:WebAssembly.RuntimeError);capture('export','run','throw');}else{target.run(trap);capture('export','run','return');}}
 capture('export','get','call');a.equal(observer.instances[0].exports.get(),observer.instances[0].exports.fpu_top.value);capture('export','get','return');
 const proof=observer.finish();a.equal(proof.sha256,reference.digest('hex'));a.equal(proof.events,expectedEvents);a.equal(proof.instances,2);a.deepEqual(Array.from(proof.fpPerInstance),[2,2]);a.equal(proof.nans,0);a.equal(proof.raw80,true);a.throws(()=>observer.finish(),/inactive\/duplicate/);
 capturing=false;throwHost=false;
 // Later guest mutations remain possible; a finished proof is immutable.
 all[0].exports.run(0);a.equal(proof.events,expectedEvents);
 return proof;
}
const proof=execute(observe);
// Serialize the exact factory into an isolated shell-like context. Node-only
// byte IO and hashing remain in the independent reference, outside the factory.
const portable=vm.runInNewContext('('+observe.toString()+')',{Uint8Array,DataView});
a.equal(execute(portable).sha256,proof.sha256);
const broken=observe(WebAssembly,S.parse,facts,create),mod=new broken.webAssembly.Module(bytes),mem=new WebAssembly.Memory({initial:1,maximum:1,shared:true});
const instance=new broken.webAssembly.Instance(mod,{host:{memory:mem,ping(){}}});broken.start();a.throws(()=>instance.exports.bad(),/rejects NaN/);a(broken.finish().nans>0);
a.throws(()=>new (observe(WebAssembly,S.parse,{globals:[]},create).webAssembly.Instance)(new WebAssembly.Module(bytes),{host:{memory:mem,ping(){}}}),/module census missing/);
const asyncProofs=[];
for(const binary of [false,true]){const o=observe(WebAssembly,S.parse,facts,create),wa=o.webAssembly,memory=new WebAssembly.Memory({initial:1,maximum:1,shared:true});
 const m=binary?bytes:await wa.compile(bytes),v=await wa.instantiate(m,{host:{memory,ping(){}}}),instance=binary?v.instance:v;
 a(instance.exports.run);o.start();instance.exports.run(0);asyncProofs.push(o.finish());}
a.deepEqual(asyncProofs[0],asyncProofs[1],'actual module and binary async instantiation streams');
const fixtureOut=process.argv.find(v=>v.startsWith('--fixture-out='));if(fixtureOut)require('node:fs').writeFileSync(fixtureOut.slice(14),JSON.stringify({kind:'authored-native-fp-control',bytes:Array.from(bytes),facts,expected:proof,moduleSha256:c.createHash('sha256').update(bytes).digest('hex'),node:process.version})+'\n',{flag:'wx'});
console.log('PASS portable raw FP stream: independent crypto every byte, all instances/crossings/raw80/control/signed-zero/infinity/trap/NaN/lifecycle');

}
main().catch(e=>{console.error(e);process.exitCode=1;});
