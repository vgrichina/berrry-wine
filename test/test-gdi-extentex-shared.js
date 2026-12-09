#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Original-game rendering compatibility through public, compiled x86 APIs.
// Bundled OEM_FIXED_FONT is Terminal 8x12: this is an emulator asset contract,
// not a claim that every Windows device has these fixed-font dimensions.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'bitmap', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [], sharedAllocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const write = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length:n }, (_, i) => e.guest_read8(p + i)));
  const r = p => e.guest_read32(p) >>> 0;
  const string = (s, wide = false) => {
    const b = Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1'), p = alloc(b.length);
    write(p, b); return p;
  };
  const stackBase = alloc(4096), stack = stackBase + 2048, entries = {};
  let calls = 0, queries = 0, dll = 0, kernel = 0, heap = 0, dc = 0, oldFont = 0, font = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); write(code, Buffer.from(body));
    // Verify every byte of the stack allocation, including arguments and the
    // call's return address. Only the documented call footprint may change.
    const expected = Buffer.from(Array.from({length:4096}, (_, i) => (0x37 + i * 19) & 255));
    expected.writeUInt32LE(0, 2048);
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
    const callReturn = code + args.length * 5 + 7;
    expected.writeUInt32LE(callReturn >>> 0, 2048 - args.length * 4 - 4);
    write(stackBase, expected);
    const saved = { ebx:0x12345678, esi:0x23456789, edi:0x3456789a, ebp:0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only DLL unload may yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports:e, memoryBuffer:memory.buffer });
        assert(outcome && !outcome.terminal, 'DLL unload serviced');
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes all seven extent arguments');
    assert.deepEqual(read(stackBase,4096), expected, 'full stack allocation and argument guards');
    for (const [reg,value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0,value,reg);
    assert.equal(e.guest_span_cursor_bytes(),0,'every public call releases guest spans');
    calls++; return e.get_eax() >>> 0;
  }
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^Heap/.test(name) ? kernel : dll, string(name)]);
      assert(entries[name], name + ' public export');
    }
    return call(entries[name],args);
  }
  try {
    dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
    kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
    heap = api('HeapCreate',0x04000000,4096,0); assert(heap);
    const shared = n => {
      const p = api('HeapAlloc',heap,8,n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000,'real allocated HEAP_SHARED address');
      assert.equal(api('HeapSize',heap,0,p),n);
      assert.equal(api('HeapValidate',heap,0,p),1); return p;
    };
    const specs = [ ['size',8,'180000000c000000'], ['dx',12,'080000001000000018000000'], ['fit',4,'02000000'] ];
    const outputs = specs.map(([name,n,hex]) => ({ name,n,literal:Buffer.from(hex,'hex'),linear:alloc(n+32),shared:shared(n+32) }));
    const decoy = shared(73), linearDecoy = alloc(73);
    const all = outputs.flatMap(o => [{p:o.linear,n:o.n+32},{p:o.shared,n:o.n+32}]).concat([{p:decoy,n:73},{p:linearDecoy,n:73}]);
    assert.equal(new Set(all.map(o=>o.p)).size,all.length,'independently allocated outputs and decoys');
    dc = api('CreateCompatibleDC',0); assert(dc);
    font = api('GetStockObject',10); assert(font); // OEM_FIXED_FONT
    oldFont = api('SelectObject',dc,font); assert(oldFont);
    const ansi = string('Hi!'), wide = string('Hi!',true);
    const inputA = read(ansi,4), inputW = read(wide,8);
    const variants = process.argv.includes('--wide-first') ? [['W',wide],['A',ansi]] : [['A',ansi],['W',wide]];
    const onlyMaskArg = process.argv.find(a=>a.startsWith('--mask='));
    const masks = onlyMaskArg ? [Number(onlyMaskArg.slice(7))] : [0,1,2,4,3,5,6,7];
    assert(masks.every(m=>Number.isInteger(m)&&m>=0&&m<=7));
    for (const [suffix,text] of variants) for (const mask of masks) {
      const label = suffix + ' shared(size,dx,fit)=' + mask;
      const expected = new Map();
      all.forEach(({p,n},j) => {
        const bytes = Buffer.from(Array.from({length:n},(_,i)=>(0x53 + i*17 + j*23)&255));
        write(p,bytes); expected.set(p,Buffer.from(bytes));
      });
      const destinations = outputs.map((o,i) => (mask & (1<<i)) ? o.shared : o.linear);
      outputs.forEach((o,i)=>o.literal.copy(expected.get(destinations[i]),16));
      console.log(JSON.stringify({query:label,stage:'before',width:17,count:3}));
      assert.equal(api('GetTextExtentExPoint'+suffix,dc,text,3,17,destinations[2]+16,destinations[1]+16,destinations[0]+16),1,label+' BOOL');
      for (const {p,n} of all) assert.deepEqual(read(p,n),expected.get(p),label+' all output/allocation guards '+p.toString(16));
      assert.deepEqual(read(ansi,4),inputA,'ANSI input unchanged');
      assert.deepEqual(read(wide,8),inputW,'UTF-16 input unchanged');
      queries++;
      console.log(JSON.stringify({query:label,passed:true,size:[24,12],dx:[8,16,24],fit:2,allGuards:true}));
    }
    // Exercise both optional-output combinations and rejection after all three
    // shared spans were gathered (invalid DC), as well as pre-gather validation.
    for (const [suffix,text] of variants) {
      const [size,dx,fit] = outputs.map(o=>o.shared+16);
      for (const [label,hdc,count,textArg,sizeArg,dxArg,fitArg,ok] of [
        ['no optional outputs',dc,3,text,size,0,0,1],
        ['fit only',dc,3,text,size,0,fit,1],
        ['dx only',dc,3,text,size,dx,0,1],
        ['zero count',dc,0,text,size,dx,fit,1],
        ['negative count',dc,-1,text,size,dx,fit,0],
        ['excessive count',dc,65537,text,size,dx,fit,0],
        ['missing SIZE',dc,3,text,0,dx,fit,0],
        ['missing text',dc,3,0,size,dx,fit,0],
        ['invalid DC',0,3,text,size,dx,fit,0],
      ]) {
        const expected = new Map();
        all.forEach(({p,n},j) => {
          const bytes = Buffer.from(Array.from({length:n},(_,i)=>(0xa1+i*31+j*13)&255));
          write(p,bytes); expected.set(p,Buffer.from(bytes));
        });
        if (ok) {
          const zero = count===0;
          Buffer.from(zero ? '000000000c000000' : '180000000c000000','hex').copy(expected.get(outputs[0].shared),16);
          if (dxArg && !zero) outputs[1].literal.copy(expected.get(outputs[1].shared),16);
          if (fitArg) Buffer.from(zero ? '00000000' : '02000000','hex').copy(expected.get(outputs[2].shared),16);
        }
        assert.equal(api('GetTextExtentExPoint'+suffix,hdc,textArg,count,17,fitArg,dxArg,sizeArg),ok,suffix+' '+label+' BOOL');
        for (const {p,n} of all) assert.deepEqual(read(p,n),expected.get(p),suffix+' '+label+' full allocation guards');
        assert.deepEqual(read(ansi,4),inputA); assert.deepEqual(read(wide,8),inputW);
        queries++;
        console.log(JSON.stringify({suffix,control:label,returned:ok,allGuards:true,guestSpans:0}));
      }
    }
    // A count shorter than the NUL-terminated input must write exactly that
    // many dx entries, even when the limit fits fewer characters. These are
    // literal Terminal 8x12 asset expectations, independent of the adapter.
    for (const [suffix,text] of variants) for (const [count,limit,sizeHex,dxHex,fitHex] of [
      [1,7,'080000000c000000','08000000','00000000'],
      [1,8,'080000000c000000','08000000','01000000'],
      [2,8,'100000000c000000','0800000010000000','01000000'],
      [2,16,'100000000c000000','0800000010000000','02000000'],
    ]) for (const optional of [0,1,2,3]) {
      const expected = new Map();
      all.forEach(({p,n},j) => {
        const bytes = Buffer.from(Array.from({length:n},(_,i)=>(0x29+i*29+j*11)&255));
        write(p,bytes); expected.set(p,Buffer.from(bytes));
      });
      const [size,dx,fit] = outputs.map(o=>o.shared+16);
      Buffer.from(sizeHex,'hex').copy(expected.get(outputs[0].shared),16);
      if (optional & 1) Buffer.from(dxHex,'hex').copy(expected.get(outputs[1].shared),16);
      if (optional & 2) Buffer.from(fitHex,'hex').copy(expected.get(outputs[2].shared),16);
      const label = `${suffix} count=${count} limit=${limit} optional(dx,fit)=${optional}`;
      assert.equal(api('GetTextExtentExPoint'+suffix,dc,text,count,limit,
        optional & 2 ? fit : 0, optional & 1 ? dx : 0,size),1,label+' BOOL');
      for (const {p,n} of all) assert.deepEqual(read(p,n),expected.get(p),label+' exact prefix and allocation guards');
      assert.deepEqual(read(ansi,4),inputA,'ANSI input unchanged');
      assert.deepEqual(read(wide,8),inputW,'UTF-16 input unchanged');
      queries++;
      console.log(JSON.stringify({query:label,passed:true,allGuards:true,guestSpans:0}));
    }
    assert.equal(api('GetCurrentObject',dc,6),font,'selected stock font preserved');
    for (const p of sharedAllocations) assert.equal(api('HeapValidate',heap,0,p),1,'allocation still valid');
    assert.equal(e.guest_span_overflow_count(),0,'no span overflow');
    console.log(JSON.stringify({passed:true,queries,calls,stdcall:true,nonvolatileRegisters:true,allAllocationGuards:true,guestSpans:0}));
  } finally {
    const failures = [], close = fn => { try { fn(); } catch(error) { failures.push(error); } };
    if (dc && oldFont) close(()=>assert.equal(api('SelectObject',dc,oldFont),font));
    if (dc) close(()=>assert.equal(api('DeleteDC',dc),1));
    for (const p of sharedAllocations.reverse()) close(()=>assert.equal(api('HeapFree',heap,0,p),1));
    if (heap) close(()=>assert.equal(api('HeapDestroy',heap),1));
    if (dll) close(()=>assert.equal(call(r(iat('FreeLibrary')),[dll]),1));
    for (const p of allocations.reverse()) close(()=>e.guest_free(p));
    close(()=>assert.equal(e.guest_span_cursor_bytes(),0,'final guest span closure'));
    close(()=>assert.equal(e.guest_span_overflow_count(),0,'final span overflow count'));
    if (failures.length) throw new AggregateError(failures,'resource cleanup failed');
    console.log(JSON.stringify({cleanupPassed:true,calls,queries,dcClosed:true,stockFontRestored:!!oldFont,heapClosed:true,dllClosed:true,guestAllocationsFreed:allocations.length,guestSpans:0}));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
