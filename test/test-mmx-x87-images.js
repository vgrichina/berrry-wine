'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const fs=require('fs'),a=require('assert/strict');
const le=x=>[x&255,x>>>8&255,x>>>16&255,x>>>24],Q=0x8123456789abcdefn,R=0x923456789abcdef1n;
async function run(file=process.env.WINE_ASSEMBLY_WASM || 'build/wine-assembly.wasm',regions){
 const bytes=fs.readFileSync(file),mod=await WebAssembly.compile(bytes),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true}),imports={};
 for(const i of WebAssembly.Module.imports(mod))(imports[i.module]||={})[i.name]=i.kind==='memory'?memory:i.name==='math_log2'?Math.log2:i.name==='math_pow2'?x=>2**x:()=>0;
 const instantiate=()=>new WebAssembly.Instance(mod,imports).exports,e=instantiate(),mem=new Uint8Array(memory.buffer),dv=new DataView(memory.buffer),g=(x,ex=e)=>ex.guest_to_wasm(x)>>>0;
 const map=regions?JSON.parse(fs.readFileSync(regions)):require('../tools/region-layout').layout().regions,base=n=>{const x=map.find(r=>r.name==='$'+n);a(x,n);return x.base;},meta=base('FPU_IMAGE_META'),fp=base('FPU_FILE'),xm=base('XMM_FILE');
 const pe=fs.readFileSync('test/binaries/notepad.exe');mem.set(pe,e.get_staging());a(checkLoadPeEntry(e.load_pe(pe.length)));e.set_fault_unmapped(2);e.set_uop(0);e.set_esp(0x1108000);
 let pc=0x1820000;const input=0xc02000,out=0xc03000,save=0xc04000,env=0xc01000,rows=[];
 function write(ex,at,b){b.forEach((v,i)=>ex.guest_write8(at+i,v));}
 function exec(b,ex=e,budget=1,at){if(at===undefined){at=pc;pc+=256;write(ex,at,[...b,0xeb,0]);}ex.clear_yield();ex.set_eip(at);ex.run(budget);return at;}
 function raw(m=Q,se=0x4000){dv.setBigUint64(g(input),m,true);dv.setUint16(g(input)+8,se,true);}
 const fld=[0xdb,0x2d,...le(input)],fst=[0xdb,0x3d,...le(out)],fild=[0xdf,0x2d,...le(input)],fist=[0xdf,0x3d,...le(out)];
 function init(top=0){e.set_uop(0);exec([0xdb,0xe3]);raw();exec([...Array(8).fill(fld).flat(),0xdb,0xe3]);[0x37f,top<<11,0xffff,0,0,0,0].forEach((v,i)=>e.guest_write32(env+i*4,v));exec([0xd9,0x25,...le(env)]);}
 function image(ex=e,tid=0){return Array.from({length:8},(_,p)=>({mant:BigInt.asUintN(64,ex.get_mmx(p)).toString(16),se:dv.getUint16(meta+tid*32+p*2,true)}));}
 function state(ex=e,tid=0){return {images:image(ex,tid),top:ex.get_fpu_top(),tags:ex.get_fpu_tags(),fpu:Buffer.from(mem.subarray(fp+tid*128,fp+(tid+1)*128)).toString('hex'),metadata:Buffer.from(mem.subarray(meta+tid*32,meta+(tid+1)*32)).toString('hex')};}
 function check(name,fn){try{fn();rows.push({name,pass:true});}catch(error){rows.push({name,pass:false,error:error.stack});}}
 for(const top of [0,3,7])for(const repeated of [false,true]){
  check('m80 FXCH/register copies/sign roundtrip top='+top+' repeated='+repeated,()=>{
   init(top);raw(Q,0x4000);exec(fld);const p=(top+7)&7;raw(R,0xc001);exec(fld);const q=(top+6)&7;
   exec([0xd9,0xc9]);a.deepEqual(image()[q],{mant:Q.toString(16),se:0x4000});a.deepEqual(image()[p],{mant:R.toString(16),se:0xc001});
   exec([0xd9,0xe0]);a.equal(image()[q].se,0xc000);exec([0xd9,0xe1]);a.equal(image()[q].se,0x4000);
   exec([0xdd,0xd1]);a.deepEqual(image()[p],image()[q]);exec([0xd9,0xc0]);const n=(q+7)&7;a.deepEqual(image()[n],image()[q]);exec(fst);a.equal(dv.getBigUint64(g(out),true),Q);a.equal(dv.getUint16(g(out)+8,true),0x4000);a.deepEqual(image()[n],{mant:Q.toString(16),se:0x4000});
  });
  check('nonzeroTOP FNSAVE/FRSTOR literal slot order '+top+' '+repeated,()=>{
   init(top);for(let i=0;i<8;i++){raw(Q+BigInt(i),0x4000+i);exec(fld);}const before=image();exec([0xdd,0x35,...le(save)]);a.equal((dv.getUint16(g(save)+4,true)>>>11)&7,top);
   for(let i=0;i<8;i++){a.equal(dv.getBigUint64(g(save)+28+i*10,true),BigInt('0x'+before[(top+i)&7].mant));a.equal(dv.getUint16(g(save)+36+i*10,true),before[(top+i)&7].se);}
   exec([0x0f,0x6e,0xc0]);exec([0xdd,0x25,...le(save)]);a.equal(e.get_fpu_top(),top);a.deepEqual(image(),before);
  });
  check('FREE/pop/FNINIT/FLDENV payload lifetime '+top+' '+repeated,()=>{
   init(top);raw();exec(fld);const p=(top+7)&7,before=image();exec([0xdd,0xc0]);a.deepEqual(image(),before);exec([0xd9,0xf7,0xd9,0xf6]);a.deepEqual(image(),before);exec([0xdb,0xe3]);a.deepEqual(image(),before);exec([0xd9,0x25,...le(env),0x0f,0x77]);a.deepEqual(image(),before);a.equal(image()[p].mant,Q.toString(16));
  });
 }
 for(const integer of [9007199254740993n,-9007199254740995n,-9223372036854775808n,0n,9223372036854775807n]){
  check('FILD exact image + FIST '+integer,()=>{init();dv.setBigInt64(g(input),integer,true);exec(fild);const mag=integer<0n?-integer:integer,shift=mag?64-mag.toString(2).length:0,want=mag?(mag<<BigInt(shift)):0n,se=mag?(16383+63-shift)|(integer<0n?32768:0):0;a.deepEqual(image()[7],{mant:want.toString(16),se});exec(fist);a.equal(dv.getBigInt64(g(out),true),integer);a.deepEqual(image()[7],{mant:want.toString(16),se});});
  check('FILD save/restore exact FIST '+integer,()=>{init();dv.setBigInt64(g(input),integer,true);exec(fild);exec([0xdd,0x35,...le(save)]);exec([0xdd,0x25,...le(save)]);exec(fist);a.equal(dv.getBigInt64(g(out),true),integer);});
  if(integer!==-9223372036854775808n)check('FILD FCHS retains signed shadow '+integer,()=>{init();dv.setBigInt64(g(input),integer,true);exec([...fild,0xd9,0xe0,...fist]);a.equal(dv.getBigInt64(g(out),true),-integer);});
 }
 check('MMX destination clears FILD shadow, keeps neighbors',()=>{init();dv.setBigInt64(g(input),9007199254740993n,true);exec(fild);const before=image();e.set_eax(42);exec([0x0f,0x6e,0xf8]);const now=image();for(let p=0;p<7;p++)a.deepEqual(now[p],before[p]);a.deepEqual(now[7],{mant:'2a',se:65535});[0x37f,7<<11,0,0,0,0,0].forEach((v,i)=>e.guest_write32(env+i*4,v));exec([0xd9,0x25,...le(env),...fist]);a.equal(dv.getBigInt64(g(out),true),-9223372036854775808n);});
 // Explicitly enabled native-x87 uses coherent fallback.
 for(const repeated of [false,true])check('installed generic x87 loop '+repeated,()=>{init();raw();const body=[...fld,0xd9,0xe0,...fst,0x49],at=pc;pc+=256;write(e,at,[...body,0x75,256-(body.length+2),0xc3]);e.set_uop(1);e.set_uop_x87_native(1);const prog=e.uop_compile(at);a(prog,'x87 generic loop must compile');e.uop_install(at,prog);for(let i=0;i<2;i++){e.set_ecx(3);e.set_esp(0x1108000);e.guest_write32(0x1108000,0);const entered=e.uop_stats(4),ops=e.uop_x87_ops();exec(null,e,100,at);a(e.uop_stats(4)>entered,'installed tier entered');a(e.uop_x87_ops()>ops,'central service entered');a.equal(dv.getBigUint64(g(out),true),Q);a.equal(dv.getUint16(g(out)+8,true),0xc000);a.equal(e.get_ecx(),0);}});
 check('mixed x87/MMX loop compiles and keeps the full images',()=>{init();raw();const body=[...fld,0x0f,0x6f,0xdf,0x0f,0x77,0x49],at=pc;pc+=256;write(e,at,[...body,0x75,256-(body.length+2),0xc3]);e.set_uop(1);e.set_uop_x87_native(1);const prog=e.uop_compile(at);a(prog,'mixed x87/MMX loop must compile');e.uop_install(at,prog);for(let i=0;i<2;i++){e.set_ecx(3);e.set_esp(0x1108000);e.guest_write32(0x1108000,0);const entered=e.uop_stats(4);exec(null,e,100,at);a(e.uop_stats(4)>entered,'installed tier entered');a.equal(e.get_ecx(),0);a.deepEqual(image()[3],{mant:Q.toString(16),se:65535});a.deepEqual(image()[7],{mant:Q.toString(16),se:0x4000});a.equal(e.get_fpu_tags(),0);}});
 for(const form of [[0x0f,0x6f,0x3d],[0x0f,0xfc,0x3d],[0x0f,0x70,0x3d]])check('straddling MMX fault preserves full80 '+form.join(','),()=>{init(3);raw();exec(fld);const page=0xe5000000;a(e.test_virtual_map_commit(page,4096));const before=state();let trapped=false;try{exec([...form,...le(page+4092),...(form[1]===0x70?[0]:[])]);}catch(error){a(error instanceof WebAssembly.RuntimeError);trapped=true;}a(trapped);a.deepEqual(state(),before);});
 check('FLD m80 second access fault preserves destination',()=>{init(3);const page=0xe5100000;a(e.test_virtual_map_commit(page,4096));const before=state();let trapped=false;try{exec([0xdb,0x2d,...le(page+4088)]);}catch(error){a(error instanceof WebAssembly.RuntimeError);trapped=true;}a(trapped);a.deepEqual(state(),before);});
 check('nested bridge restores full image, approximation and integer shadow',()=>{init(3);dv.setBigInt64(g(input),9007199254740993n,true);exec(fild);const before=state();const outer=e.win16_bridge_frame_begin();a(outer);e.set_mmx(2,R);exec([0xd9,0xe0]);const middle=state(),inner=e.win16_bridge_frame_begin();a(inner);e.set_mmx(6,Q);exec([0xdb,0xe3]);a.equal(e.win16_bridge_frame_end(inner),1);a.deepEqual(state(),middle);a.equal(e.win16_bridge_frame_end(outer),1);a.deepEqual(state(),before);exec(fist);a.equal(dv.getBigInt64(g(out),true),9007199254740993n);});
 check('dynamic attachment two instances + reused tid metadata',()=>{init();const before=state(),b=instantiate();b.init_thread(1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),0);b.set_fault_unmapped(2);b.set_uop(0);b.set_esp(0x1118000);a.equal(dv.getUint32(meta+32+16,true),0);b.set_mmx(4,R);a.deepEqual(image(b,1)[4],{mant:R.toString(16),se:65535});a.deepEqual(state(),before);raw();exec(fld,b);const bs=state(b,1),bank1=()=>({fpu:Buffer.from(mem.subarray(fp+128,fp+256)).toString('hex'),metadata:Buffer.from(mem.subarray(meta+32,meta+64)).toString('hex')});const held=bank1();e.set_mmx(4,Q);a.deepEqual(state(b,1),bs);b.init_thread(2,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),0);a.equal(dv.getUint32(meta+64+16,true),0);b.set_mmx(4,42n);a.deepEqual(bank1(),held);b.init_thread(1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),0);a.equal(dv.getUint32(meta+32+16,true),0);a.equal(b.get_fpu_tags(),0);a.equal(b.get_mmx(4),0n);a.deepEqual(image()[4],{mant:Q.toString(16),se:65535});});
 for(const form of [[0x0f,0x6f,0x3d],[0x0f,0x6e,0x3d],[0x0f,0xfc,0x3d],[0x0f,0xc4,0x3d],[0x0f,0x70,0x3d],[0x0f,0xf6,0x3d]])check('redirected fault no destination commit '+form.join(','),()=>{init(3);raw();exec(fld);e.set_fs_base(env+256);e.guest_write32(env+256,-1);const before=state();e.set_fault_unmapped(3);exec([...form,...le(0xe6200000),...([0xc4,0x70].includes(form[1])?[0]:[])]);a.equal(e.get_eip(),0);a.equal(e.get_yield_reason(),2);a.deepEqual(state(),before);e.set_fault_unmapped(2);});
 return {module:file,cases:rows.length,failures:rows.filter(r=>!r.pass).length,rows};
}
if(require.main===module)run(process.argv[2],process.argv[3]).then(r=>{if(process.argv[4])fs.writeFileSync(process.argv[4],JSON.stringify(r,null,2));console.log(JSON.stringify({cases:r.cases,failures:r.failures}));if(r.failures)process.exitCode=1;}).catch(error=>{console.error(error);process.exitCode=2;});
module.exports={run};
