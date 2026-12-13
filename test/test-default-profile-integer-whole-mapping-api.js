'use strict';
// Win98 emulator compatibility, authored guest VFS only. Literal current-policy
// expectations, not a claim about undocumented Windows behaviour.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { systemOperation } = require('../lib/shared-heap');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { BASE, SIZE, LAYOUT_HASH } = require('../lib/region-map.generated');
const { exportStore } = require('../lib/storage');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const enc = (s, w) => Buffer.from(s, w ? 'utf16le' : 'latin1');
const stats = { cases: 0, checks: 0, failures: 0, failed: {}, labels: {}, tids: [] };
function eq(label, actual, expected) {
  stats.checks++;
  if (!isDeepStrictEqual(actual, expected)) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 12) console.error(label, { scenario: stats.current, actual, expected });
  }
}
const pe = new MiniPe({ imports: { 'KERNEL32.dll': ['GetProfileIntA', 'GetProfileIntW', 'SetLastError', 'GetLastError', 'GetCurrentThreadId',
  'GetCurrentProcessId', 'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapFree', 'HeapDestroy',
  'VirtualAlloc', 'VirtualFree', 'CreateFileA', 'CreateFileW', 'WriteFile', 'CloseHandle', 'DeleteFileA', 'DeleteFileW'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');
// Duplicate keys retain original insertion order and last exact-spelling value;
// case variants remain separate. Quotes and whitespace follow today's parser.
const source = Buffer.from(';authored only\r\n[Save]\r\nSlot=2309737967\r\nPending=997\r\nZero=0\r\nNegative=-1\r\nMin=-2147483648\r\nPlus=+42tail\r\nHex=0x2a\r\nOct=077\r\nSingle=\'73\'\r\nDouble="-81"\r\nSpace= "  +17  " \r\nMixed="42\'\r\nEmpty=\r\nNonnumeric=no\r\nSign=-\r\nFloat=12.9\r\nExponent=1e3\r\nWrap=4294967297\r\nNegWrap=-4294967297\r\nRound=9007199254740993\r\nHuge=' + '9'.repeat(310) + '\r\nDup=1\r\nDup=99\r\ndup=7\r\n[Dup]\r\nDup=123\r\n', 'latin1');
const target = 'C:\\Windows\\win.ini';
function fixture(module, pid) {
  const selectedNames = [];
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(), contexts = [], allocations = [];
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const originalRead = imports.host.ini_read_result;
    imports.host.ini_read_result = (...args) => {
      selectedNames[args[7] ? 1 : 0] = require('../lib/mem-utils')[args[7] ? 'readStrW' : 'readStrA'](memory.buffer, args[6]);
      return originalRead(...args);
    };
    const t = new WebAssembly.Instance(module, imports).exports; ctx.exports = t; contexts.push(ctx); return t;
  }
  const e = instance(); new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length)), 'checked authored canonical PE'); e.set_api_log(0); e.set_process_id(pid);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const pc = alloc(256), stack = alloc(512), direct = alloc(8192);
  const put = (t, p, b) => { for (let i = 0; i < b.length; i++) t.guest_write8(p + i, b[i]); };
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => t.guest_read8(p + i)));
  function api(t, name, args = [], allowPending = false) {
    const body = []; for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(code); put(t, pc, code); t.invalidate_code_range(pc, 256);
    const frame = Buffer.alloc(512, 0x6d); frame.writeUInt32LE(0, 256); put(t, stack, frame);
    args.forEach((v, i) => frame.writeUInt32LE(v >>> 0, 256 - args.length * 4 + i * 4));
    frame.writeUInt32LE(pc + body.length - 1, 252 - args.length * 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, value] of Object.entries(saved)) t['set_' + r](value);
    t.clear_yield(); t.set_eax(0x81234567); t.set_esp(stack + 256); t.set_eip(pc);
    for (let n = 0; n < 32 && t.get_eip(); n++) t.run(128);
    const finish = () => {
    eq('finite x86 return', t.get_eip(), 0); eq('synchronous public call', t.get_yield_reason(), 0);
    eq('stdcall', t.get_esp() >>> 0, stack + 260); eq('whole call stack', read(t, stack, 512), frame);
    eq('whole call code', read(t, pc, 256), code);
    for (const [r, value] of Object.entries(saved)) eq('nonvolatile ' + r, t['get_' + r]() >>> 0, value);
    eq('span cleanup', t.guest_span_cursor_bytes(), 0); eq('span overflow', t.guest_span_overflow_count(), 0);
    return t.get_eax() | 0;
    };
    if (allowPending && t.get_yield_reason() === 12) {
      eq('pending frame not popped', t.get_esp() >>> 0, stack + 252 - args.length * 4);
      eq('pending publishes no EAX', t.get_eax() >>> 0, 0x81234567);
      eq('pending complete stack guards', read(t, stack, 512), frame);
      return { finish() { t.clear_yield(); for (let n = 0; n < 32 && t.get_eip(); n++) t.run(128); return finish(); } };
    }
    return finish();
  }
  function file(name, data, wide = false) {
    put(e, direct, enc(name + '\0', wide)); put(e, direct + 512, data);
    const h = api(e, 'CreateFile' + (wide ? 'W' : 'A'), [direct, 0x40000000, 3, 0, 2, 0x80, 0]); assert.notEqual(h, -1);
    eq('ordinary public WriteFile', api(e, 'WriteFile', [h, direct + 512, data.length, direct + 400, 0]), 1);
    eq('written fixture bytes', e.guest_read32(direct + 400), data.length);
    eq('close authored file handle', api(e, 'CloseHandle', [h]), 1);
  }
  const original = Buffer.from('\ufeff' + source.toString('latin1') + ('[Save]\r\nave=456\r\n' + 'K'.repeat(260) + '=654\r\n[' + 'S'.repeat(260) + ']\r\nSlot=321\r\n[S\u0100]\r\nK\u0200=6123\r\n'), 'utf16le');
  file(target, original);
  const decoy = 'C:\\win.ini'; file(decoy, Buffer.from('[Save]\r\nSlot=13\r\n'));
  put(e, direct, enc('Save\0', true)); put(e, direct + 128, enc('Slot\0', true));
  eq('public W existing absent filename selector', api(e, 'GetProfileIntW', [direct, direct + 128, 0x12348000]) >>> 0, 0x12348000);
  assert.equal(selectedNames[0], undefined);
  assert.equal(selectedNames[1].slice(0,4), '\u6977\u2e6e\u6e69\u0069');
  const wideTarget = vfs._resolvePath('C:\\Windows\\' + selectedNames[1]);
  const wh = vfs.createFile(wideTarget, 0x40000000, 2); assert(wh);
  assert(vfs.writeFile(wh, original, original.length).ok); vfs.closeHandle(wh);
  const selectedTarget = wide => wide ? wideTarget : target;
  // Separate authored VFS namespace per process: never host Windows/config files.
  const heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
  const shared = [];
  function sharedAlloc(n) { const p = api(e, 'HeapAlloc', [heap, 8, n]) >>> 0; assert.equal(p >>> 24, 0x80); shared.push(p); return p; }
  const s = sharedAlloc(64), next = sharedAlloc(64); assert.equal(next, s + 64);
  const rounded = Array.from({ length: 16 }, () => sharedAlloc(1)); rounded.forEach((p, i) => assert.equal(p, rounded[0] + i * 8));
  eq('requested one-byte extent', api(e, 'HeapSize', [heap, 0, rounded[0]]), 1);
  const base = 0x30000000, spacer = base + 0x800000, ranges = [base, spacer, base + 65536];
  for (const p of ranges) assert.equal(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]) >>> 0, p);
  assert.notEqual(e.guest_to_wasm(base + 65536), e.guest_to_wasm(base) + 65536, 'actual nonaffine adjacent mappings');
  // Authorized authored-process-only emulated PTE alias setup, following the
  // existing section/struct fixtures. No host PTE or foreign process is touched.
  const alias=base+0x200000; assert.equal(api(e,'VirtualAlloc',[alias,65536,0x3000,4])>>>0,alias); ranges.push(alias);
  const pages=new Uint32Array(memory.buffer,BASE.GUEST_PAGE_TABLE,SIZE.GUEST_PAGE_TABLE/4);
  const prior=Atomics.load(pages,alias>>>12);
  Atomics.store(pages,alias>>>12,Atomics.load(pages,base>>>12));
  assert.equal(e.guest_to_wasm(alias),e.guest_to_wasm(base));
  put(e,base+32,Buffer.from([0x19,0xa7])); eq('positive physical alias read',read(e,alias+32,2),Buffer.from([0x19,0xa7]));
  put(e,alias+33,Buffer.from([0x5c])); eq('positive physical alias write',read(e,base+32,2),Buffer.from([0x19,0x5c]));
  const guarded = [[direct, 8192], [s, 128], [rounded[0], 128], [base + 61440, 8192], [spacer, 4096], [base,4096]];
  const storeBefore = exportStore();
  const defaults = [direct + 128, direct + 512];
  function query(t, wide, label, values, nDefault, literal, layout = {}) {
    stats.current = { pid, tid: api(t, 'GetCurrentThreadId'), wide, label }; stats.cases++;
    stats.labels[label]=(stats.labels[label]||0)+1;
    for (const [p, size] of guarded) put(t, p, Buffer.alloc(size, 0x93));
    const pointers = defaults.slice(0,2), strings = values.slice(0,2);
    if (layout.input !== undefined) pointers[layout.input] = layout.address;
    if (layout.alias) { pointers[1] = pointers[0]; strings[0] = strings[1] = 'Dup'; }
    if (layout.overlap) { strings[0] = 'Save'; strings[1] = 'ave'; pointers[1] = pointers[0] + (wide ? 2 : 1); }
    for (let i = 0; i < 2; i++) {
      if (strings[i] === null) pointers[i] = 0;
      else put(t, pointers[i], enc(strings[i] + (layout.endOwned ? '\0' : '\0IGNORED'), wide));
    }
    if(layout.physical) {
      pointers[0]=base+128; pointers[1]=alias+128;
      put(t,base+128,enc('Dup\0',wide));
      eq('distinct guest physical aliases',pointers[0]===pointers[1],false);
      eq('same physical input authority',read(t,pointers[0],enc('Dup\0',wide).length),read(t,pointers[1],enc('Dup\0',wide).length));
    }
    if(layout.physicalField!==undefined) {
      const p=base+256; put(t,p,enc(strings[layout.physicalField]+'\0',wide));
      pointers[layout.physicalField]=alias+256;
      eq('physical alias selected field read',read(t,pointers[layout.physicalField],enc(strings[layout.physicalField]+'\0',wide).length),enc(strings[layout.physicalField]+'\0',wide));
    }
    if (layout.invalidInput !== undefined) pointers[layout.invalidInput] = 0xffffffff;
    const before = guarded.map(([p, size]) => read(t, p, size));
    api(t, 'SetLastError', [0x76543210]);
    const args = [pointers[0], pointers[1], nDefault];
    const selected = selectedTarget(wide).toLowerCase(), savedFile = vfs.files.get(selected);
    if(layout.missingFile || layout.fallbackFile) vfs.files.delete(selected);
    const savedDecoy=vfs.files.get(decoy.toLowerCase());
    if(layout.missingFile) vfs.files.delete(decoy.toLowerCase());
    const result = api(t, 'GetProfileInt' + (wide ? 'W' : 'A'), args);
    if(layout.missingFile || layout.fallbackFile) vfs.files.set(selected,savedFile);
    if(layout.missingFile) vfs.files.set(decoy.toLowerCase(),savedDecoy);
    eq('literal independent DWORD', result >>> 0, literal);
    guarded.forEach(([p, size], i) => eq('complete input and neighbour guards', read(t, p, size), before[i]));
    eq('LastError preserved', api(t, 'GetLastError') >>> 0, 0x76543210);
    eq('authored file unchanged', Buffer.from(vfs.files.get(selectedTarget(wide).toLowerCase()).data), original);
    eq('decoy remains distinct', Buffer.from(vfs.files.get(decoy.toLowerCase()).data), Buffer.from('[Save]\r\nSlot=13\r\n'));
    eq('read never persists profile override', exportStore(), storeBefore);
  }
  function audit(t, full) {
    eq('process identity', api(t, 'GetCurrentProcessId'), pid);
    for (const w of (process.argv.includes('--wide-only')?[true]:process.argv.includes('--ansi-only')?[false]:[false,true])) {
      query(t, w, 'ordinary-DWORD-not-WORD', ['Save', 'Slot'], 0x12345678, 0x89abcdef);
      if (full) {
        // These literal results deliberately preserve today's decimal parser,
        // JS-number narrowing and fallbacks. They are not Windows VM oracles.
        for (const [key, value] of [['Pending',997],['Zero',0],['Negative',0xffffffff],['Min',0x80000000],['Plus',42],['Hex',0],['Oct',77],['Single',73],['Double',0xffffffaf],['Space',17],['Mixed',0x13572468],['Empty',0x13572468],['Nonnumeric',0x13572468],['Sign',0x13572468],['Float',12],['Exponent',1],['Wrap',1],['NegWrap',0xffffffff],['Round',0],['Huge',0],['DUP',99]])
          query(t, w, 'parse-' + key, ['Save',key], 0x13572468, value);
        for (const d of [0, 997, 0x8000, 0xffff, 0x12348000, 0x80000000, 0xffffffff]) {
          query(t,w,'DWORD-default-missing-key',['Save','Absent'],d,d);
          query(t,w,'DWORD-default-missing-section',['Absent','Slot'],d,d);
          query(t,w,'DWORD-default-missing-file',['Save','Slot'],d,d,{missingFile:true});
        }
        for (const values of [[null,'Slot'],['Save',null],[null,null],['','Slot'],['Save','']])
          query(t,w,'null-empty-current-policy',values,0xdead8000,0xdead8000);
        for (let input=0;input<2;input++) query(t,w,'invalid-input-'+input,['Save','Slot'],0xdeadbeef,0xdeadbeef,{invalidInput:input});
        query(t,w,'current-search-fallback',['Save','Slot'],0x76548000,w?0x76548000:13,{fallbackFile:true});
        query(t,w,'hardcoded-string-fallback-is-nonnumeric',['MCI Extensions','wav'],0x87654321,0x87654321);
        if(w) query(t,w,'high-WCHAR-ordinary',['S\u0100','K\u0200'],9,6123);
        query(t,w,'case-insensitive',['sAvE','sLoT'],9,0x89abcdef);
        query(t,w,'input-alias',['Dup','Dup'],9,123,{alias:true});
        query(t,w,'input-overlap',['Save','ave'],0x12348000,456,{overlap:true});
        query(t,w,'260-unit-section-prefix',['S'.repeat(260)+'ignored','Slot'],9,321,{input:0,address:spacer+128});
        query(t,w,'260-unit-key-prefix',['Save','K'.repeat(260)+'ignored'],9,654,{input:1,address:spacer+128});
      }
      if (process.argv.includes('--ordinary')) continue;
      query(t,w,'physical-both-inputs',['Dup','Dup'],9,123,{physical:true});
      for(let physicalField=0;physicalField<2;physicalField++) query(t,w,'physical-field-'+physicalField,['Save','Slot'],9,0x89abcdef,{physicalField});
      if (full) {
        query(t,w,'mapped-260-unit-section',['S'.repeat(260)+'ignored','Slot'],9,321,{input:0,address:base+65535});
        query(t,w,'mapped-260-unit-key',['Save','K'.repeat(260)+'ignored'],9,654,{input:1,address:base+65535});
      }
      if(full) for(let input=0;input<2;input++) {
        if(w) query(t,w,'high-WCHAR-split-'+input,['S\u0100','K\u0200'],9,6123,{input,address:base+65533});
        for(const [key,value] of [['Pending',997],['Negative',0xffffffff],['Wrap',1],['Hex',0],['Empty',0xdead8000],['Absent',0xdead8000]]) {
          query(t,w,'mapped-parse-'+input+'-'+key,['Save',key],0xdead8000,value,{input,address:base+65535});
          if(!process.argv.includes('--nonshared')) query(t,w,'shared-parse-'+input+'-'+key,['Save',key],0xdead8000,value,{input,address:rounded[0]+7});
        }
      }
      // Each field crosses interior bytes and its first terminator separately.
      for(let input=0;input<2;input++) for(const delta of [1,3,enc(['Save','Slot'][input],w).length,enc(['Save','Slot'][input],w).length+1])
        query(t,w,'nonaffine-'+input+'-'+delta,['Save','Slot'],0x12348000,0x89abcdef,{input,address:base+65536-delta});
      if(!process.argv.includes('--nonshared')) for(let input=0;input<2;input++) for(const address of [s+16,s+63,rounded[0]+7,s+64-enc(['Save','Slot'][input],w).length,s+63-enc(['Save','Slot'][input],w).length])
        query(t,w,'shared-'+input+'-'+(address&63),['Save','Slot'],0x12348000,0x89abcdef,{input,address});
      if (full && !process.argv.includes('--nonshared')) for(let input=0;input<2;input++)
        query(t,w,'first-NUL-ends-owned-extent-'+input,['Save','Slot'],9,0x89abcdef,{input,address:rounded.at(-1)+8-enc(['Save','Slot'][input]+'\0',w).length,endOwned:true});
    }
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  function authority(t,rejoin=false) {
    for(const wide of [false,true]) {
      stats.current={pid,label:rejoin?'authority-rejoin':'authority-other-instance',wide};stats.cases++;
      put(e,s,Buffer.alloc(128,0x75));put(e,rounded[0],Buffer.alloc(128,0x67));
      put(e,s+63,enc('Save\0',wide));put(e,rounded[0]+7,enc('Slot\0',wide));
      const before=guarded.map(([p,n])=>read(e,p,n));
      if(rejoin)init(t,16);
      eq('other instance sees original shared authority',read(t,s,128),before[1]);
      eq('authority DWORD',api(t,'GetProfileInt'+(wide?'W':'A'),[s+63,rounded[0]+7,0x12348000])>>>0,0x89abcdef);
      guarded.forEach(([p,n],i)=>eq('authority complete guards',read(t,p,n),before[i]));
    }
  }
  async function provider(failure=false,t=e,tid=1) {
    const layouts = failure || process.argv.includes('--ordinary') ? [{}] : [{},
      ...[0,1].map(input=>({input,address:base+65535})),
      ...[0,1].map(input=>({input,address:s+63}))];
    for(const wide of (failure?[process.argv.includes('--wide')]:[false,true])) for (const layout of layouts) {
      stats.current={pid,label:failure?'provider-failure':'provider-pending',wide,layout};stats.cases++;
      const providerBytes=Buffer.from(original.toString('utf16le').replace('Slot=2309737967','Slot=16909060'),'utf16le');
      let reads=0;
      const error=new Error('authored integer provider failure');
      vfs.setProviderFile(selectedTarget(wide),{provider:{size:providerBytes.length,tryRead:()=>null,fill:()=>{},readRange:async(off,n)=>{reads++;if(failure)throw error;return providerBytes.subarray(off,off+n);}}});
      const ptrs=defaults.slice();
      if (layout.input !== undefined) ptrs[layout.input]=layout.address;
      ['Save','Slot'].forEach((value,i)=>put(t,ptrs[i],enc(value+'\0',wide)));
      const before=guarded.map(([p,n])=>read(t,p,n));
      api(t,'SetLastError',[0x76543210]);
      const parked=api(t,'GetProfileInt'+(wide?'W':'A'),[ptrs[0],ptrs[1],997],true);
      assert(parked&&typeof parked.finish==='function','actual public path parks');
      guarded.forEach(([p,n],i)=>eq('park input guards',read(t,p,n),before[i]));
      const pending=vfs.getPendingRead(tid);eq('selected owned provider',pending.path,selectedTarget(wide).toLowerCase());
      await vfs.fillPendingRead(pending);eq('one actual provider read',reads,1);
      eq('materialize publishes no EAX',t.get_eax()>>>0,0x81234567);
      eq('materialize preserves parked stdcall frame',t.get_esp()>>>0,stack+240);
      guarded.forEach(([p,n],i)=>eq('materialize input guards',read(t,p,n),before[i]));
      if(failure){assert.throws(()=>parked.finish(),value=>value===error);stats.noGuestCallsAfterTerminal=true;return;}
      eq('resumed DWORD',parked.finish()>>>0,0x01020304);
      eq('resumed LastError',api(t,'GetLastError')>>>0,0x76543210);
      eq('materialized authored bytes',Buffer.from(vfs.files.get(selectedTarget(wide).toLowerCase()).data),providerBytes);
      eq('materialized cache path uses fresh value',api(t,'GetProfileInt'+(wide?'W':'A'),[ptrs[0],ptrs[1],0x12348000])>>>0,0x01020304);
      const restored=vfs.createFile(selectedTarget(wide),0x40000000,2);assert(restored);assert(vfs.writeFile(restored,original,original.length).ok);vfs.closeHandle(restored);
      eq('replacement invalidates stale profile value',api(t,'GetProfileInt'+(wide?'W':'A'),[ptrs[0],ptrs[1],0x12348000])>>>0,0x89abcdef);
    }
  }
  function sinkPolicy() {
    // Authorized authored fixture initialization only: seed the existing host
    // NULL/sentinel locations with distinct nonempty values, then restore them.
    const bytes=new Uint8Array(memory.buffer), sink=e.guest_to_wasm(0xffffffff)>>>0;
    for(const wide of [false,true]) for(const field of [0,1]) for(const pointer of [0,0xffffffff]) {
      stats.current={pid,wide,label:'nonempty-null-invalid-sink',field,pointer};stats.cases++;
      const savedZero=Buffer.from(bytes.subarray(0,32)),savedSink=Buffer.from(bytes.subarray(sink,sink+32));
      const value=field===0?'Save':'Slot';
      bytes.set(enc(value+'\0',wide),0); bytes.set(enc(value+'\0',wide),sink);
      put(e,defaults[0],enc('Save\0',wide));put(e,defaults[1],enc('Slot\0',wide));
      const ptrs=defaults.slice();ptrs[field]=pointer;
      api(e,'SetLastError',[0x76543210]);
      eq('nonempty sink literal current DWORD',api(e,'GetProfileInt'+(wide?'W':'A'),[ptrs[0],ptrs[1],0x12348000])>>>0,pointer===0?0x89abcdef:0x12348000);
      eq('nonempty sink LastError',api(e,'GetLastError')>>>0,0x76543210);
      eq('seeded host zero unchanged',Buffer.from(bytes.subarray(0,enc(value+'\0',wide).length)),enc(value+'\0',wide));
      const expectedSink=enc(value+'\0',wide); if(pointer!==0)expectedSink.fill(0,0,Math.min(4,expectedSink.length));
      eq('current invalid translation clears four sentinel bytes',Buffer.from(bytes.subarray(sink,sink+expectedSink.length)),expectedSink);
      bytes.set(savedZero,0);bytes.set(savedSink,sink);
    }
  }
  function terminalRead() {
    const wide=process.argv.includes('--wide'),input=Number(process.argv.find(x=>x.startsWith('--field='))?.split('=')[1]||0);
    assert(input===0||input===1);
    const ptrs=defaults.slice();
    ['Save','Slot'].forEach((value,i)=>put(e,ptrs[i],enc(value+'\0',wide)));
    // Last owned rounded byte contains a non-NUL; the next byte has no owner.
    ptrs[input]=rounded.at(-1)+7;put(e,ptrs[input],Buffer.from([0x41]));
    stats.current={pid,label:'terminal-unowned-input-byte',wide,input};stats.cases++;
    const before=guarded.map(([p,n])=>read(e,p,n));
    assert.throws(()=>api(e,'GetProfileInt'+(wide?'W':'A'),[ptrs[0],ptrs[1],0x12348000]),err=>process.argv.includes('--legacy-boundary')?String(err).includes('ESHAREDHEAP_LINEAR_ACCESS'):err.code==='ESHAREDHEAP_ACCESS');
    // Independent host authority only after terminal failure, no guest re-entry.
    for(const index of [1,2]) {
      const [p,n]=guarded[index];
      const bytes=Buffer.from(Array.from({length:n},(_,i)=>systemOperation(10,p+i,1,0,0,memory.buffer).value));
      eq('terminal read has no input writes',bytes,before[index]);
    }
    stats.noGuestCallsAfterTerminal=true;
  }
  return {e,api,audit,init,authority,provider,terminalRead,sinkPolicy,hash:()=>sha(new Uint8Array(memory.buffer)),
    authorityBytes:()=>Buffer.concat([read(e,s,128),read(e,rounded[0],128)]),
    thread(tid){if(tid===1)return e;const t=instance();init(t,tid);return t;},
    close(){
      Atomics.store(pages,alias>>>12,prior);
      for(const p of shared.reverse())eq('free shared allocation',api(e,'HeapFree',[heap,0,p]),1);
      eq('destroy shared heap',api(e,'HeapDestroy',[heap]),1);
      for(const p of ranges.reverse())eq('release reservation',api(e,'VirtualFree',[p,0,0x8000]),1);
      for(const name of [target,decoy]){put(e,direct,enc(name+'\0',false));eq('delete authored VFS file',api(e,'DeleteFileA',[direct]),1);}
      for(const p of allocations.reverse())eq('free authored allocation',e.guest_free(p),1);
      vfs.files.delete(wideTarget); vfs.closeAllDiskHandles();for(const ctx of contexts){for(const [id]of vfs._threadIo)vfs.releaseIoState(id);ctx.stopAudio?.();}
    }};
}
// Exact existing 16-bit delegation is separately exercised by
// test-win16-profile-int-default.js; retain its unsigned input and result mask.
const win16=fs.readFileSync(require('node:path').join(__dirname,'../src/09e-win16-api.wat'),'utf8');
const delegate=win16.slice(win16.indexOf('(func $win16_GetProfileInt'),win16.indexOf('(func $win16_GetProfileString'));
assert.match(delegate,/\(local.set \$def \(call \$win16_arg16 \(i32.const 0\)\)\)/);
assert.match(delegate,/\(call \$handle_GetProfileIntA/);
assert.match(delegate,/\(i32.const 0xFFFF\)/);
assert.match(delegate,/\(call \$win16_api_return \(i32.const 10\)\)/);
const wasm=fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm');
assert.equal(require('../tools/region-layout-hash').readSection(wasm),LAYOUT_HASH,'authored PTE fixture uses the compiled module layout');
Object.assign(stats,{moduleSHA256:sha(wasm),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
async function main(){try{
  const module=new WebAssembly.Module(wasm),a=fixture(module,4664);
  stats.scope=process.argv.slice(3);
  if(process.argv.includes('--single-audit')){a.audit(a.e,true);a.close();assert.equal(stats.failures,0);return;}
  if(process.argv.includes('--sink-policy')){a.sinkPolicy();a.close();assert.equal(stats.failures,0);return;}
  if(process.argv.includes('--terminal-read')){a.terminalRead();assert.equal(stats.failures,0);return;}
  if(process.argv.includes('--provider-failure')){await a.provider(true);assert.equal(stats.failures,0);return;}
  if(process.argv.includes('--provider-only')){await a.provider();a.close();assert.equal(stats.failures,0);return;}
  let last;
  for(let tid=1;tid<=16;tid++){last=a.thread(tid);eq('real TID',a.api(last,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(last,tid===1);if(!process.argv.includes('--nonshared')&&!process.argv.includes('--ordinary'))a.authority(last);}
  if(!process.argv.includes('--nonshared')&&!process.argv.includes('--ordinary'))a.authority(last,true);
  a.init(last,16);eq('real TID after rejoin',a.api(last,'GetCurrentThreadId'),16);a.audit(last,false);
  const before=a.hash(),authorityBefore=a.authorityBytes(),b=fixture(module,4665);
  b.audit(b.e,true);b.close();eq('independent 512MiB process leaves A unchanged',a.hash(),before);
  eq('independent process leaves A shared authority unchanged',a.authorityBytes(),authorityBefore);
  a.audit(a.e,false); if(!process.argv.includes('--ordinary')&&!process.argv.includes('--nonshared'))for(let tid=1;tid<=16;tid++)await a.provider(false,a.thread(tid),tid); a.sinkPolicy();a.close();
}finally{console.log(JSON.stringify(stats));}
assert.equal(stats.failures,0,'whole default integer mapping/current-policy contract');
console.log('PASS GetProfileIntA/W current-policy contract; scope='+JSON.stringify(stats.scope));}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
