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
const { exportStore } = require('../lib/storage');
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
const pe = new MiniPe({ imports: { 'KERNEL32.dll': ['WritePrivateProfileStringA', 'WritePrivateProfileStringW', 'WriteProfileStringA', 'GetPrivateProfileStringA', 'GetPrivateProfileStringW',
  'GetProfileStringA', 'GetProfileStringW', 'SetLastError', 'GetLastError', 'GetCurrentThreadId',
  'GetCurrentProcessId', 'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapFree', 'HeapDestroy',
  'VirtualAlloc', 'VirtualFree', 'CreateFileA', 'WriteFile', 'CloseHandle', 'DeleteFileA', 'SetFileAttributesA'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');
// Duplicate keys retain original insertion order and last exact-spelling value;
// case variants remain separate. Quotes and whitespace follow today's parser.
const source = Buffer.from(';authored only\r\n[Save]\r\nSlot = "Old"\r\nEmpty=\r\nDup=old\r\nDup=new\r\ndup=case\r\n[Other]\r\nK=V\r\n', 'latin1');
const target = 'C:\\pp4608.ini';
function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(), contexts = [], allocations = [];
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const t = new WebAssembly.Instance(module, imports).exports; ctx.exports = t; contexts.push(ctx); return t;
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
    put(e, direct, enc(name + '\0', false)); put(e, direct + 512, data);
    const h = api(e, 'CreateFileA', [direct, 0x40000000, 3, 0, 2, 0x80, 0]); assert.notEqual(h, -1);
    eq('ordinary public WriteFile', api(e, 'WriteFile', [h, direct + 512, data.length, direct + 400, 0]), 1);
    eq('written fixture bytes', e.guest_read32(direct + 400), data.length);
    eq('close authored file handle', api(e, 'CloseHandle', [h]), 1);
  }
  file(target, source);
  const delegated = 'C:\\Windows\\win.ini'; file(delegated, source);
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
  const guarded = [[direct, 4096], [s, 128], [rounded[0], 128], [base + 61440, 8192], [spacer, 4096]];
  let serial = 0;
  const defaults = [direct + 128, direct + 512, direct + 896, direct + 1280];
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
    ['flush-missing', [null, null, null], '', 'Fallback'],
  ];
  function exercise(t, wide, variant, layout = {}) {
    const [label, args, literal, readback] = variant;
    if (label === 'create' || label === 'flush-missing') layout = { ...layout, create: true }; 
    if (label.startsWith('flush') && !layout.ignoredShared && layout.invalid !== 2 && layout.result === undefined) layout = { ...layout, result: 0 };
    stats.current = { pid, tid: api(t, 'GetCurrentThreadId'), wide, label, layout }; stats.cases++;
    const name = layout.preparedName || (layout.longFile ? 'C:\\' + 'f'.repeat(253) + '.ini' : 'C:\\wp' + pid + '-' + (++serial) + '.ini');
    const diskWide = !!layout.diskWide;
    const src = diskWide ? Buffer.from('\ufeff' + original, 'utf16le') : Buffer.from(original, 'latin1');
    if (!layout.create && !layout.skipFile) file(name, src);
    if (layout.readonly) { put(e, direct, enc(name + '\0', false)); eq('public readonly fixture', api(e, 'SetFileAttributesA', [direct, 1]), 1); }
    const pointers = defaults.slice(), strings = [...args, name + (layout.longFile ? 'IGNORED' : '')];
    if (layout.input !== undefined) pointers[layout.input] = layout.address;
    for (const [p, size] of guarded) put(t, p, Buffer.alloc(size, 0x93));
    for (let i = 0; i < 4; i++) {
      if (strings[i] === null) pointers[i] = 0;
      else put(e, pointers[i], enc(strings[i] + '\0IGNORED', wide));
    }
    if (layout.alias === 'app-value') { pointers[2] = pointers[0]; }
    if (layout.alias === 'key-value') { pointers[2] = pointers[1]; }
    if (layout.overlap) {
      put(t, pointers[2], enc('xxSave\0IGNORED', wide)); pointers[0] = pointers[2] + (wide ? 4 : 2);
    }
    if (layout.ignoredShared) pointers[2] = rounded.at(-1) + 8;
    if (layout.invalid !== undefined) pointers[layout.invalid] = 0xffffffff;
    if (layout.nullFile) pointers[3] = 0;
    if (layout.emptyFile) put(t, pointers[3], enc('\0IGNORED', wide));
    if (layout.missingParent) put(t, pointers[3], enc('C:\\missing-parent4608\\file.ini\0', wide));
    if (layout.basename) put(t, pointers[3], enc(name.slice(3) + '\0', wide));
    if (layout.dotpath) put(t, pointers[3], enc('.\\' + name.slice(3) + '\0', wide));
    const before = guarded.map(([p, size]) => read(t, p, size));
    const failedStore = layout.result === 0 ? exportStore() : null;
    api(t, 'SetLastError', [0x76543210]);
    eq('public BOOL', api(t, 'WritePrivateProfileString' + (wide ? 'W' : 'A'), pointers), layout.result === undefined ? 1 : layout.result);
    eq('setter LastError preserved', api(t, 'GetLastError'), 0x76543210);
    if (failedStore) eq('failed setter preserves persistence', exportStore(), failedStore);
    guarded.forEach(([p, size], i) => eq('complete input guards', read(t, p, size), before[i]));
    const bytes = Buffer.from((vfs.files.get(name.toLowerCase()) || {}).data || []);
    if (label === 'flush-missing') eq('flush creates no file', vfs.files.has(name.toLowerCase()), false);
    const expected = layout.expected === undefined ? (layout.create ? (label === 'flush-missing' ? '' : '\r\n[Save]\r\nSlot=Az7_qP') : literal) : layout.expected;
    eq('literal independent resulting INI bytes', bytes, Buffer.from((diskWide ? '\ufeff' : '') + expected, diskWide ? 'utf16le' : 'latin1'));
    if (layout.readback !== false) {
      const section = label.startsWith('flush') ? 'Save' : args[0], key = args[1] === null ? 'Slot' : args[1];
      const readPointers = defaults.slice();
      [section, key, 'Fallback', name].forEach((value, i) => { if (enc(value || '', wide).length > 300) readPointers[i] = spacer + 128; put(t, readPointers[i], enc((value || '') + '\0', wide)); });
      eq('public readback count', api(t, 'GetPrivateProfileString' + (wide ? 'W' : 'A'), [readPointers[0], readPointers[1], readPointers[2], direct + 2048, Math.max(64, readback.length + 1), readPointers[3]]), readback.length);
      eq('public readback literal', read(t, direct + 2048, (readback.length + 1) * (wide ? 2 : 1)), enc(readback + '\0', wide));
    }
  }
  function audit(t, full) {
    eq('real process identity', api(t, 'GetCurrentProcessId'), pid);
    for (const wide of [false, true]) {
      for (const v of variants) exercise(t, wide, v);
      exercise(t, wide, variants[0], { create: true });
      if (full) {
        if (!process.argv.includes('--direct-only')) for (const v of variants) {
          for (let input = 0; input < 4; input++) {
            if ([...v[1], 'file'][input] === null) continue;
            const length = enc(input === 3 ? 'C:\\wp4608-100.ini' : v[1][input], wide).length;
            for (const delta of [1, 3, 6, Math.max(1, length), length + 1]) exercise(t, wide, v, { input, address: base + 65536 - delta });
          }
        }
        exercise(t, wide, variants[0], { diskWide: true });
        exercise(t, wide, variants[0], { dotpath: true });
        // Bare-name reads may fall back across directories; writes retain
        // their exact C:\Windows target policy. Do not invent path parity.
        exercise(t, wide, variants[0], { basename: true, expected: original, readback: false });
        exercise(t, wide, variants[0], { nullFile: true, result: 0, expected: original, readback: false });
        exercise(t, wide, variants[0], { emptyFile: true, result: 0, expected: original, readback: false });
        exercise(t, wide, variants[0], { invalid: 3, result: 0, expected: original, readback: false });
        exercise(t, wide, ['invalid-app', ['Save','Slot','Az7_qP'], original + '\r\n[]\r\nSlot=Az7_qP', 'Old'], { invalid: 0 });
        exercise(t, wide, ['invalid-key', ['Save','Slot','Az7_qP'], ';authored only\r\n[Save]\r\nSlot=\"Old\"\r\nEmpty=\r\nDup=new\r\ndup=case\r\n=Az7_qP\r\n' + tail, 'Old'], { invalid: 1 });
        exercise(t, wide, variants[3], { invalid: 2 });
        exercise(t, wide, variants[6], { nullFile: true, result: 0, expected: original, readback: false });
        exercise(t, wide, variants[5], { invalid: 2 });
        if (!process.argv.includes('--nonshared') && !process.argv.includes('--direct-only')) exercise(t, wide, variants[5], { ignoredShared: true });
        if (!process.argv.includes('--nonshared') && !process.argv.includes('--direct-only')) exercise(t, wide, variants[6], { ignoredShared: true });
        exercise(t, wide, variants[0], { readonly: true, result: 0, expected: original, readback: false });
        exercise(t, wide, variants[0], { missingParent: true, result: 0, expected: original, readback: false }); // ignored value never consumed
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
        exercise(t, wide, variants[0], { longFile: true, input: 3, address: spacer + 128 });
        exercise(t, wide, ['case', ['sAvE', 'sLoT', 'Az7_qP'], replaced, 'Az7_qP']);
        exercise(t, wide, ['quotes-spaces', ['Save', 'Slot', ' "Hi" '], replaced.replace('Az7_qP', ' "Hi" '), 'Hi']);
        exercise(t, wide, ['WCHAR-low-zero', ['Save', 'Slot', wide ? '\u0100Q' : '\xe9Q'], replaced.replace('Az7_qP', wide ? '?Q' : '\xe9Q'), wide ? '\u0100Q' : '\xe9Q']);
        exercise(t, wide, ['narrowing', ['Save', 'Slot', wide ? '\u0141\u0162' : '\xe9Q'], replaced.replace('Az7_qP', wide ? '??' : '\xe9Q'), wide ? '\u0141\u0162' : '\xe9Q']);
      }
      if (!process.argv.includes('--nonshared') && !process.argv.includes('--direct-only')) {
        for (const v of variants) for (let input = 0; input < 4; input++) {
          if ([...v[1], 'file'][input] === null) continue;
          for (const address of [s + 16, s + 63, rounded[0] + 7]) exercise(t, wide, v, { input, address });
        }
      }
    }
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  function authority(t, rejoin = false) {
    if (rejoin) init(t, 16);
    exercise(t, false, variants[0], { input: 0, address: s + 63 });
    exercise(t, true, variants[0], { input: 2, address: rounded[0] + 7 });
  }
  function delegation() {
    ['Save', 'Slot', 'Delegated'].forEach((value,i)=>put(e,defaults[i],enc(value+'\0',false)));
    eq('WriteProfileStringA delegation BOOL',api(e,'WriteProfileStringA',defaults.slice(0,3)),1);
    eq('WriteProfileStringA bytes',Buffer.from(vfs.files.get(delegated.toLowerCase()).data),Buffer.from(replaced.replace('Az7_qP','Delegated'),'latin1'));
    put(e,defaults[2],enc('Fallback\0',false));
    eq('GetProfileStringA delegation',api(e,'GetProfileStringA',[...defaults.slice(0,3),direct+2048,64]),9);
    eq('GetProfileStringA bytes',read(e,direct+2048,10),enc('Delegated\0',false));
  }
  async function asyncResident() {
    for (const wide of [false,true]) for (const variant of variants.filter(v=>!['create','flush-missing'].includes(v[0]))) {
      const name='C:\\async-resident'+pid+'-'+wide+'-'+(++serial)+'.ini'; let reads=0;
      vfs.setProviderFile(name,{provider:{size:source.length,tryRead:()=>null,
        readRange:async(offset,length)=>{reads++;return source.subarray(offset,offset+length);}},length:source.length});
      ['Save','Slot','Fallback',name].forEach((value,i)=>put(e,defaults[i],enc(value+'\0',wide)));
      const before=exportStore();
      const parked=api(e,'GetPrivateProfileString'+(wide?'W':'A'),[defaults[0],defaults[1],defaults[2],s+16,64,defaults[3]],true);
      assert(parked&&typeof parked.finish==='function','actual public async readiness park');
      const pending=vfs.getPendingRead(1); assert(pending,'real per-thread pending request');
      await vfs.fillPendingRead(pending);
      eq('actual provider materialization',reads,1);
      eq('readiness never persists',exportStore(),before);
      eq('actual resumed getter',parked.finish(),3);
      exercise(e,wide,variant,{preparedName:name,skipFile:true,input:2,address:s+63});
      eq('setter never refetches resident provider',reads,1);
    }
  }
  function partialWrite() {
    const wide=process.argv.includes('--wide'), originalWrite=vfs.writeFile.bind(vfs);
    vfs.writeFile=(h,data,n)=>originalWrite(h,data,Math.min(5,n));
    const before=exportStore();
    try { exercise(e,wide,variants[0],{preparedName:target,skipFile:true,result:0,expected:';auth',readback:false}); }
    finally { vfs.writeFile=originalWrite; }
    eq('partial VFS write never persists parsed override',exportStore(),before);
  }
  function terminalInput() {
    const wide=process.argv.includes('--wide'),input=+(process.argv.find(a=>a.startsWith('--input='))||'--input=2').split('=')[1];
    ['Save','Slot','Az7_qP',target].forEach((value,i)=>put(e,defaults[i],enc(value+'\0',wide)));
    put(e,rounded.at(-1)+7,Buffer.from([0x58]));defaults[input]=rounded.at(-1)+7;
    const before=exportStore(), bytes=Buffer.from(vfs.files.get(target.toLowerCase()).data);
    assert.throws(()=>api(e,'WritePrivateProfileString'+(wide?'W':'A'),defaults),error=>error.code==='ESHAREDHEAP_ACCESS'||/ESHAREDHEAP_LINEAR_ACCESS/.test(error.message));
    eq('terminal read failure persistence atomicity',exportStore(),before);
    eq('terminal read failure file atomicity',Buffer.from(vfs.files.get(target.toLowerCase()).data),bytes);
    stats.noGuestCallsAfterTerminal=true;
  }
  async function provider() {
    // Writes currently consume entry.data synchronously. An async-only source
    // throws its real pending error; no setter retry is fabricated here.
    for (const wide of [process.argv.includes('--wide')]) {
      const name = 'C:\\provider' + pid + wide + '.ini'; let reads = 0;
      vfs.setProviderFile(name, { provider: { size: source.length, tryRead: () => null,
        readRange: async () => { reads++; return source; } }, length: source.length });
      const entry = vfs.files.get(name.toLowerCase());
      const variant=variants[+(process.argv.find(a=>a.startsWith('--variant='))||'--variant=0').split('=')[1]];
      [...variant[1],name].forEach((value, i) => value===null?null:put(e, defaults[i], enc(value + '\0', wide)));
      const providerPointers=defaults.map((p,i)=>i<3&&variant[1][i]===null?0:p);
      const before = exportStore();
      assert.throws(() => api(e, 'WritePrivateProfileString' + (wide ? 'W' : 'A'), providerPointers), error => error.name === 'VfsPendingError');
      eq('no fabricated provider completion', reads, 0);
      eq('terminal provider persistence atomicity', exportStore(), before);
      eq('terminal provider entry retained', vfs.files.get(name.toLowerCase()), entry);
      stats.noGuestCallsAfterTerminal = true;
      return;
    }
  }
  return { e, api, audit, init, authority, provider, asyncResident, terminalInput, partialWrite, delegation, hash: () => sha(new Uint8Array(memory.buffer)),
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    close() {
      for (const p of shared.reverse()) eq('free owned shared allocation', api(e, 'HeapFree', [heap, 0, p]), 1);
      eq('destroy shared heap', api(e, 'HeapDestroy', [heap]), 1);
      for (const p of ranges.reverse()) eq('release reservation', api(e, 'VirtualFree', [p, 0, 0x8000]), 1);
      for (const p of allocations.reverse()) eq('release fixture allocation', e.guest_free(p), 1);
      vfs.closeAllDiskHandles(); for (const ctx of contexts) { for (const [id] of vfs._threadIo) vfs.releaseIoState(id); ctx.stopAudio?.(); }
    } };
}
const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
async function main() { try {
  const module = new WebAssembly.Module(wasm), a = fixture(module, 4608);
  if (process.argv.includes('--partial-write')) { a.partialWrite(); a.close(); assert.equal(stats.failures,0); return; }
  if (process.argv.includes('--terminal-input')) { a.terminalInput(); assert.equal(stats.failures,0); return; }
  if (process.argv.includes('--async-resident')) { await a.asyncResident(); a.close(); assert.equal(stats.failures,0); return; }
  if (process.argv.includes('--provider-only')) { await a.provider(); assert.equal(stats.failures, 0); return; }
  let last;
  for (let tid = 1; tid <= 16; tid++) { last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid); a.audit(last, tid === 1); if (!process.argv.includes('--nonshared') && !process.argv.includes('--direct-only')) a.authority(last); }
  if (!process.argv.includes('--nonshared') && !process.argv.includes('--direct-only')) a.authority(last, true);
  const b = fixture(module, 4609), before = a.hash(); b.audit(b.e, true); b.close(); eq('independent process leaves A unchanged', a.hash(), before);
  a.audit(a.e, false); a.delegation(); if (!process.argv.includes('--nonshared') && !process.argv.includes('--direct-only')) await a.asyncResident(); a.close();
} finally { console.log(JSON.stringify(stats)); }
assert.equal(stats.failures, 0, 'whole WritePrivateProfileStringA/W current-policy mapping contract');
console.log('PASS whole authored private-profile setters A/W/publicPE/TIDs1..16/rejoin/two independent 512MiB processes');
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
