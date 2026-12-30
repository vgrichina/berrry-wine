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
const { exportStore, clearStore } = require('../lib/storage');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const enc = (s, w) => Buffer.from(s, w ? 'utf16le' : 'latin1');
const stats = { cases: 0, checks: 0, failures: 0, failed: {}, tids: [] };
function eq(label, actual, expected) {
  stats.checks++;
  if (!isDeepStrictEqual(actual, expected)) {
    stats.failures++; const detail = stats.current.label + ':' + JSON.stringify(stats.current.layout); stats.scenarios ||= {}; stats.scenarios[detail] = (stats.scenarios[detail] || 0) + 1; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 12) console.error(label, { scenario: stats.current, actual, expected });
  }
}
const publicWide=!process.argv.includes('--ansi-only')&&!process.argv.includes('--host-wide-only');
const pe = new MiniPe({ imports: { 'KERNEL32.dll': ['WriteProfileStringA', ...(publicWide ? ['WriteProfileStringW'] : []), 'GetPrivateProfileStringA', 'GetPrivateProfileStringW',
  'GetProfileStringA', 'GetProfileStringW', 'SetLastError', 'GetLastError', 'GetCurrentThreadId',
  'GetCurrentProcessId', 'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapFree', 'HeapDestroy',
  'VirtualAlloc', 'VirtualFree', 'CreateFileA', 'CreateFileW', 'WriteFile', 'CloseHandle', 'DeleteFileA', 'SetFileAttributesA'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');
// Duplicate keys retain original insertion order and last exact-spelling value;
// case variants remain separate. Quotes and whitespace follow today's parser.
const source = Buffer.from(';authored only\r\n[Save]\r\nSlot = "Old"\r\nEmpty=\r\nDup=old\r\nDup=new\r\ndup=case\r\n[Other]\r\nK=V\r\n', 'latin1');
const target = 'C:\\Windows\\win.ini';
function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(), contexts = [], allocations = [];
  let fileWA; const hosts = new WeakMap();
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const originalWrite = imports.host.ini_write_string;
    imports.host.ini_write_string = (...args) => { fileWA = args[3]; return originalWrite(...args); };
    const t = new WebAssembly.Instance(module, imports).exports; ctx.exports = t; hosts.set(t,originalWrite); contexts.push(ctx); return t;
  }
  const e = instance(); new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length)), 'checked authored canonical PE'); e.set_api_log(0); e.set_process_id(pid);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const pc = alloc(256), stack = alloc(512), direct = alloc(4096);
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
  function file(name, data) {
    put(e, direct, enc(name + '\0', true)); put(e, direct + 512, data);
    const h = api(e, 'CreateFileW', [direct, 0x40000000, 3, 0, 2, 0x80, 0]); assert.notEqual(h, -1);
    eq('ordinary public WriteFile', api(e, 'WriteFile', [h, direct + 512, data.length, direct + 400, 0]), 1);
    eq('written fixture bytes', e.guest_read32(direct + 400), data.length);
    eq('close authored file handle', api(e, 'CloseHandle', [h]), 1);
  }
  file(target, source);
  api(e,'WriteProfileStringA',[0,0,0]);
  const selectedName = require('../lib/mem-utils').readStrW(memory.buffer,fileWA);
  assert.equal(selectedName.slice(0,4),'\u6977\u2e6e\u6e69\u0069');
  const wideTarget=vfs._resolvePath('C:\\Windows\\'+selectedName), decoy='C:\\win.ini';
  file(wideTarget,source); file(decoy,Buffer.from('[Save]\r\nSlot=Decoy\r\n'));
  const selectedTarget=wide=>wide?wideTarget:target;
  function write(t,wide,pointers) {
    if(wide && process.argv.includes('--host-wide-only')) {
      stats.hostOnlyWide=true;
      return hosts.get(t)(t.guest_to_wasm(pointers[0]),pointers[1]?t.guest_to_wasm(pointers[1]):0,pointers[2]?t.guest_to_wasm(pointers[2]):0,fileWA,1);
    }
    return api(t,'WriteProfileString'+(wide?'W':'A'),pointers.slice(0,3));
  }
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
  const guarded = [[direct, 4096], [s, 128], [rounded[0], 128], [base + 61440, 8192], [spacer, 4096], [base,4096]];
  const defaults = [direct + 128, direct + 512, direct + 896];
  const original = ';authored only\r\n[Save]\r\nSlot = "Old"\r\nEmpty=\r\nDup=old\r\nDup=new\r\ndup=case\r\n[Other]\r\nK=V\r\n';
  // These are literal expected file bytes, independently authored from the
  // provider/parser implementation. Comments and the untouched section stay.
  const tail = '[Other]\r\nK=V\r\n';
  const replaced = ';authored only\r\n[Save]\r\nSlot=Az7_qP\r\nEmpty=\r\nDup=new\r\ndup=case\r\n' + tail;
  const variants = [
    ['replace', ['Save', 'Slot', 'Az7_qP'], replaced, 'Az7_qP'],
    ['new-key', ['Save', 'New', 'Az7_qP'], ';authored only\r\n[Save]\r\nSlot="Old"\r\nEmpty=\r\nDup=new\r\ndup=case\r\nNew=Az7_qP\r\n' + tail, 'Az7_qP'],
    ['new-section', ['Fresh', 'New', 'Az7_qP'], original + '\r\n[Fresh]\r\nNew=Az7_qP', 'Az7_qP'],
    ['empty', ['Save', 'Slot', ''], ';authored only\r\n[Save]\r\nSlot=\r\nEmpty=\r\nDup=new\r\ndup=case\r\n' + tail, ''],
    ['delete-key', ['Save', 'Slot', null], ';authored only\r\n[Save]\r\nEmpty=\r\nDup=new\r\ndup=case\r\n' + tail, 'Fallback'],
    ['delete-section', ['Save', null, 'ignored'], ';authored only\r\n' + tail, 'Fallback'],
    // All-NULL is the documented cache flush: it returns zero and touches
    // no file, so flushing a profile that does not exist must not create it.
    ['flush', [null, null, null], original, 'Old'],
    ['create', ['Save', 'Slot', 'Az7_qP'], '\r\n[Save]\r\nSlot=Az7_qP', 'Az7_qP'],
    // With no Windows\win.ini, an ANSI read keeps finding the same-named
    // decoy; the wide one decodes the host filename differently and does not.
    ['flush-missing', [null, null, null], '', 'Decoy'],
  ];
  function exercise(t, wide, variant, layout = {}) {
    let [label, args, literal, readback] = variant;
    if (label === 'flush-missing' && wide) readback = 'Fallback';
    if (label === 'create' || label === 'flush-missing') layout = { ...layout, create: true }; 
    if (label.startsWith('flush') && !layout.ignoredShared && layout.invalid !== 2 && layout.result === undefined) layout = { ...layout, result: 0 };
    stats.current = { pid, tid: api(t, 'GetCurrentThreadId'), wide, label, layout }; stats.cases++;
    const name = selectedTarget(wide); clearStore();
    if(layout.create) vfs.files.delete(name.toLowerCase());
    const diskWide = !!layout.diskWide;
    const src = diskWide ? Buffer.from('\ufeff' + original, 'utf16le') : Buffer.from(original, 'latin1');
    if (!layout.create && !layout.skipFile) file(name, src);
    if(layout.fallbackFixture) vfs.files.delete(name.toLowerCase());
    if(layout.readonly) vfs.files.get(name.toLowerCase()).attrs|=1;
    const pointers = defaults.slice(0,3), strings = args.slice();
    if (layout.input !== undefined) pointers[layout.input] = layout.address;
    for (const [p, size] of guarded) put(t, p, Buffer.alloc(size, 0x93));
    for (let i = 0; i < 3; i++) {
      if (strings[i] === null) pointers[i] = 0;
      else put(e, pointers[i], enc(strings[i] + (layout.endOwned?'\0':'\0IGNORED'), wide));
    }
    if (layout.alias === 'app-value') { pointers[2] = pointers[0]; }
    if (layout.alias === 'key-value') { pointers[2] = pointers[1]; }
    if (layout.overlap) {
      put(t, pointers[2], enc('xxSave\0IGNORED', wide)); pointers[0] = pointers[2] + (wide ? 4 : 2);
    }
    if(layout.physicalField!==undefined) {
      const field=layout.physicalField; put(t,base+256,enc(strings[field]+'\0',wide));pointers[field]=alias+256;
      eq('physical input byte oracle',read(t,pointers[field],enc(strings[field]+'\0',wide).length),enc(strings[field]+'\0',wide));
    }
    if(layout.physicalPair) {
      pointers[0]=base+128;pointers[2]=alias+128;put(t,base+128,enc('Save\0',wide));
      eq('distinct physical aliases',pointers[0]===pointers[2],false);
      eq('physical pair oracle',read(t,pointers[0],enc('Save\0',wide).length),read(t,pointers[2],enc('Save\0',wide).length));
    }
    if (layout.ignoredShared) pointers[2] = rounded.at(-1) + 8;
    if (layout.invalid !== undefined) pointers[layout.invalid] = 0xffffffff;
    let sinkState;
    if(layout.seedSink) {
      const bytes=new Uint8Array(memory.buffer),sink=e.guest_to_wasm(0xffffffff)>>>0;
      sinkState={sink,zero:Buffer.from(bytes.subarray(0,32)),value:Buffer.from(bytes.subarray(sink,sink+32))};
      bytes.set(enc('HOSTZERO\0',wide),0);bytes.set(enc('Save\0',wide),sink);
    }
    const before = guarded.map(([p, size]) => read(t, p, size));
    const failedStore = layout.result === 0 ? exportStore() : null;
    api(t, 'SetLastError', [0x76543210]);
    eq('public BOOL', write(t,wide,pointers), layout.result === undefined ? 1 : layout.result);
    if(sinkState) {
      const bytes=new Uint8Array(memory.buffer),expected=enc('Save\0',wide);expected.fill(0,0,4);
      eq('eager invalid translation clears four sentinel bytes',Buffer.from(bytes.subarray(sinkState.sink,sinkState.sink+expected.length)),expected);
      eq('default NULL app never reads host zero',Buffer.from(bytes.subarray(0,enc('HOSTZERO\0',wide).length)),enc('HOSTZERO\0',wide));
      bytes.set(sinkState.zero,0);bytes.set(sinkState.value,sinkState.sink);
    }
    eq('setter LastError preserved', api(t, 'GetLastError'), 0x76543210);
    if (failedStore) eq('failed setter preserves persistence', exportStore(), failedStore);
    guarded.forEach(([p, size], i) => eq('complete input guards', read(t, p, size), before[i]));
    const bytes = Buffer.from((vfs.files.get(name.toLowerCase()) || {}).data || []);
    if (label === 'flush-missing') eq('flush creates no file', vfs.files.has(name.toLowerCase()), false);
    const expected = layout.expected === undefined ? (layout.create ? (label === 'flush-missing' ? '' : '\r\n[Save]\r\nSlot=Az7_qP') : literal) : layout.expected;
    eq('literal independent resulting INI bytes', bytes, Buffer.from((diskWide ? '\ufeff' : '') + expected, diskWide ? 'utf16le' : 'latin1'));
    eq('decoy unchanged',Buffer.from(vfs.files.get(decoy.toLowerCase()).data),Buffer.from('[Save]\r\nSlot=Decoy\r\n'));
    if(layout.readonly) vfs.files.get(name.toLowerCase()).attrs&=~1;
    if (layout.readback !== false) {
      const section = label.startsWith('flush') ? 'Save' : args[0], key = args[1] === null ? 'Slot' : args[1];
      const readPointers = defaults.slice(0,3);
      [section, key, 'Fallback'].forEach((value, i) => { if (enc(value || '', wide).length > 300) readPointers[i] = spacer + 128; put(t, readPointers[i], enc((value || '') + '\0', wide)); });
      eq('public readback count', api(t, 'GetProfileString' + (wide ? 'W' : 'A'), [readPointers[0], readPointers[1], readPointers[2], direct + 2048, Math.max(64, readback.length + 1)]), readback.length);
      eq('public readback literal', read(t, direct + 2048, (readback.length + 1) * (wide ? 2 : 1)), enc(readback + '\0', wide));
    }
  }
  function audit(t, full) {
    eq('real process identity', api(t, 'GetCurrentProcessId'), pid);
    for (const wide of (process.argv.includes('--host-wide-only')?[true]:publicWide?[false,true]:[false])) {
      for (const v of variants) exercise(t, wide, v);
      exercise(t, wide, variants[0], { create: true });
      if (full) {
        if (!process.argv.includes('--direct-only')) for (const v of variants) {
          for (let input = 0; input < 3; input++) {
            if (v[1][input] === null) continue;
            const length = enc(v[1][input], wide).length;
            for (const delta of new Set([1, 3, 6, Math.max(1, length), length + 1])) exercise(t, wide, v, { input, address: base + 65536 - delta });
          }
        }
        exercise(t, wide, variants[0], { diskWide: true });
        if(!process.argv.includes('--direct-only')) {
          for(const variant of variants) for(let physicalField=0;physicalField<3;physicalField++) if(variant[1][physicalField]!==null) exercise(t,wide,variant,{physicalField});
          exercise(t,wide,['physical-pair',['Save','Slot','Save'],replaced.replace('Az7_qP','Save'),'Save'],{physicalPair:true});
        }
        exercise(t, wide, ['invalid-app', ['Save','Slot','Az7_qP'], original + '\r\n[]\r\nSlot=Az7_qP', 'Old'], { invalid: 0 });
        exercise(t, wide, ['invalid-key', ['Save','Slot','Az7_qP'], ';authored only\r\n[Save]\r\nSlot=\"Old\"\r\nEmpty=\r\nDup=new\r\ndup=case\r\n=Az7_qP\r\n' + tail, 'Old'], { invalid: 1 });
        exercise(t, wide, variants[3], { invalid: 2 });
        exercise(t, wide, variants[5], { invalid: 2 });
        if (!process.argv.includes('--nonshared') && !process.argv.includes('--direct-only')) exercise(t, wide, variants[5], { ignoredShared: true });
        if (!process.argv.includes('--nonshared') && !process.argv.includes('--direct-only')) exercise(t, wide, variants[6], { ignoredShared: true });
        exercise(t, wide, variants[0], { readonly: true, result: 0, expected: original, readback: false });
        exercise(t, wide, variants[6], { invalid: 2 }); // ignored invalid value
        exercise(t, wide, ['alias-app-value', ['Save', 'Slot', 'Save'], replaced.replace('Az7_qP', 'Save'), 'Save'], { alias: 'app-value' });
        exercise(t, wide, ['alias-key-value', ['Save', 'Slot', 'Slot'], replaced.replace('Az7_qP', 'Slot'), 'Slot'], { alias: 'key-value' });
        exercise(t, wide, ['overlap', ['Save', 'Slot', 'xxSave'], replaced.replace('Az7_qP', 'xxSave'), 'xxSave'], { overlap: true });
        exercise(t, wide, ['null-section', [null, 'New', 'Az7_qP'], original + '\r\n[]\r\nNew=Az7_qP', 'Fallback']);
        exercise(t, wide, ['empty-section', ['', 'New', 'Az7_qP'], original + '\r\n[]\r\nNew=Az7_qP', 'Fallback']);
        exercise(t, wide, ['empty-key', ['Save', '', 'Az7_qP'], ';authored only\r\n[Save]\r\nSlot=\"Old\"\r\nEmpty=\r\nDup=new\r\ndup=case\r\n=Az7_qP\r\n' + tail, 'Fallback']);
        exercise(t, wide, ['missing-delete', ['Missing', 'Absent', null], original + '\r\n[Missing]', 'Fallback']);
        exercise(t, wide, ['missing-section-delete', ['Missing', null, null], original, 'Fallback']);
        exercise(t, wide, ['long-value', ['Save', 'Slot', 'V'.repeat(270)], replaced.replace('Az7_qP', 'V'.repeat(260)), 'V'.repeat(260)], { input: 2, address: spacer + 128 });
        exercise(t, wide, ['long-key', ['Save', 'K'.repeat(270), 'Az7_qP'], ';authored only\r\n[Save]\r\nSlot=\"Old\"\r\nEmpty=\r\nDup=new\r\ndup=case\r\n' + 'K'.repeat(260) + '=Az7_qP\r\n' + tail, 'Az7_qP'], { input: 1, address: spacer + 128 });
        exercise(t, wide, ['long-section', ['S'.repeat(270), 'New', 'Az7_qP'], original + '\r\n[' + 'S'.repeat(260) + ']\r\nNew=Az7_qP', 'Az7_qP'], { input: 0, address: spacer + 128 });
        if(!wide) exercise(t,wide,['current-default-search-fallback',['Save','New','Az7_qP'],'\r\n[Save]\r\nSlot=Decoy\r\nNew=Az7_qP','Az7_qP'],{fallbackFixture:true});
        exercise(t,wide,['hardcoded-default-section',['MCI Extensions','custom','x'],original+'\r\n[MCI Extensions]\r\n'+(wide?'':'mid=Sequencer\r\nmidi=Sequencer\r\nrmi=Sequencer\r\nwav=WaveAudio\r\n')+'custom=x','x']);
        const highArgs=wide?['S\u0100','K\u0200','V\u0300']:['S\xe9','K\xe8','V\xe7'];
        const highLiteral=original+(wide?'\r\n[S?]\r\nK?=V?':'\r\n[S\xe9]\r\nK\xe8=V\xe7');
        const highVariant=['high-code-units',highArgs,highLiteral,highArgs[2]];
        exercise(t,wide,highVariant);
        if(!process.argv.includes('--direct-only')) for(let input=0;input<3;input++) {
          exercise(t,wide,highVariant,{input,address:base+65533});
          if(!process.argv.includes('--nonshared'))exercise(t,wide,highVariant,{input,address:s+63});
        }
        exercise(t, wide, ['case', ['sAvE', 'sLoT', 'Az7_qP'], replaced, 'Az7_qP']);
        exercise(t, wide, ['quotes-spaces', ['Save', 'Slot', ' "Hi" '], replaced.replace('Az7_qP', ' "Hi" '), 'Hi']);
        exercise(t, wide, ['WCHAR-low-zero', ['Save', 'Slot', wide ? '\u0100Q' : '\xe9Q'], replaced.replace('Az7_qP', wide ? '?Q' : '\xe9Q'), wide ? '\u0100Q' : '\xe9Q']);
        exercise(t, wide, ['narrowing', ['Save', 'Slot', wide ? '\u0141\u0162' : '\xe9Q'], replaced.replace('Az7_qP', wide ? '??' : '\xe9Q'), wide ? '\u0141\u0162' : '\xe9Q']);
      }
      if (!process.argv.includes('--nonshared') && !process.argv.includes('--direct-only')) {
        if(full) for(let input=0;input<3;input++) exercise(t,wide,variants[0],{input,address:rounded.at(-1)+8-enc(variants[0][1][input]+'\0',wide).length,endOwned:true});
        for (const v of variants) for (let input = 0; input < 3; input++) {
          if (v[1][input] === null) continue;
          for (const address of [s + 16, s + 63, rounded[0] + 7]) exercise(t, wide, v, { input, address });
        }
      }
    }
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  function authority(t, rejoin = false) {
    if (rejoin) init(t, 16);
    exercise(t, false, variants[0], { input: 0, address: s + 63 });
    if(publicWide) exercise(t, true, variants[0], { input: 2, address: rounded[0] + 7 });
  }
  function sinkPolicy() {
    for(const wide of (process.argv.includes('--host-wide-only')?[true]:publicWide?[false,true]:[false])) {
      exercise(e,wide,['null-sink',[null,'New','Az7_qP'],original+'\r\n[]\r\nNew=Az7_qP','Fallback'],{seedSink:true});
      exercise(e,wide,['invalid-app-sink',['Save','Slot','Az7_qP'],original+'\r\n[]\r\nSlot=Az7_qP','Old'],{invalid:0,seedSink:true});
      exercise(e,wide,variants[3],{invalid:2,seedSink:true});
      // All input translations precede host reads: even an ignored invalid
      // deletion value clears the sink before the NULL section is consumed.
      exercise(e,wide,variants[6],{invalid:2,seedSink:true});
    }
  }
  async function asyncResident(t=e,tid=1) {
    for (const wide of (process.argv.includes('--host-wide-only')?[true]:publicWide?[false,true]:[false])) for (const variant of variants.slice(0,7)) {
      stats.current={pid,tid,wide,label:'materialize-then-write-'+variant[0]};stats.cases++;
      clearStore();let reads=0;const name=selectedTarget(wide);
      vfs.setProviderFile(name,{provider:{size:source.length,tryRead:()=>null,
        readRange:async(offset,length)=>{reads++;return source.subarray(offset,offset+length);}},length:source.length});
      ['Save','Slot','Fallback'].forEach((value,i)=>put(t,defaults[i],enc(value+'\0',wide)));
      const before=exportStore();
      const parked=api(t,'GetProfileString'+(wide?'W':'A'),[...defaults.slice(0,3),direct+2048,64],true);
      assert(parked&&typeof parked.finish==='function','actual default-provider public readiness park');
      const pending=vfs.getPendingRead(tid);assert(pending);eq('selected default provider path',pending.path,name.toLowerCase());
      await vfs.fillPendingRead(pending);eq('actual provider materialization',reads,1);eq('readiness never persists',exportStore(),before);
      eq('resumed default getter',parked.finish(),3);
      exercise(t,wide,variant,{skipFile:true,input:2,address:process.argv.includes('--direct-only')?defaults[2]:s+63});
      eq('setter never refetches resident provider',reads,1);
      const section=variant[0]==='flush'?'Save':variant[1][0],key=variant[1][1]===null?'Slot':variant[1][1];
      [section,key,'Fallback'].forEach((value,i)=>put(t,defaults[i],enc(value+'\0',wide)));
      const expected=variant[3];
      eq('postwrite cache public read',api(t,'GetProfileString'+(wide?'W':'A'),[...defaults.slice(0,3),direct+2048,64]),expected.length);
      eq('postwrite cache literal',read(t,direct+2048,enc(expected+'\0',wide).length),enc(expected+'\0',wide));
      // A replacement entry must not expose the setter's prior parsed cache.
      file(name,source);
      ['Save','Slot','Fallback'].forEach((value,i)=>put(t,defaults[i],enc(value+'\0',wide)));
      const cached=['Az7_qP','Old','Old','','Fallback','Fallback','Old'][variants.indexOf(variant)];
      eq('replacement preserves current persisted override',api(t,'GetProfileString'+(wide?'W':'A'),[...defaults.slice(0,3),direct+2048,64]),cached.length);
      eq('replacement persisted override literal',read(t,direct+2048,enc(cached+'\0',wide).length),enc(cached+'\0',wide));
      clearStore();
      eq('replacement after clearing override',api(t,'GetProfileString'+(wide?'W':'A'),[...defaults.slice(0,3),direct+2048,64]),3);
      eq('replacement after clearing literal',read(t,direct+2048,enc('Old\0',wide).length),enc('Old\0',wide));
    }
  }
  function partialWrite() {
    const wide=process.argv.includes('--wide'),name=selectedTarget(wide),originalWrite=vfs.writeFile.bind(vfs);
    file(name,source);vfs.writeFile=(h,data,n)=>originalWrite(h,data,Math.min(5,n));
    try{exercise(e,wide,variants[0],{skipFile:true,result:0,expected:';auth',readback:false});}
    finally{vfs.writeFile=originalWrite;}
  }
  function terminalInput() {
    const wide=process.argv.includes('--wide'),input=+(process.argv.find(a=>a.startsWith('--input='))||'--input=2').split('=')[1];
    stats.current={pid,wide,label:'terminal-unowned-input',input};stats.cases++;
    file(selectedTarget(wide),source);clearStore();
    const pointers=defaults.slice(0,3);['Save','Slot','Az7_qP'].forEach((value,i)=>put(e,pointers[i],enc(value+'\0',wide)));
    put(e,rounded.at(-1)+7,Buffer.from([0x58]));pointers[input]=rounded.at(-1)+7;
    const before=exportStore(),bytes=Buffer.from(vfs.files.get(selectedTarget(wide).toLowerCase()).data);
    assert.throws(()=>write(e,wide,pointers),error=>error.code==='ESHAREDHEAP_ACCESS'||/ESHAREDHEAP_LINEAR_ACCESS/.test(error.message));
    eq('terminal read failure persistence atomicity',exportStore(),before);
    eq('terminal read failure file atomicity',Buffer.from(vfs.files.get(selectedTarget(wide).toLowerCase()).data),bytes);
    stats.noGuestCallsAfterTerminal=true;
  }
  async function provider() {
    const wide=process.argv.includes('--wide'),name=selectedTarget(wide);clearStore();let reads=0;
    vfs.setProviderFile(name,{provider:{size:source.length,tryRead:()=>null,
      readRange:async()=>{reads++;return source;}},length:source.length});
    const entry=vfs.files.get(name.toLowerCase()),variant=variants[+(process.argv.find(a=>a.startsWith('--variant='))||'--variant=0').split('=')[1]];
    stats.current={pid,wide,label:'actual-sync-only-setter-provider',variant:variant[0]};stats.cases++;
    const pointers=defaults.slice(0,3);variant[1].forEach((value,i)=>value===null?pointers[i]=0:put(e,pointers[i],enc(value+'\0',wide)));
    let sentinel;
    if(process.argv.includes('--order-probe')) {
      const address=e.guest_to_wasm(0xffffffff)>>>0;sentinel={address,bytes:enc('Save\0',wide)};
      new Uint8Array(memory.buffer).set(sentinel.bytes,address);pointers[2]=0xffffffff;
    }
    const before=exportStore();
    assert.throws(()=>write(e,wide,pointers),error=>error.name==='VfsPendingError');
    if(sentinel) {
      const expected=Buffer.from(sentinel.bytes);expected.fill(0,0,4);
      eq('eager ignored-invalid translation precedes provider failure',Buffer.from(new Uint8Array(memory.buffer,sentinel.address,expected.length)),expected);
    }
    eq('no fabricated provider completion',reads,0);eq('terminal provider persistence atomicity',exportStore(),before);
    eq('terminal provider entry retained',vfs.files.get(name.toLowerCase()),entry);stats.noGuestCallsAfterTerminal=true;
  }
  return { e, api, audit, init, authority, provider, sinkPolicy, asyncResident, terminalInput, partialWrite, hash: () => sha(new Uint8Array(memory.buffer)),
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    close() {
      Atomics.store(pages,alias>>>12,prior);
      for (const p of shared.reverse()) eq('free owned shared allocation', api(e, 'HeapFree', [heap, 0, p]), 1);
      eq('destroy shared heap', api(e, 'HeapDestroy', [heap]), 1);
      for (const p of ranges.reverse()) eq('release reservation', api(e, 'VirtualFree', [p, 0, 0x8000]), 1);
      for (const p of allocations.reverse()) eq('release fixture allocation', e.guest_free(p), 1);
      vfs.closeAllDiskHandles(); for (const ctx of contexts) { for (const [id] of vfs._threadIo) vfs.releaseIoState(id); ctx.stopAudio?.(); }
    } };
}
const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
assert.equal(require('../tools/region-layout-hash').readSection(wasm),LAYOUT_HASH);
Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
async function main() { try {
  const module = new WebAssembly.Module(wasm), a = fixture(module, 4668);
  if(process.argv.includes('--sink-policy')) {a.sinkPolicy();a.close();assert.equal(stats.failures,0);return;}
  if (process.argv.includes('--partial-write')) { a.partialWrite(); a.close(); assert.equal(stats.failures,0); return; }
  if (process.argv.includes('--terminal-input')) { a.terminalInput(); assert.equal(stats.failures,0); return; }
  if (process.argv.includes('--async-resident')) { await a.asyncResident(); a.close(); assert.equal(stats.failures,0); return; }
  if (process.argv.includes('--provider-only')) { await a.provider(); assert.equal(stats.failures, 0); return; }
  if(process.argv.includes('--single-audit')) { a.audit(a.e,true);a.close();assert.equal(stats.failures,0);return; }
  let last;
  for (let tid = 1; tid <= 16; tid++) { last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid); a.audit(last, tid === 1); if (!process.argv.includes('--nonshared') && !process.argv.includes('--direct-only')) a.authority(last); }
  if (!process.argv.includes('--nonshared') && !process.argv.includes('--direct-only')) a.authority(last, true);
  const before = a.hash(), b = fixture(module, 4669); b.audit(b.e, true); b.close(); eq('independent process leaves A unchanged', a.hash(), before);
  a.audit(a.e, false);  if (!process.argv.includes('--nonshared') && !process.argv.includes('--direct-only')) for(let tid=1;tid<=16;tid++) await a.asyncResident(a.thread(tid),tid); a.sinkPolicy();a.close();
} finally { console.log(JSON.stringify(stats)); }
assert.equal(stats.failures, 0, 'whole default profile writer A/W current-policy mapping contract');
console.log('PASS whole authored default-profile setters A/W/publicPE/TIDs1..16/rejoin/two independent 512MiB processes');
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
