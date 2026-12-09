#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Public compiled-x86 emulated WinMM output into an actual allocated shared heap.
// Literal emulator contract only; no native Windows or Wine oracle.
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
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length);
    body.forEach((v, i) => e.guest_write8(code + i, v));
    const argBase = stack - args.length * 4;
    for (let i=0;i<4096;i++) e.guest_write8(stackBase+i, (i*13+0x6d)&255);
    const expectedStack = Buffer.from(Array.from({length:4096},(_,i)=>e.guest_read8(stackBase+i)));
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
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall stack cleanup');
    assert.deepEqual(Buffer.from(Array.from({length:4096},(_,i)=>e.guest_read8(stackBase+i))),
      expectedStack, 'full stack, argument bytes and guards');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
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
  const bytes = (p,n=160) => Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
  let queries=0;
  try {
    kernel=call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
    winmm=call(r(iat('LoadLibraryA')), [string('winmm.dll')]); assert(winmm);
    const capsA=call(r(iat('GetProcAddress')),[winmm,string('midiOutGetDevCapsA')]); assert(capsA);
    const capsW=call(r(iat('GetProcAddress')),[winmm,string('midiOutGetDevCapsW')]);
    console.log(JSON.stringify({publicExports:{A:!!capsA,W:!!capsW},
      deviceNameConfiguration:'current emulator empty name; no configurable name import'}));
    const count=call(r(iat('GetProcAddress')),[winmm,string('midiOutGetNumDevs')]); assert(count);
    assert.equal(call(count,[]),1,'real host exposes one emulated MIDI synthesizer');
    heap=api('HeapCreate',0x04000000,4096,0); assert(heap);
    shared=api('HeapAlloc',heap,8,160); assert(shared);
    unrelated=api('HeapAlloc',heap,8,73); assert(unrelated);
    assert(shared>=0x80000000 && shared<0x81000000,'allocated shared authority');
    assert.notEqual(shared,unrelated);
    for(const [p,n] of [[shared,160],[unrelated,73]]) {
      assert.equal(api('HeapSize',heap,0,p),n);
      assert.equal(api('HeapValidate',heap,0,p),1);
    }
    const linear=alloc(160); assert(linear<0x80000000);
    for(let i=0;i<73;i++) e.guest_write8(unrelated+i,(0x39+i*19)&255);
    const unrelatedBefore=bytes(unrelated,73);
    // Existing emulator values: wMid=1,wPid=1,vDriverVersion=0,
    // szPname[32] empty, technology=1 (MOD_MIDIPORT), voices/notes/channel
    // mask/support=0. This intentionally does not invent a synth name or claim
    // a real Windows driver has these capabilities. W is probed, never aliased A;
    // there is no implemented W contract from which to author a byte oracle.
    // Short output ends exactly after the technology WORD (+40..+41).
    // Independent emulator contract: clear all 42 caller bytes, populate
    // manufacturer/product/technology, and preserve the following fields and
    // guards. This is coverage of existing behavior, not a Windows size oracle.
    const variants=[['A/short-through-technology',capsA,42,40],
      ['A/exact',capsA,52,40],['A/larger',capsA,64,40]];
    for(const [variant,entry,size,technologyOffset] of variants) {
      const literal=Buffer.alloc(size); literal[0]=1; literal[2]=1; literal[technologyOffset]=1;
      for(const id of [0,0xffffffff,1]) for(const poison of [0xa7,0x5c]) {
        const results=[];
        for(const [label,p,other] of [['linear',linear,shared],['allocated HEAP_SHARED',shared,linear]]) {
          for(let i=0;i<160;i++) e.guest_write8(p+i,(poison+i*17)&255);
          const expected=bytes(p), otherBefore=bytes(other);
          if(id!==1) literal.copy(expected,32);
          assert.equal(call(entry,[id,p+32,size]),id===1?2:0,variant+'/'+label+' MMRESULT');
          assert.deepEqual(bytes(p),expected,variant+'/'+label+' all output bytes and guards');
          assert.deepEqual(bytes(other),otherBefore,'inactive output allocation unchanged');
          assert.deepEqual(bytes(unrelated,73),unrelatedBefore,'unrelated shared allocation unchanged');
          results.push(bytes(p).subarray(32,32+size)); queries++;
          console.log(variant,label,'PASS', 'device',id,'poison',poison,'literal',literal.toString('hex'));
        }
        assert.deepEqual(results[0],results[1],'linear/shared agreement');
      }
    }
    for(const id of [0,1,0xffffffff]) {
      const before=[bytes(linear),bytes(shared),bytes(unrelated,73)];
      assert.equal(call(capsA,[id,0,52]),2,'existing null-output MMRESULT');
      assert.deepEqual([bytes(linear),bytes(shared),bytes(unrelated,73)],before,
        'null output preserves every allocation'); queries++;
    }
    assert.equal(api('HeapValidate',heap,0,shared),1);
    assert.equal(api('HeapValidate',heap,0,unrelated),1);
    console.log(JSON.stringify({allocatedMappingPassed:true,calls,queries,
      aHeaderBytes:52,wHeaderBytes:84,wExportPresent:!!capsW,wOutputTested:false,
      configuredDeviceName:'',guards:true,stdcall:true,nonvolatileRegisters:true}));
  } finally {
    const failures=[];
    const close=fn=>{try {fn();} catch(error) {failures.push(error);}};
    if(unrelated) close(()=>assert.equal(api('HeapFree',heap,0,unrelated),1));
    if(shared) close(()=>assert.equal(api('HeapFree',heap,0,shared),1));
    if(heap) close(()=>assert.equal(api('HeapDestroy',heap),1));
    if(winmm) close(()=>assert.equal(call(r(iat('FreeLibrary')),[winmm]),1));
    for(const p of allocations.reverse()) close(()=>e.guest_free(p));
    assert.equal(e.guest_span_cursor_bytes(),0,'final guest span closure');
    assert.equal(e.guest_span_overflow_count(),0,'no span overflow');
    if(failures.length) throw new AggregateError(failures,'resource cleanup failed');
    console.log(JSON.stringify({cleanupPassed:true,calls,sharedHeapClosed:true,dllReleased:true,
      guestAllocationsFreed:allocations.length,guestSpans:e.guest_span_cursor_bytes()}));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
