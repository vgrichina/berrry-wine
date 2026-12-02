'use strict';
const assert = require('node:assert/strict');
const {compileSrcWasm} = require('./compile-src');
const {createHostImports} = require('../lib/host-imports');
// Public contract: unsigned int, zero/nonzero; Microsoft CRT 5.00.7022's packed
// branch takes the low two bytes (static inspection only, no DLL execution).
// https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/ismbcgraph-functions
// DBCS U+3000 mappings: Microsoft's WindowsBestFit bestfit{cp}.txt at
// https://www.unicode.org/Public/MAPPINGS/VENDORS/MICSFT/WindowsBestFit/
const api = require('../src/api_table.json').find(x => x.name === '_ismbcspace');
assert(api && api.nargs === 1 && api.convention === 'cdecl');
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
  // PUSH [esp+4]; CALL [IAT]; LEA esp,[esp+4]; RET (preserves flags).
  b.set([0xff,0x74,0x24,0x04,0xff,0x15,0x40,0x11,0x40,0,0x8d,0x64,0x24,0x04,0xc3],0x200);
  u32(0x300,0x1130);u32(0x30c,0x1180);u32(0x310,0x1140);
  u32(0x330,0x1190);u32(0x340,0x1190);
  b.write('MSVCRT.dll\0',0x380,'ascii');b.write('_ismbcspace\0',0x392,'ascii');return b;
}
(async()=>{
  const binary=compileSrcWasm((file,s)=>file==='13-exports.wat'?s+`
  (func (export "test_locale_changed") (param $v i32)
    (i32.atomic.store offset=4 (global.get $CRT_OVERRIDE_TABLE) (local.get $v)))`:s);
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const ctx={exports:null,getMemory:()=>memory.buffer},{host}=createHostImports(ctx);
  Object.assign(host,{memory,log:()=>{},log_i32:()=>{},exit:()=>{},crash_unimplemented:()=>{throw Error('unsupported CRT locale');}});
  const mod=await WebAssembly.compile(binary),e=(await WebAssembly.instantiate(mod,{host})).exports;ctx.exports=e;
  const sibling=(await WebAssembly.instantiate(mod,{host})).exports;
  const pe=makePe();new Uint8Array(memory.buffer).set(pe,e.get_staging());assert.equal(e.load_pe(pe.length)>>>0,0x401000);
  sibling.init_thread(1,0x400000,e.get_code_start(),e.get_code_end(),
    e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),0);
  const thunk=e.guest_read32(0x401140)>>>0;assert(thunk>=(e.get_thunk_base()>>>0)&&thunk<(e.get_thunk_base()>>>0)+0x40000,'public IAT resolved');
  const stack=0x700000,regs=['ecx','edx','ebx','ebp','esi','edi'];let calls=0;
  const spaces=new Set([9,10,11,12,13,32]);
  const lazy=x=>[x.get_flag_op(),x.get_flag_a(),x.get_flag_b(),x.get_flag_res(),x.get_flag_sign_shift()];
  function call(x,c,want){
    const sp=x===e?stack:stack+0x1000;
    regs.forEach((r,i)=>x['set_'+r](0x12345000+i*0x101));const gprs=regs.map(r=>x['get_'+r]()),flags=lazy(x);
    x.guest_write32(sp,0);x.guest_write32(sp+4,c);x.guest_write32(sp+8,0xdeadbeef);
    x.set_esp(sp);x.set_eip(0x401000);x.run(1000);
    assert.equal(x.get_eip(),0,'executed RET');assert.equal(x.get_esp(),sp+4,'cdecl caller keeps argument');
    assert.equal(x.get_eax(),want,`cp=${x.get_ansi_code_page()} c=${(c>>>0).toString(16)}`);
    assert.equal(x.guest_read32(sp+4)>>>0,c>>>0,'unsigned argument preserved');assert.equal(x.guest_read32(sp+8)>>>0,0xdeadbeef);
    assert.deepEqual(regs.map(r=>x['get_'+r]()),gprs,'other GPRs');assert.deepEqual(lazy(x),flags,'flags');calls++;
  }
  assert.equal(e.get_ansi_code_page(),1252);
  for(const [cp,pair] of [[1252,-1],[437,-1],[932,0x8140],[936,0xa1a1],[949,0xa1a1],[950,0xa140],[1361,0xd931]]){
    e.set_ansi_code_page(cp);sibling.set_ansi_code_page(cp===950?932:950);
    for(let c=0;c<=0xffff;c++)call(e,c,c<=255?(spaces.has(c)?8:0):(c===pair?1:0));
    // Values >255 must not alias their low byte's ASCII whitespace. The
    // legacy packed path ignores bits 16..31, but retains both low bytes.
    for(const c of [0x10009,0x10020,0x10074,0xffffffff,0x80000009,0x80000020,0x80008140,0x100a140,0xffffa1a1,0x8000d931])
      call(e,c,(c&0xffff)===pair?1:0);
    call(sibling,sibling.get_ansi_code_page()===932?0x8140:0xa140,1);
    call(e,0x74,0);call(e,0x20,8);call(e,0x09,8);
  }
  // Non-C locales are implemented only by a real CRT, whose export binds
  // directly. If its sticky shared locale guard is set, a native-only thunk
  // must fail fast rather than guess at that CRT's tables.
  e.test_locale_changed(1);
  assert.throws(()=>call(e,32,8),/unsupported CRT locale/);
  assert.throws(()=>call(sibling,32,8),/unsupported CRT locale/);
  e.test_locale_changed(0);call(e,32,8);call(sibling,32,8);
  console.log(`PASS _ismbcspace: ${calls} public PE/IAT/x86 calls; all 16-bit values in seven ACPs, packed DBCS spaces/boundaries, uint32, C locale/unsupported locale guard, cdecl/flags/GPR/stack and sibling isolation`);
})().catch(e=>{console.error(e);process.exitCode=1;});
