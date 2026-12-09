#!/usr/bin/env node
'use strict';
// Emulated Windows icon metadata for Win98 game rendering compatibility.
// Authored compiled x86 calls public exports; no test-only handler wrappers.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  console.log('moduleSHA256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory, renderer, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], sharedAllocations = [], entries = {};
  let dll = 0, gdi = 0, heap = 0, icon = 0, dc = 0, selected = 0, calls = 0, queries = 0;
  const bitmaps = new Set();
  let api, call;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'authored PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    call = (entry, args, callback = false) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
      assert(body.length <= 128); put(pc, body);
      const expected = Buffer.alloc(4096, 0x6d);
      put(stackBase, expected); expected.writeUInt32LE(0, 2048);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      e.guest_write32(stack, 0);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 64 && e.get_eip(); n++) {
        e.run(64);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
          const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(outcome && !outcome.terminal, 'DLL unload serviced');
        }
      }
      assert.equal(e.get_eip(), 0, 'finite x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      // Window callbacks legitimately use the stack below the original frame.
      if (callback) assert.deepEqual(bytes(stack, 2048), expected.subarray(2048), 'upper stack guards');
      else assert.deepEqual(bytes(stackBase, 4096), expected, 'complete call stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0, 'no retained spans');
      assert.equal(e.guest_span_overflow_count(), 0, 'no span overflow');
      calls++; return e.get_eax() >>> 0;
    };
    const kernel = call(e.guest_read32(iat('GetModuleHandleA')), [str('kernel32.dll')]); assert(kernel);
    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('user32.dll')]); assert(dll);
    gdi = call(e.guest_read32(iat('LoadLibraryA')), [str('gdi32.dll')]); assert(gdi);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')),
          [/^Heap/.test(name) ? kernel : /^(CreateIconIndirect|GetIconInfo|DestroyIcon)$/.test(name) ? dll : gdi, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    };
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const shared = api('HeapAlloc', heap, 8, 52); assert(shared); sharedAllocations.push(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'actual allocated HEAP_SHARED');
    assert.equal(api('HeapSize', heap, 0, shared), 52);
    assert.equal(api('HeapValidate', heap, 0, shared), 1);
    const linear = alloc(52), decoy = api('HeapAlloc', heap, 8, 73); assert(decoy); sharedAllocations.push(decoy);
    const decoyBytes = Buffer.from(Array.from({length:73}, (_,i)=>(i*7+0xe3)&255)); put(decoy,decoyBytes);
    const maskBits = alloc(4); put(maskBits, Buffer.from([0x20,0,0x90,0]));
    const colorBits = alloc(32); put(colorBits, Buffer.alloc(32));
    const mask = api('CreateBitmap',4,2,1,1,maskBits); assert(mask); bitmaps.add(mask);
    const color = api('CreateBitmap',4,2,1,32,colorBits); assert(color); bitmaps.add(color);
    dc = api('CreateCompatibleDC',0); assert(dc);
    const art = [0x0000ff,0x00ff00,0xff0000,0x123456,0x654321,0xabcdef,0x13579b,0x2468ac];
    selected = api('SelectObject',dc,color); assert(selected);
    for(let y=0;y<2;y++) for(let x=0;x<4;x++) assert.equal(api('SetPixel',dc,x,y,art[y*4+x]),art[y*4+x]);
    assert.equal(api('SelectObject',dc,selected),color); selected=0;
    const maskPixels=[0xffffff,0,0,0xffffff,0,0,0xffffff,0];
    selected=api('SelectObject',dc,mask); assert(selected);
    for(let y=0;y<2;y++) for(let x=0;x<4;x++) assert.equal(api('SetPixel',dc,x,y,maskPixels[y*4+x]),maskPixels[y*4+x]);
    assert.equal(api('SelectObject',dc,selected),mask); selected=0;
    for (const [kind, metadata] of [
      ['icon', '010000000200000001000000'],
      ['cursor', '000000000300000000000000'],
    ]) {
      // Icons use the documented center (2,1); cursors retain their chosen (3,0).
      const literalMetadata = Buffer.from(metadata, 'hex');
      const input=alloc(20); put(input,Buffer.concat([literalMetadata, Buffer.alloc(8)]));
      e.guest_write32(input+12,mask); e.guest_write32(input+16,color); const inputBefore=bytes(input,20);
      icon = api('CreateIconIndirect',input); assert(icon);
      assert.deepEqual(bytes(input,20),inputBefore,'creation input unchanged');
      function inspect(bitmap, pixels, label) {
        const object=alloc(56); const expected=Buffer.alloc(56,0x69); put(object,expected);
        assert.equal(api('GetObjectA',bitmap,24,object+16),24,label+' BITMAP');
        const out=bytes(object+16,24); assert.equal(out.readInt32LE(0),0); assert.equal(out.readInt32LE(4),4);
        assert.equal(out.readInt32LE(8),2); assert.equal(out.readUInt16LE(16),1);
        assert(out.readInt32LE(12)>=2,'row stride'); assert(out.readUInt16LE(18)>0,'pixel depth');
        out.copy(expected,16); assert.deepEqual(bytes(object,56),expected,'GetObject full guards');
        const old=api('SelectObject',dc,bitmap); assert(old); selected=old;
        try { for(let y=0;y<2;y++) for(let x=0;x<4;x++) assert.equal(api('GetPixel',dc,x,y),pixels[y*4+x],label+' pixel '+x+','+y); }
        finally { assert.equal(api('SelectObject',dc,old),bitmap); selected=0; }
      }
      inspect(mask,maskPixels,'authored mask'); inspect(color,art,'authored color');
      for(const [label,p,other] of [['linear',linear,shared],['shared',shared,linear]]) {
        const expected=Buffer.from(Array.from({length:52},(_,i)=>(0x53+i*17)&255)); put(p,expected);
        const otherBefore=bytes(other,52);
        assert.equal(api('GetIconInfo',icon,p+16),1,label+' BOOL');
        const out=bytes(p+16,20), m=out.readUInt32LE(12), c=out.readUInt32LE(16);
        if(m) bitmaps.add(m); if(c) bitmaps.add(c);
        assert.deepEqual(out.subarray(0,12),literalMetadata,kind+' '+label+' identity/hotspot');
        assert(m && c); assert.notEqual(m,c); for(const h of [m,c]) {assert.notEqual(h,mask); assert.notEqual(h,color);}
        out.copy(expected,16); assert.deepEqual(bytes(p,52),expected,'entire ICONINFO and guards');
        assert.deepEqual(bytes(other,52),otherBefore,'inactive output unchanged'); assert.deepEqual(bytes(decoy,73),decoyBytes);
        inspect(m,maskPixels,label+' owned mask'); inspect(c,art,label+' owned color');
        for(const h of [m,c]) { assert.equal(api('DeleteObject',h),1); bitmaps.delete(h); assert.equal(api('GetObjectA',h,24,input),0,'deleted copy invalid'); }
        inspect(mask,maskPixels,'original mask survives'); inspect(color,art,'original color survives');
        queries++; console.log(kind+' '+label+' PASS literal metadata and independent bitmap copies');
      }
      assert.equal(api('DestroyIcon',icon),1); icon=0;
      inspect(mask,maskPixels,'original mask survives handle destruction');
      inspect(color,art,'original color survives handle destruction');
    }
  } finally {
    try {
      const errors=[], clean=f=>{try{f();}catch(error){errors.push(error);}};
      if(selected) clean(()=>assert(api('SelectObject',dc,selected)));
      if(icon) clean(()=>assert.equal(api('DestroyIcon',icon),1));
      for(const h of bitmaps) clean(()=>assert.equal(api('DeleteObject',h),1));
      if(dc) clean(()=>assert.equal(api('DeleteDC',dc),1));
      for(const p of sharedAllocations.reverse()) clean(()=>assert.equal(api('HeapFree',heap,0,p),1));
      if(heap) clean(()=>assert.equal(api('HeapDestroy',heap),1));
      for(const h of [gdi,dll]) if(h) clean(()=>assert.equal(call(e.guest_read32(iat('FreeLibrary')),[h]),1));
      for(const p of allocations.reverse()) clean(()=>e.guest_free(p));
      assert.deepEqual(errors,[],'all resource cleanup'); assert.equal(e.guest_span_cursor_bytes(),0);
      console.log('cleanup PASS icon/bitmaps/DC/shared heap/DLLs/guest allocations');
    } finally { if(hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({passed:true,calls,queries,fullGuards:true,stdcall:true,nonvolatiles:true,resourcesClosed:true,moduleSHA256:crypto.createHash('sha256').update(wasm).digest('hex')}));
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
