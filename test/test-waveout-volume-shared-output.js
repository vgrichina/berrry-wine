#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Public compiled-x86 emulated WinMM output into an actual allocated shared heap.
// Device id 0 is documented for Get/SetVolume; no open device or queued audio.
// https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/nf-mmeapi-waveoutgetvolume
// Literal packed DWORD, never a clamped host gain or a Windows/Wine oracle.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  let forbiddenAudioCalls=0;
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
    beforeInstantiate(ctx, host) {
      for(const name of ['wave_out_open','wave_out_write','wave_out_schedule_done',
        'wave_out_get_pos','wave_out_pause','wave_out_restart','wave_out_reset','wave_out_close']) {
        host[name]=()=>{forbiddenAudioCalls++; throw new Error('unexpected audio route: '+name);};
      }
    },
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
    const code = alloc(128);
    for(let i=0;i<128;i++) e.guest_write8(code+i,(0x57+i*11)&255);
    body.forEach((v, i) => e.guest_write8(code + i, v));
    const codeBefore=Buffer.from(Array.from({length:128},(_,i)=>e.guest_read8(code+i)));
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
    assert.deepEqual(Buffer.from(Array.from({length:128},(_,i)=>e.guest_read8(code+i))),codeBefore,'full code allocation unchanged');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall stack cleanup');
    assert.deepEqual(Buffer.from(Array.from({length:4096},(_,i)=>e.guest_read8(stackBase+i))),
      expectedStack, 'full stack, argument bytes and guards');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    calls++; return e.get_eax() >>> 0;
  }
  let kernel=0, winmm=0, heap=0, shared=0, unrelated=0;
  let getVolume=0, setVolume=0, originalVolume=null, restorePointer=0;
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [kernel, string(name)]);
      assert(entries[name], name + ' public export');
    }
    return call(entries[name], args);
  }
  const bytes = (p,n=64) => Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
  let queries=0;
  try {
    kernel=call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
    winmm=call(r(iat('LoadLibraryA')), [string('winmm.dll')]); assert(winmm);
    getVolume=call(r(iat('GetProcAddress')),[winmm,string('waveOutGetVolume')]); assert(getVolume);
    setVolume=call(r(iat('GetProcAddress')),[winmm,string('waveOutSetVolume')]); assert(setVolume);
    const count=call(r(iat('GetProcAddress')),[winmm,string('waveOutGetNumDevs')]); assert(count);
    assert.equal(call(count,[]),1,'one emulated output device, documented device id 0');
    heap=api('HeapCreate',0x04000000,4096,0); assert(heap);
    shared=api('HeapAlloc',heap,8,64); assert(shared);
    unrelated=api('HeapAlloc',heap,8,73); assert(unrelated);
    assert(shared>=0x80000000 && shared<0x81000000,'actual allocated HEAP_SHARED authority');
    assert.notEqual(shared,unrelated);
    for(const [p,n] of [[shared,64],[unrelated,73]]) {
      assert.equal(api('HeapSize',heap,0,p),n);
      assert.equal(api('HeapValidate',heap,0,p),1);
    }
    const linear=alloc(64); restorePointer=linear+32;
    assert(linear<0x80000000);
    for(let i=0;i<73;i++) e.guest_write8(unrelated+i,(0x39+i*19)&255);
    const unrelatedBefore=bytes(unrelated,73);
    const poison=(p,seed)=>{for(let i=0;i<64;i++) e.guest_write8(p+i,(seed+i*17)&255);};
    poison(linear,0xa7); poison(shared,0x5c);
    const initial=bytes(linear), initialShared=bytes(shared);
    assert.equal(call(getVolume,[0,restorePointer]),0,'read original volume');
    originalVolume=r(restorePointer);
    initial.writeUInt32LE(originalVolume,32);
    assert.deepEqual(bytes(linear),initial,'initial read full allocation guards');
    assert.deepEqual(bytes(shared),initialShared,'initial read inactive allocation');
    assert.deepEqual(bytes(unrelated,73),unrelatedBefore,'initial read shared decoy');
    const unchanged=[bytes(linear),bytes(shared),bytes(unrelated,73)];
    assert.equal(call(setVolume,[0,0x24681357]),0,'set authored asymmetric packed value');
    assert.deepEqual([bytes(linear),bytes(shared),bytes(unrelated,73)],unchanged,'setter leaves allocations unchanged');
    const results=[];
    for(const [label,p,other] of [['linear',linear,shared],['allocated HEAP_SHARED',shared,linear]]) {
      poison(p,0xb3);
      const expected=bytes(p), otherBefore=bytes(other);
      // Independent literal little-endian bytes: left=0x1357 right=0x2468.
      Buffer.from([0x57,0x13,0x68,0x24]).copy(expected,32);
      assert.equal(call(getVolume,[0,p+32]),0,label+' MMRESULT');
      assert.deepEqual(bytes(p),expected,label+' full allocation and DWORD guards');
      assert.equal(r(p+32),0x24681357,label+' literal packed DWORD');
      assert.deepEqual(bytes(other),otherBefore,label+' inactive allocation unchanged');
      assert.deepEqual(bytes(unrelated,73),unrelatedBefore,'unrelated shared allocation unchanged');
      results.push(r(p+32)); queries++;
      console.log(label,'PASS literal 0x24681357');
    }
    assert.equal(results[0],results[1],'linear/shared agreement');
    assert.equal(call(setVolume,[0,originalVolume]),0,'restore original volume');
    for(const p of [linear,shared]) {
      const other=p===linear?shared:linear;
      poison(p,0x6d); const expected=bytes(p), inactive=bytes(other);
      expected.writeUInt32LE(originalVolume,32);
      assert.equal(call(getVolume,[0,p+32]),0,'roundtrip read restored value');
      assert.deepEqual(bytes(p),expected,'restored value full allocation guards');
      assert.deepEqual(bytes(other),inactive,'restore inactive allocation');
      assert.deepEqual(bytes(unrelated,73),unrelatedBefore,'restore shared decoy'); queries++;
    }
    assert.equal(api('HeapValidate',heap,0,shared),1);
    assert.equal(api('HeapValidate',heap,0,unrelated),1);
    assert.equal(forbiddenAudioCalls,0,'no opened device, queued playback or host audio position clock');
    console.log(JSON.stringify({allocatedMappingPassed:true,calls,queries,originalVolume,
      authoredVolume:'0x24681357',restored:true,guards:true,stdcall:true,
      nonvolatileRegisters:true,deviceId:0,openedDevices:0,queuedBuffers:0}));
  } finally {
    const failures=[];
    const close=fn=>{try {fn();} catch(error) {failures.push(error);}};
    if(originalVolume!==null) close(()=>{
      assert.equal(call(setVolume,[0,originalVolume]),0,'finally restore volume');
      assert.equal(call(getVolume,[0,restorePointer]),0,'finally verify restore');
      assert.equal(r(restorePointer),originalVolume,'finally original value retained');
    });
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
