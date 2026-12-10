#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Guest Win98 display compatibility: public x86 CreateBitmap, literal bytes/pixels.
async function main() {
  const moduleBytes = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  console.log('module sha256', crypto.createHash('sha256').update(moduleBytes).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(moduleBytes),
    // In-process system-heap authority, as the sibling shared-input tests use.
    // The default CLI route is one named-event Worker round trip per guest
    // word; read()/put() move a 33 KB HEAP_SHARED buffer several times per
    // query, so that route made this test 150-300 s on CI (timeout at 300).
    beforeInstantiate: ctx => { ctx.sharedHeapOperation = require('../lib/shared-heap').systemOperation; } });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(require('../lib/process-boot').checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_api_log(0);
  const owned = [], sharedOwned = [], bitmaps = new Set(), entries = new Map(), codeCache = new Map();
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); owned.push(p); return p; };
  const r32 = p => e.guest_read32(p) >>> 0;
  function put(p, b) {
    let i = 0;
    for (; i + 4 <= b.length; i += 4) e.guest_write32(p + i, b.readUInt32LE(i));
    for (; i < b.length; i++) e.guest_write8(p + i, b[i]);
  }
  function read(p, n) {
    const b = Buffer.alloc(n); let i = 0;
    for (; i + 4 <= n; i += 4) b.writeUInt32LE(r32(p + i), i);
    for (; i < n; i++) b[i] = e.guest_read8(p + i);
    return b;
  }
  const cstring = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  const stackBase = alloc(256), stack = stackBase + 128;
  const sink = e.guest_to_wasm(0) >>> 0;
  let dll = 0, kernel = 0, heap = 0, queries = 0, calls = 0;
  function invoke(entry, args) {
    const key = entry + ':' + args.map(v => v >>> 0).join(',');
    let code = codeCache.get(key);
    if (!code) {
      const bytes = [], imm = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); bytes.push(...b); };
      for (const arg of args.slice().reverse()) { bytes.push(0x68); imm(arg); }
      bytes.push(0xb8); imm(entry); bytes.push(0xff, 0xd0, 0xc3);
      code = alloc(bytes.length); put(code, Buffer.from(bytes)); codeCache.set(key, code);
    }
    const expected = Buffer.from(Array.from({ length: 256 }, (_, i) => (0x19 + i * 31) & 255));
    expected.writeUInt32LE(0, 128);
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 128 - args.length * 4 + i * 4));
    expected.writeUInt32LE(code + args.length * 5 + 7, 128 - args.length * 4 - 4);
    put(stackBase, expected);
    const saved = { ebx: 0x31245678, esi: 0x42356789, edi: 0x5346789a, ebp: 0x645789ab };
    for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 128 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        assert(!require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer }).terminal);
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'public stdcall cleanup');
    assert.deepEqual(read(stackBase, 256), expected, 'whole stack, arguments and guards');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'all client spans released');
    assert.equal(e.guest_span_overflow_count(), 0);
    calls++; return e.get_eax() >>> 0;
  }
  function api(name, ...args) {
    if (!entries.has(name)) {
      const entry = invoke(r32(iat('GetProcAddress')), [/^(Heap|SetLastError|GetLastError)/.test(name) ? kernel : dll, cstring(name)]);
      assert(entry, name); entries.set(name, entry);
    }
    return invoke(entries.get(name), args);
  }
  function shared(n) {
    const p = api('HeapAlloc', heap, 8, n); assert(p); sharedOwned.push(p);
    assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED authority');
    assert.equal(api('HeapSize', heap, 0, p), n);
    assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
  }
  let dc = 0, selected = 0, old = 0;
  try {
    dll = invoke(r32(iat('LoadLibraryA')), [cstring('gdi32.dll')]); assert(dll);
    kernel = invoke(r32(iat('GetModuleHandleA')), [cstring('kernel32.dll')]); assert(kernel);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    dc = api('CreateCompatibleDC', 0); assert(dc);
    const n = 33040, input = { linear: alloc(n), shared: shared(n) };
    const decoys = [alloc(131), shared(131)], output = alloc(n), object = alloc(88);
    const watched = [...Object.values(input).map(p => ({ p, n })), ...decoys.map(p => ({ p, n: 131 }))];
    const specs = [
      { w: 9, h: 2, planes: 1, depth: 1, stride: 2, hex: 'a5805a00', pixels: [0xffffff,0,0xffffff,0,0,0xffffff,0,0xffffff,0xffffff,0,0xffffff,0,0xffffff,0xffffff,0,0xffffff,0,0] },
      { w: 3, h: 2, planes: 1, depth: 4, stride: 2, hex: '123a456b', pixels: [0x80,0x8000,0x8080,0x800000,0x800080,0x808000] },
      { w: 3, h: 2, planes: 1, depth: 8, stride: 4, hex: '113355a57799bbb6', pixels: [0x111111,0x333333,0x555555,0x777777,0x999999,0xbbbbbb] },
      { w: 3, h: 2, planes: 1, depth: 16, stride: 6, hex: '007ce0031f00ff7f0000007c', pixels: [0xff,0xff00,0xff0000,0xffffff,0,0xff] },
      { w: 3, h: 2, planes: 1, depth: 24, stride: 10, hex: '332211665544998877a5ccbbaa13579b2468acb6', pixels: [0x332211,0x665544,0x998877,0xccbbaa,0x13579b,0x2468ac] },
      { w: 3, h: 2, planes: 1, depth: 32, stride: 12, hex: '332211fa665544fb998877fcccbbaafd13579bfe2468acff', pixels: [0x332211,0x665544,0x998877,0xccbbaa,0x13579b,0x2468ac] },
      { w: 3, h: 2, planes: 2, depth: 8, stride: 6, hex: '007ce0031f00ff7f0000007c', pixels: [0xff,0xff00,0xff0000,0xffffff,0,0xff] },
    ];
    function query(kind, alignment, spec, blank = false, invalid = false) {
      watched.forEach(({p,n},j) => put(p, Buffer.from(Array.from({length:n}, (_,i) => (i*17+j*31+0x43)&255))));
      const p = input[kind] + 32 + alignment;
      const payload = spec.hex ? Buffer.from(spec.hex, 'hex') : Buffer.from(Array.from({length:spec.stride*spec.h}, (_,i) => (i*13+7)&255));
      assert(invalid || payload.length === spec.stride * spec.h);
      if (!invalid) put(p, payload);
      const before = watched.map(({p,n}) => read(p,n));
      const sentinel = Buffer.alloc(16, 0x6a); new Uint8Array(memory.buffer, sink, 16).set(sentinel);
      api('SetLastError', 0x13572468);
      console.log(JSON.stringify({stage:'before', queries, kind, alignment, w:spec.w, h:spec.h, planes:spec.planes, depth:spec.depth, blank, invalid}));
      const bm = api('CreateBitmap', spec.w, spec.h, spec.planes, spec.depth, blank ? 0 : p);
      if (bm) bitmaps.add(bm);
      assert.equal(api('GetLastError'), 0x13572468, 'LastError preserved');
      assert.equal(Boolean(bm), !invalid, 'bitmap return');
      watched.forEach(({p,n},j) => assert.deepEqual(read(p,n), before[j], 'whole caller input/guards/independent allocation '+j));
      assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer, sink, 16)), sentinel, 'no NULL translation/read for absent or invalid pixels');
      if (bm) {
        const expected = blank ? Buffer.alloc(payload.length) : payload;
        const guarded = Buffer.alloc(n, 0xb7); put(output, guarded);
        assert.equal(api('GetBitmapBits', bm, expected.length + 17, output + 32 + alignment), expected.length);
        const expectedOutput = Buffer.from(guarded); expected.copy(expectedOutput, 32+alignment);
        assert.deepEqual(read(output,n), expectedOutput, 'literal WORD-aligned bytes including row padding and full output guards');
        const obj = Buffer.alloc(88, 0xc8), expectedObj = Buffer.from(obj); put(object,obj);
        const metadata = Buffer.alloc(24); metadata.writeInt32LE(spec.w,4); metadata.writeInt32LE(spec.h,8); metadata.writeUInt32LE(spec.stride,12); metadata.writeUInt16LE(1,16); metadata.writeUInt16LE(spec.planes*spec.depth,18); metadata.copy(expectedObj,32+alignment);
        assert.equal(api('GetObjectA', bm, 24, object+32+alignment),24);
        assert.deepEqual(read(object,88),expectedObj,'literal BITMAP and full guards; owned DDB bmBits NULL');
        old = api('SelectObject', dc, bm); assert(old); selected = bm;
        if (spec.pixels) for (let y=0;y<spec.h;y++) for(let x=0;x<spec.w;x++)
          assert.equal(api('GetPixel',dc,x,y), blank ? 0 : spec.pixels[y*spec.w+x], 'literal public pixel/top row first');
        assert.equal(api('SelectObject',dc,old),bm); selected=0;
        // The created DDB owns a copy: mutation of the caller never changes it.
        put(p,Buffer.alloc(payload.length,0xee)); put(output,guarded);
        assert.equal(api('GetBitmapBits',bm,expected.length,output+32+alignment),expected.length);
        assert.deepEqual(read(output,n),expectedOutput,'owned copy survives caller mutation');
        assert.equal(api('DeleteObject',bm),1); bitmaps.delete(bm);
      }
      queries++; console.log(JSON.stringify({passed:true,queries}));
    }
    for (const spec of specs) for(let a=0;a<4;a++) query('linear',a,spec);
    const kinds = process.argv.includes('--linear-only') ? ['linear'] : ['shared'];
    for (const kind of kinds) {
      for(const spec of specs) for(let a=0;a<4;a++) { query(kind,a,spec); query(kind,a,spec,true); }
      // Arena boundary and heap-copy fallback: same layouts for both address classes.
      for(const w of [2048,2049,4097]) for(let a=0;a<4;a++) query(kind,a,{w,h:2,planes:1,depth:32,stride:w*4});
      const invalid = [[0,2,1,32],[-1,2,1,32],[3,0,1,32],[3,-2,1,32],[3,2,0,32],[3,2,1,0],[3,2,2,24],[3,2,-1,1],[3,2,1,-1],[3,2,1,33],[65536,65536,1,32]];
      for(const [w,h,planes,depth] of invalid) for(let a=0;a<4;a++) query(kind,a,{w,h,planes,depth,stride:0,hex:'00'},false,true);
    }
    for(const p of sharedOwned) assert.equal(api('HeapValidate',heap,0,p),1);
    console.log(JSON.stringify({passed:true,queries,calls,allAlignments:true,fullGuards:true,literalBytesAndPixels:true,ownedCopy:true}));
  } finally {
    const failures=[], close=fn=>{try{fn();}catch(error){failures.push(error);}};
    if(selected) close(()=>assert.equal(api('SelectObject',dc,old),selected));
    for(const bm of bitmaps) close(()=>assert.equal(api('DeleteObject',bm),1));
    if(dc) close(()=>assert.equal(api('DeleteDC',dc),1));
    for(const p of sharedOwned.reverse()) close(()=>assert.equal(api('HeapFree',heap,0,p),1));
    if(heap) close(()=>assert.equal(api('HeapDestroy',heap),1));
    if(dll) close(()=>assert.equal(invoke(r32(iat('FreeLibrary')),[dll]),1));
    for(const p of owned.reverse()) close(()=>e.guest_free(p));
    close(()=>assert.equal(e.guest_span_cursor_bytes(),0));
    close(()=>assert.equal(e.guest_span_overflow_count(),0));
    if(failures.length) throw new AggregateError(failures,'resource cleanup');
    console.log(JSON.stringify({resourcesClosed:true,queries,calls}));
  }
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
