'use strict';
const assert = require('node:assert/strict');
const { compileSrcWasm } = require('./compile-src');
const { createHostImports } = require('../lib/host-imports');

// Microsoft _clearfp: report prior CRT exception flags, then FCLEX; this is
// not _fpreset. In particular condition codes, TOP, CW and stack survive.
// https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/clear87-clearfp
// Literal x87 -> FLOAT.H bits, also confirmed by static original MSVCRT code.
const flags = [[1,16],[2,0x80000],[4,8],[8,4],[16,2],[32,1]];
const api = require('../src/api_table.json').find(x => x.name === '_clearfp');
assert(api && api.nargs === 0 && api.convention === 'cdecl', '_clearfp registration');
const extra = `
(func (export "test_seed") (param $cw i32) (param $sw i32) (param $top i32)
 (global.set $fpu_cw (local.get $cw)) (global.set $fpu_sw (local.get $sw))
 (global.set $fpu_top (local.get $top))
 (global.set $fpu_tag (i32.const 255)) (global.set $fpu_raw_tag (i32.const 255)))
(func (export "test_phys") (param $i i32) (param $v f64)
 (call $fpu_set_phys (local.get $i) (local.get $v)))
(func (export "test_cw") (result i32) (global.get $fpu_cw))
(func (export "test_raw") (result i32) (global.get $fpu_raw_tag))
(func (export "test_bank") (result i32) (global.get $fpu_base))
`;
function makePe() {
 const b=Buffer.alloc(0x600),pe=0x80,opt=pe+24,section=opt+0xe0;
 const u16=(p,v)=>b.writeUInt16LE(v,p),u32=(p,v)=>b.writeUInt32LE(v,p);
 u16(0,0x5a4d);u32(0x3c,pe);u32(pe,0x4550);u16(pe+4,0x14c);u16(pe+6,1);
 u16(pe+20,0xe0);u16(pe+22,0x10f);u16(opt,0x10b);u32(opt+4,0x400);
 u32(opt+16,0x1000);u32(opt+20,0x1000);u32(opt+28,0x400000);
 u32(opt+32,0x1000);u32(opt+36,0x200);u32(opt+56,0x2000);u32(opt+60,0x200);u32(opt+92,16);
 u32(opt+104,0x1100);u32(opt+108,40);b.write('.text\0\0\0',section,'ascii');
 u32(section+8,0x400);u32(section+12,0x1000);u32(section+16,0x400);
 u32(section+20,0x200);u32(section+36,0xe0000060);
 b.set([0xff,0x15,0x40,0x11,0x40,0,0xc3],0x200); // CALL [IAT]; RET
 u32(0x300,0x1130);u32(0x30c,0x1180);u32(0x310,0x1140);
 u32(0x330,0x1190);u32(0x340,0x1190);
 b.write('MSVCRT.dll\0',0x380,'ascii');b.write('_clearfp\0',0x392,'ascii');return b;
}
async function main() {
 const binary=compileSrcWasm((file,s)=>file==='13-exports.wat'?s+extra:s);
 const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
 const ctx={exports:null,getMemory:()=>memory.buffer}, {host}=createHostImports(ctx);
 Object.assign(host,{memory,log:()=>{},log_i32:()=>{},exit:()=>{},
  crash_unimplemented:()=>{throw Error('unexpected unimplemented API');}});
 const module_=await WebAssembly.compile(binary),e=(await WebAssembly.instantiate(module_,{host})).exports;
 ctx.exports=e;
 const b=(await WebAssembly.instantiate(module_,{host})).exports;
 b.init_thread(1,0x400000,0,0,0,0,0);
 const mem=new Uint8Array(memory.buffer),pe=makePe();mem.set(pe,e.get_staging());
 assert.equal(e.load_pe(pe.length)>>>0,0x401000);
 const thunk=e.guest_read32(0x401140)>>>0;
 assert(thunk>=(e.get_thunk_base()>>>0)&&thunk<(e.get_thunk_base()>>>0)+0x40000,'public IAT resolved');
 for(let i=0;i<8;i++){e.test_phys(i,i%2?-1.5:19.25);b.test_phys(i,100+i);}
 const bank=x=>Buffer.from(mem.slice(x.test_bank(),x.test_bank()+128));
 const env=x=>[x.test_cw(),x.get_fpu_sw(),x.get_fpu_top(),x.get_fpu_tags(),x.test_raw()];
 const savedBank=bank(e);b.test_seed(0x147f,0xb5ff,6);const other=env(b),otherBank=bank(b);
 const regs=['ecx','edx','ebx','ebp','esi','edi'],stack=0x700000;let calls=0;
 for(const cw of [0x037f,0x027f,0x1c00])for(let top=0;top<8;top++)
 for(const condition of [0,0x4700,0x8000,0xc700])for(let exceptions=0;exceptions<128;exceptions++){
  const sw=condition|exceptions,expected=flags.reduce((v,[bit,result])=>v|((sw&bit)?result:0),0);
  e.test_seed(cw,sw,top);regs.forEach((r,i)=>e['set_'+r](0x12345000+i*0x101));
  const savedRegs=regs.map(r=>e['get_'+r]());
  const lazy=[e.get_flag_op(),e.get_flag_a(),e.get_flag_b(),e.get_flag_res(),e.get_flag_sign_shift()];
  e.guest_write32(stack,0);e.guest_write32(stack+4,0xdeadbeef);
  e.set_esp(stack);e.set_eip(0x401000);e.run(10000);
  assert.equal(e.get_eip(),0,'public x86 return');assert.equal(e.get_esp(),stack+4,'cdecl ESP');
  assert.equal(e.get_eax(),expected,'abstract prior exception flags');
  assert.deepEqual(env(e),[cw,sw&0x7f00,top,255,255],'FCLEX only');
  assert.deepEqual(regs.map(r=>e['get_'+r]()),savedRegs,'other GPRs');
  assert.deepEqual([e.get_flag_op(),e.get_flag_a(),e.get_flag_b(),e.get_flag_res(),e.get_flag_sign_shift()],lazy,'lazy flags');
  assert.equal(e.guest_read32(stack+4)>>>0,0xdeadbeef,'stack canary');
  assert.deepEqual(bank(e),savedBank,'physical FPU payload');
  assert.deepEqual(env(b),other,'sibling environment');assert.deepEqual(bank(b),otherBank,'sibling payload');
  // An immediate second call reports no stale exceptions while preserving CC.
  e.set_esp(stack);e.set_eip(0x401000);e.run(10000);
  assert.equal(e.get_eax(),0,'cleared repeat result');calls+=2;
 }
 console.log('PASS _clearfp: '+calls+' public PE/IAT/x86 calls; all exception combinations, conditions/busy, CW/TOP/tags/payload/ABI/thread isolation');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
