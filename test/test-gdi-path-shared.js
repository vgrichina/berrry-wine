#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Windows 98 emulator rendering compatibility: public compiled-x86 GetPath.
// Independent allocated HEAP_SHARED POINT/type buffers and linear controls.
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
  const stack = alloc(4096) + 2048, entries = {};
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length);
    body.forEach((v, i) => e.guest_write8(code + i, v));
    const argBase = stack - args.length * 4, lowGuard = argBase - 8;
    const stackBase=stack-2048;
    for(let i=0;i<4096;i++) e.guest_write8(stackBase+i,(i*29+0x71)&255);
    w(lowGuard, 0x1234abcd); w(stack, 0); w(stack + 4, 0xabcd1234);
    const stackBefore=Buffer.from(Array.from({length:4096},(_,i)=>e.guest_read8(stackBase+i)));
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
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    const stackAfter=Buffer.from(Array.from({length:4096},(_,i)=>e.guest_read8(stackBase+i)));
    for(let i=0;i<4096;i++) {
      const address=stackBase+i;
      if(address<argBase-4 || address>=stack+4) assert.equal(stackAfter[i],stackBefore[i],'full stack guard');
    }
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  const kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
  function api(name, ...args) {
    if (!entries[name]) {
      const module = /^Heap/.test(name) ? kernel : dll;
      entries[name] = call(r(iat('GetProcAddress')), [module, string(name)]); assert(entries[name], name);
    }
    return call(entries[name], args);
  }

  const sharedAllocations = [];
  let heap = 0, dc = 0;
  const observations = [], failures = [];
  const bytes = (p, n) => Buffer.from(Array.from({length:n}, (_,i) => e.guest_read8(p+i)));
  const makeBuffer = (shared, n) => {
    const p = shared ? api('HeapAlloc', heap, 8, n) : alloc(n);
    assert(p);
    if(shared) {
      sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual shared authority allocation');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1);
    } else assert(p < 0x80000000, 'linear control');
    return {p,n};
  };
  try {
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const point = [makeBuffer(false,96), makeBuffer(true,96)];
    const type = [makeBuffer(false,68), makeBuffer(true,68)];
    const decoy = makeBuffer(true,73);
    const buffers = [...point,...type,decoy];
    assert.equal(new Set(buffers.map(b=>b.p)).size,5,'five independent allocations');
    dc = api('CreateCompatibleDC', 0); assert(dc);
    assert.equal(api('BeginPath', dc), 1);
    assert.equal(api('MoveToEx', dc, -17, 23, 0), 1);
    assert.equal(api('LineTo', dc, 41, 23), 1);
    assert.equal(api('LineTo', dc, 41, -9), 1);
    assert.equal(api('LineTo', dc, -17, -9), 1);
    assert.equal(api('CloseFigure', dc), 1);
    assert.equal(api('EndPath', dc), 1);
    const literalPoints = Buffer.from('efffffff17000000290000001700000029000000f7ffffffeffffffff7ffffff','hex');
    const literalTypes = Buffer.from('06020203','hex');
    // Keep the existing capacity-3 unchanged-output regression as emulator
    // coverage. Microsoft GetPath documents count-only queries but does not
    // promise atomic output on insufficient capacity; this is not a Windows
    // reference oracle. Both mixed cases isolate each output's authority.
    for (const capacity of [0,3,4,7]) for(const [pi,ti] of [[0,0],[1,0],[0,1],[1,1]]) {
      buffers.forEach(({p,n},b)=>{for(let i=0;i<n;i++) e.guest_write8(p+i,(i*17+b*43+0x53)&255);});
      const expected = buffers.map(({p,n})=>bytes(p,n));
      if(capacity>=4) {
        literalPoints.copy(expected[buffers.indexOf(point[pi])],32);
        literalTypes.copy(expected[buffers.indexOf(type[ti])],32);
      }
      assert.equal(api('GetPath',dc,0,0,0),4,'query preserves retained path');
      const outstanding=e.heap_stat(0)-e.heap_stat(1);
      const returned=api('GetPath',dc,point[pi].p+32,type[ti].p+32,capacity);
      assert.equal(e.heap_stat(0)-e.heap_stat(1)-outstanding,1n,
        'GetPath frees temporary allocation; only this call instruction buffer remains');
      const actual=buffers.map(({p,n})=>bytes(p,n));
      const exact=actual.every((v,i)=>v.equals(expected[i]));
      const record={capacity,pointShared:!!pi,typeShared:!!ti,returned,exact,
        points:actual[buffers.indexOf(point[pi])].subarray(32,64).toString('hex'),
        types:actual[buffers.indexOf(type[ti])].subarray(32,36).toString('hex')};
      observations.push(record); console.log(JSON.stringify(record));
      if(returned!==(capacity===3?0xffffffff:4)||!exact) failures.push(record);
      assert.equal(api('GetPath',dc,0,0,0),4,'output does not consume path');
    }
    for(const [hdc,p,t] of [[dc,0,type[1].p+32],[dc,point[1].p+32,0],[0xdeadbeef,point[1].p+32,type[1].p+32]]) {
      const before=buffers.map(({p,n})=>bytes(p,n));
      assert.equal(api('GetPath',hdc,p,t,4)|0,-1,'null output/invalid DC rejected');
      assert.deepEqual(buffers.map(({p,n})=>bytes(p,n)),before,'failure writes no allocation');
    }
    assert.equal(api('AbortPath',dc),1);
    assert.equal(api('GetPath',dc,0,0,0)|0,-1,'path resource released');
    assert.equal(api('BeginPath',dc),1);
    assert.equal(api('EndPath',dc),1);
    const emptyBefore=buffers.map(({p,n})=>bytes(p,n));
    assert.equal(api('GetPath',dc,point[1].p+32,type[1].p+32,7),0,'empty retained path');
    assert.deepEqual(buffers.map(({p,n})=>bytes(p,n)),emptyBefore,'empty path writes nothing');
    assert.equal(api('AbortPath',dc),1);
  } finally {
    if(dc) assert.equal(api('DeleteDC', dc), 1);
    for(const p of sharedAllocations.reverse()) {
      assert.equal(api('HeapValidate', heap, 0, p),1);
      assert.equal(api('HeapFree',heap,0,p),1);
    }
    if(heap) assert.equal(api('HeapDestroy',heap),1);
    assert.equal(call(r(iat('FreeLibrary')), [dll]),1);
    assert.equal(e.guest_span_cursor_bytes(),0);
    assert.equal(e.guest_span_overflow_count(),0);
    for(const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({resourcesClosed:true,calls,spans:0,guestAllocationsFreed:allocations.length}));
  }
  assert.deepEqual(failures,[]);
  console.log(JSON.stringify({passed:true,readbacks:observations.length,calls,
    literalPoints:'efffffff17000000290000001700000029000000f7ffffffeffffffff7ffffff',
    literalTypes:'06020203',fullAllocationGuards:true,unrelatedAllocation:true,
    stdcall:true,nonvolatileRegisters:true,resourcesClosed:true}));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
