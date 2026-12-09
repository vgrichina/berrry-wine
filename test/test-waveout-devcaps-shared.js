#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Authored emulator audio configuration, not a native Windows oracle.
// docs/review-wave-caps-bounds.md specifies bounded byte prefixes, including
// partial WCHARs. The fixed emulated output device is named Audio.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = s => {
    const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length);
    b.forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stackBase = alloc(4096), stack = stackBase + 2048, entries = {};
  const bytes = (p,n) => Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
  let calls = 0, queries = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length);
    body.forEach((v, i) => e.guest_write8(code + i, v));
    for (let i=0;i<4096;i++) e.guest_write8(stackBase+i, (i*13+0x6d)&255);
    const expectedStack = bytes(stackBase,4096), argBase = stack - args.length*4;
    args.forEach((v,i)=>expectedStack.writeUInt32LE(v>>>0,argBase-stackBase+i*4));
    expectedStack.writeUInt32LE(code+body.length-1,argBase-stackBase-4);
    expectedStack.writeUInt32LE(0,stack-stackBase); w(stack,0);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal, 'public DLL unload completed');
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall cleanup');
    assert.deepEqual(bytes(stackBase,4096),expectedStack,'full stack and guards');
    for (const [reg,value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0,value,reg);
    assert.equal(e.guest_span_cursor_bytes(),0,'public return closes guest spans');
    calls++; return e.get_eax() >>> 0;
  }
  let kernel=0, winmm=0, heap=0, shared=0, unrelated=0;
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [kernel, string(name)]);
      assert(entries[name], name + ' public export');
    }
    return call(entries[name], args);
  }
  try {
    kernel=call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
    winmm=call(r(iat('LoadLibraryA')), [string('winmm.dll')]); assert(winmm);
    heap=api('HeapCreate',0x04000000,4096,0); assert(heap);
    shared=api('HeapAlloc',heap,8,160); assert(shared);
    unrelated=api('HeapAlloc',heap,8,73); assert(unrelated);
    assert(shared>=0x80000000 && shared<0x81000000,'actual shared allocation authority');
    assert.notEqual(shared,unrelated);
    for(const [p,n] of [[shared,160],[unrelated,73]]) {
      assert.equal(api('HeapSize',heap,0,p),n);
      assert.equal(api('HeapValidate',heap,0,p),1);
    }
    const linear=alloc(160); assert(linear<0x80000000);
    for(let i=0;i<73;i++) e.guest_write8(unrelated+i,(0x39+i*19)&255);
    const unrelatedBefore=bytes(unrelated,73);
    for(const wide of [false,true]) {
      const name='waveOutGetDevCaps'+(wide?'W':'A');
      const entry=call(r(iat('GetProcAddress')),[winmm,string(name)]); assert(entry,name);
      const size=wide?84:52, tail=wide?72:40;
      // Independent literals: mid=1, pid=1, version=0x400, padded Audio,
      // formats=0xfff, channels=2, reserved=0, support=12.
      const expected=Buffer.alloc(size);
      Buffer.from('0100010000040000','hex').copy(expected);
      Buffer.from(wide?'41007500640069006f000000':'417564696f00','hex').copy(expected,8);
      Buffer.from('ff0f0000020000000c000000','hex').copy(expected,tail);
      const capacities=[...Array(size+2).keys(),128,0xffffffff];
      for(const cb of capacities) {
        const results=[];
        for(const [label,p,other] of [['linear',linear,shared],['allocated HEAP_SHARED',shared,linear]]) {
          for(let i=0;i<160;i++) e.guest_write8(p+i,(0xa7+i*17+cb)&255);
          const before=bytes(p,160), otherBefore=bytes(other,160);
          const n=Math.min(cb,size); expected.copy(before,32,0,n);
          assert.equal(call(entry,[0,p+32,cb]),0,name+' '+label+' cb='+cb); queries++;
          assert.deepEqual(bytes(p,160),before,name+' literal prefix and full allocation guards cb='+cb);
          assert.deepEqual(bytes(other,160),otherBefore,'inactive output unchanged');
          assert.deepEqual(bytes(unrelated,73),unrelatedBefore,'unrelated allocation unchanged');
          results.push(bytes(p+32,n));
        }
        assert.deepEqual(results[0],results[1],'linear/shared agreement');
      }
      for(const [cb,result] of [[0,0],[size,11]]) {
        const before=[bytes(linear,160),bytes(shared,160),bytes(unrelated,73)];
        assert.equal(call(entry,[0,0,cb]),result,'null output control'); queries++;
        assert.deepEqual([bytes(linear,160),bytes(shared,160),bytes(unrelated,73)],before);
      }
      console.log(name,'PASS',capacities.length*2+2,'queries',expected.toString('hex'));
    }
    assert.equal(api('HeapValidate',heap,0,shared),1);
    assert.equal(api('HeapValidate',heap,0,unrelated),1);
    console.log(JSON.stringify({passed:true,calls,queries,deviceId:0,deviceName:'Audio',guards:true,stdcall:true,nonvolatileRegisters:true}));
  } finally {
    const failures=[];
    const close=fn=>{try {fn();} catch(error) {failures.push(error);}};
    if(unrelated) close(()=>assert.equal(api('HeapFree',heap,0,unrelated),1));
    if(shared) close(()=>assert.equal(api('HeapFree',heap,0,shared),1));
    if(heap) close(()=>assert.equal(api('HeapDestroy',heap),1));
    if(winmm) close(()=>assert.equal(call(r(iat('FreeLibrary')),[winmm]),1));
    for(const p of allocations.reverse()) close(()=>e.guest_free(p));
    assert.equal(e.guest_span_cursor_bytes(),0,'final span closure');
    if(failures.length) throw new AggregateError(failures,'resource cleanup failed');
    console.log(JSON.stringify({cleanupPassed:true,calls,sharedHeapClosed:true,dllClosed:true,guestAllocationsFreed:allocations.length}));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
