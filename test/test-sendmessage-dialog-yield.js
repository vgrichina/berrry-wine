'use strict';
// Public dialog SendMessage calls must retain a live guest stack across a
// host-serviced LoadLibrary yield, then apply the DLGPROC result convention.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {MiniPe} = require('./helpers/mini-pe');
const {bootRenderHarness} = require('./render-helper');
const {checkLoadPeEntry} = require('../lib/process-boot');
function fixture() {
  const p = new MiniPe({imports:{'USER32.dll':['CreateDialogIndirectParamA','SendMessageA','SendMessageW','SetWindowLongA','GetMessageA'], 'KERNEL32.dll':['LoadLibraryA']}});
  for(const n of ['procPtr','driverAPtr','driverWPtr','hwnd','entered','afterLoad','continued','answer','handled','nested','nestedResult'])p.data(n,4);
  p.data('msg',28);p.data('args',16);p.data('dll','dialog-yield.dll');
  const t=Buffer.alloc(24);t.writeUInt32LE(0x80000000);t.writeUInt16LE(40,14);t.writeUInt16LE(30,16);p.data('template',t);
  p.dataLabel('procPtr',0,'proc');p.dataLabel('driverAPtr',0,'driverA');p.dataLabel('driverWPtr',0,'driverW');
  p.label('entry');p.ret();
  for(const suffix of ['A','W']) {
    p.label('driver'+suffix);
    p.push(0xabcdef01);p.push(0x12345678);p.push(0x408);p.pushMem('hwnd');p.callImport('SendMessage'+suffix);
    p.storeEax('answer');p.incMem('continued');p.ret();
  }
  p.label('proc');p.cmpArg(8,0x408);p.jz('custom');p.cmpArg(8,0x409);p.jz('inner');p.movEax(0);p.ret(16);
  p.label('custom');p.incMem('entered');
  for(let i=0;i<4;i++){p._b(0x8b,0x44,0x24,4+i*4);p.storeEax(p.addr('args')+i*4);}
  p.push(0x900);p.push(0x900);p.pushMem('hwnd');p.pushData('msg');p.callImport('GetMessageA');
  p.pushData('dll');p.callImport('LoadLibraryA');p.incMem('afterLoad');
  // Reenter the same dialog: the nested result must not replace the outer
  // invocation's HWND, message or BOOL/result epilog.
  p.push(0);p.push(0);p.push(0x409);p.pushMem('hwnd');p.callImport('SendMessageW');p.storeEax('nestedResult');
  p.push(0x87654321);p.push(0);p.pushMem('hwnd');p.callImport('SetWindowLongA');
  p.loadEax('handled');p.ret(16);
  p.label('inner');p.incMem('nested');p.push(0x10203040);p.push(0);p.pushMem('hwnd');p.callImport('SetWindowLongA');p.movEax(1);p.ret(16);
  return {p,bytes:p.build('entry')};
}
(async()=>{
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+crypto.createHash('sha256').update(bytes).digest('hex'));
  const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes),extraHostOverrides:{has_dll_file:()=>1}});
  const f=fixture(),p=f.p;new Uint8Array(memory.buffer).set(f.bytes,e.get_staging());assert(checkLoadPeEntry(e.load_pe(f.bytes.length)));e.set_api_log(0);
  const rd=n=>e.guest_read32(typeof n==='string'?p.addr(n):n)>>>0;
  const wr=(n,v)=>e.guest_write32(typeof n==='string'?p.addr(n):n,v>>>0);
  const stack=(e.guest_alloc(16384)>>>0)+12288;
  const run=()=>{for(let i=0;i<32&&e.get_eip()&&!e.get_yield_reason();i++)e.run(4096);};
  function start(entry,args=[]) {
    wr(stack,0);args.forEach((v,i)=>wr(stack+4+i*4,v));wr(stack-256,0xdeadbeef);wr(stack+4+args.length*4,0xcafef00d);
    e.set_esp(stack);e.set_eip(entry);e.clear_yield();e.set_ebx(0x55667788);e.set_ebp(0x66778899);e.set_esi(0x778899aa);e.set_edi(0x8899aabb);run();
  }
  start(rd(p.iat.get('CreateDialogIndirectParamA')),[0,p.addr('template'),0,rd('procPtr'),0]);
  assert.equal(e.get_eip(),0);assert.equal(e.get_yield_reason(),0);const hwnd=e.get_eax()>>>0;assert(hwnd);wr('hwnd',hwnd);
  for(const suffix of ['A','W'])for(const handled of [0,1]) {
    for(const n of ['entered','afterLoad','continued','answer','nested','nestedResult'])wr(n,0);wr('handled',handled);
    start(rd('driver'+suffix+'Ptr'));
    assert.equal(rd('entered'),1,'DLGPROC entered exactly once');
    assert.deepEqual([0,4,8,12].map(i=>rd(p.addr('args')+i)),[hwnd,0x408,0x12345678,0xabcdef01],'unaltered HWND/message/payload across the real callback boundary');
    assert.equal(e.get_yield_reason(),7,'SendMessage keeps a custom-page message wait live');
    assert.equal(rd('continued'),0,'caller cannot return before the queued completion arrives');
    e.post_message_q(hwnd,0x900,0x76543210,0x13572468);e.clear_yield();run();
    assert.equal(e.get_yield_reason(),5,'SendMessage exposes the subsequent live host LoadLibrary yield');
    assert.deepEqual([0,4,8,12].map(i=>rd(p.addr('msg')+i)),[hwnd,0x900,0x76543210,0x13572468],'original queued completion reaches the waiting callback');
    assert.equal(rd('continued'),0,'caller remains suspended while the DLGPROC is live');
    assert.equal(rd('afterLoad'),0,'guest continuation awaits host service');
    assert.notEqual(e.get_esp(),stack,'callback retains its own guest frame');
    // Explicit host-service seam: this test models an unavailable DLL result.
    // It does not claim to test the DLL loader or any original game code.
    e.set_eax(0);e.clear_yield();run();
    assert.equal(e.get_yield_reason(),0);assert.equal(e.get_eip(),0);
    assert.equal(rd('afterLoad'),1);assert.equal(rd('continued'),1);assert.equal(rd('nested'),1);
    assert.equal(rd('nestedResult'),0x10203040,'nested invocation has its own DWL_MSGRESULT');
    assert.equal(rd('answer'),handled?0x87654321:0,'TRUE applies DWL_MSGRESULT; FALSE gets dialog default');
    assert.equal(e.get_esp(),stack+4,'exact caller stack cleanup');
    assert.deepEqual([e.get_ebx(),e.get_ebp(),e.get_esi(),e.get_edi()].map(v=>v>>>0),[0x55667788,0x66778899,0x778899aa,0x8899aabb]);
    assert.equal(rd(stack-256),0xdeadbeef);assert.equal(rd(stack+4),0xcafef00d);
    console.log('PASS SendMessage'+suffix+' dialog yield, nested result, BOOL='+handled);
  }
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
