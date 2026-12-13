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
const stats = { cases: 0, checks: 0, failures: 0, failed: {}, labels: {}, tids: [] };
function eq(label, actual, expected) {
  stats.checks++;
  if (!isDeepStrictEqual(actual, expected)) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 12) console.error(label, { scenario: stats.current, actual, expected });
  }
}
const pe = new MiniPe({ imports: { 'KERNEL32.dll': ['GetProfileStringA', 'GetProfileStringW', 'SetLastError', 'GetLastError', 'GetCurrentThreadId',
  'GetCurrentProcessId', 'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapFree', 'HeapDestroy',
  'VirtualAlloc', 'VirtualFree', 'CreateFileA', 'WriteFile', 'CloseHandle', 'DeleteFileA'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');
// Duplicate keys retain original insertion order and last exact-spelling value;
// case variants remain separate. Quotes and whitespace follow today's parser.
const source = Buffer.from(';authored only\r\n[Save]\r\nSlot = "Az7_qP"\r\nEmpty=\r\nDup=old\r\nDup=new\r\ndup=case\r\nSingle=\'Hi\'\r\nMixed="x\'\r\n[Other]\r\nK=V\r\n[Save]\r\nTail= Z \r\n', 'latin1');
const target = 'C:\\Windows\\win.ini';
function fixture(module, pid) {
  const selectedNames = [];
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(), contexts = [], allocations = [];
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    // Observe the existing host filename contract, without replacing an import
    // result, readiness operation or callback. W currently reads the ANSI
    // constant as UTF-16. Keep that odd selector, and mount only an owned VFS
    // entry under its actual name after the literal absent-file control.
    const original = imports.host.ini_read_result;
    imports.host.ini_read_result = (...args) => {
      selectedNames[args[7] ? 1 : 0] = require('../lib/mem-utils')[args[7] ? 'readStrW' : 'readStrA'](memory.buffer, args[6]);
      return original(...args);
    };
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
  const delegated = 'C:\\win.ini'; file(delegated, Buffer.from('[Save]\r\nSlot=DECOY\r\n'));
  put(e, direct, enc('Save\0', true)); put(e, direct + 128, enc('Slot\0', true)); put(e, direct + 256, enc('baselineW\0', true));
  eq('existing public W absent-selector count', api(e, 'GetProfileStringW', [direct, direct + 128, direct + 256, direct + 512, 64]), 9);
  eq('existing public W absent-selector literal', read(e, direct + 512, 20), enc('baselineW\0', true));
  assert.equal(selectedNames[0], undefined);
  assert.equal(selectedNames[1].slice(0, 4), '\u6977\u2e6e\u6e69\u0069');
  const wideTarget = vfs._resolvePath('C:\\Windows\\' + selectedNames[1]);
  const wh = vfs.createFile(wideTarget, 0x40000000, 2); assert(wh);
  assert(vfs.writeFile(wh, source, source.length).ok); vfs.closeHandle(wh);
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
  const guarded = [[direct, 4096], [s, 128], [rounded[0], 128], [base + 61440, 8192], [spacer, 4096]];
  const storeBefore = exportStore();
  const defaults = [direct + 128, direct + 512, direct + 896];
  function query(t, wide, label, values, n, literal, count, layout = {}) {
    stats.current = { pid, tid: api(t, 'GetCurrentThreadId'), wide, label }; stats.cases++; stats.labels[label] = (stats.labels[label] || 0) + 1;
    for (const [p, size] of guarded) put(t, p, Buffer.alloc(size, 0x93));
    const pointers = defaults.slice(0, 3), strings = values.slice(0, 3);
    if (layout.input !== undefined) pointers[layout.input] = layout.address;
    if (layout.alias) { pointers[1] = pointers[0]; strings[0] = strings[1] = 'Dup'; }
    let out = layout.out === undefined ? direct + 2048 : layout.out;
    for (let i = 0; i < 3; i++) {
      if (strings[i] === null) pointers[i] = 0;
      else put(t, pointers[i], enc(strings[i] + '\0IGNORED', wide));
    }
    if (layout.invalidInput !== undefined) pointers[layout.invalidInput] = layout.invalidAddress === undefined ? 0xffffffff : layout.invalidAddress;
    if (layout.overlap !== undefined) out = pointers[layout.overlap] + (layout.offset || 0);
    const expected = guarded.map(([p, size]) => read(t, p, size));
    const output = enc(literal, wide);
    for (let i = 0; i < output.length; i++) {
      const address = out + (layout.writeOffset || 0) + i;
      const index = guarded.findIndex(([p, size]) => address >= p && address < p + size);
      assert(index >= 0, 'expected output belongs to owned guard extent'); expected[index][address - guarded[index][0]] = output[i];
    }
    api(t, 'SetLastError', [0x76543210]);
    const args = [pointers[0], pointers[1], pointers[2], out, n];
    const result = api(t, 'GetProfileString' + (wide ? 'W' : 'A'), args);
    eq('literal independent count', result, count);
    guarded.forEach(([p, size], i) => eq('complete input-output-neighbour guards', read(t, p, size), expected[i]));
    eq('LastError preserved', api(t, 'GetLastError'), 0x76543210);
    eq('authored file unchanged', Buffer.from(vfs.files.get(selectedTarget(wide).toLowerCase()).data), source);
    eq('decoy unchanged', Buffer.from(vfs.files.get(delegated.toLowerCase()).data).toString(), '[Save]\r\nSlot=DECOY\r\n');
    eq('read never persists profile override', exportStore(), storeBefore);
  }
  function audit(t, full) {
    eq('process identity', api(t, 'GetCurrentProcessId'), pid);
    for (const w of (process.argv.includes('--wide-only') ? [true] : process.argv.includes('--ansi-only') ? [false] : [false, true])) {
      query(t, w, 'ordinary', ['Save', 'Slot', 'fallback'], 64, 'Az7_qP\0', 6);
      if (full) {
        const cases = [
          ['case-comments-quotes', ['sAvE', 'sLoT', 'X'], 7, 'Az7_qP\0', 6],
          ['missing-key', ['Save', 'Absent', 'fallback  '], 64, 'fallback  \0', 10],
          ['missing-section', ['Absent', 'Slot', 'D'], 64, 'D\0', 1],
          ['null-default', ['Save', 'Absent', null], 64, '\0', 0],
          ['empty-default', ['Save', 'Absent', ''], 64, '\0', 0],
          ['empty-value', ['Save', 'Empty', 'D'], 64, '\0', 0],
          ['duplicate-key', ['Save', 'DUP', 'D'], 64, 'new\0', 3],
          ['single-quotes', ['Save', 'Single', 'D'], 64, 'Hi\0', 2],
          ['mixed-quotes', ['Save', 'Mixed', 'D'], 64, '"x\'\0', 3],
          ['whitespace', ['Save', 'Tail', 'D'], 64, 'Z\0', 1],
          ['empty-section-name', ['', 'Slot', 'D'], 64, 'D\0', 1],
          ['empty-key-name', ['Save', '', 'D'], 64, 'D\0', 1],
          ['sections', [null, 'ignored', 'ignored'], 64, w ? 'Save\0Other\0\0' : 'Save\0Other\0MCI Extensions\0\0', w ? 11 : 26],
          ['keys', ['Save', null, 'ignored'], 64, 'Slot\0Empty\0Dup\0dup\0Single\0Mixed\0Tail\0\0', 37],
          ['empty-list', ['Absent', null, 'D'], 64, '\0\0', 1],
          ['sections-both-null', [null, null, null], 64, w ? 'Save\0Other\0\0' : 'Save\0Other\0MCI Extensions\0\0', w ? 11 : 26],
          ['hardcoded-default', ['MCI Extensions', 'wav', 'D'], 64, w ? 'D\0' : 'WaveAudio\0', w ? 1 : 9],
          ['value-exact-trunc', ['Save', 'Slot', 'D'], 6, 'Az7_q\0', 5],
          ['list-exact', ['Save', null, null], 38, 'Slot\0Empty\0Dup\0dup\0Single\0Mixed\0Tail\0\0', 37],
          ['list-exact-trunc', [null, null, null], 11, 'Save\0Other\0', 10],
          ['list-zero', [null, null, null], 0, '\0', -1, { writeOffset: w ? -2 : -1 }],
          ['value-trunc', ['Save', 'Slot', 'D'], 4, 'Az7\0', 3],
          ['value-one', ['Save', 'Slot', 'D'], 1, '\0', 0],
          ['value-zero', ['Save', 'Slot', 'D'], 0, '\0', -1, { writeOffset: w ? -2 : -1 }],
          ['value-negative', ['Save', 'Slot', 'D'], -2, '\0', -3, { writeOffset: w ? -6 : -3 }],
          ['long-default-limit', ['Save', 'Absent', 'D'.repeat(270)], 300, 'D'.repeat(260) + '\0', 260, { input: 2, address: spacer + 128 }],
          ['list-trunc', [null, null, null], 7, 'Save\0O\0', 6],
          ['list-one', [null, null, null], 1, '\0', 0],
          ['list-two', [null, null, null], 2, 'S\0', 1],
          ['high-byte-default', ['Save', 'Absent', w ? '\u0141\u0162' : '\xe9Q'], 64, (w ? '\u0141\u0162' : '\xe9Q') + '\0', 2],
        ];
        for (const [label, values, n, literal, count, layout] of cases) query(t, w, label, values, n, literal, count, layout);
        for (let input = 0; input < 3; input++) query(t, w, 'invalid-input-' + input, ['Save', input === 2 ? 'Absent' : 'Slot', 'Fallback'], 64, input === 2 ? '\0' : 'Fallback\0', input === 2 ? 0 : 8, { invalidInput: input });
        // All three caller inputs independently cross the nonaffine boundary, including
        // first NUL and a WCHAR whose two bytes live in distinct mappings.
        if (!process.argv.includes('--ordinary-only')) for (let input = 0; input < 3; input++) for (const delta of [1, 3, 6, enc((["Save", "Slot", "Fallback"])[input], w).length, enc((["Save", "Slot", "Fallback"])[input], w).length + 1]) {
          const values = ['Save', input === 2 ? 'Absent' : 'Slot', 'Fallback'];
          query(t, w, 'nonaffine-input-' + input + '-' + delta, values, 64,
            input === 2 ? 'Fallback\0' : 'Az7_qP\0', input === 2 ? 8 : 6, { input, address: base + 65536 - delta });
        }
        if (!process.argv.includes('--ordinary-only')) for (const delta of [1, 2, 3, 6, 7, 12, 26, 27, 51, 52, 53]) {
          query(t, w, 'nonaffine-output-' + delta, ['Save', 'Slot', 'D'], 7, 'Az7_qP\0', 6, { out: base + 65536 - delta });
          query(t, w, 'nonaffine-list-output-' + delta, [null, null, null], 64, w ? 'Save\0Other\0\0' : 'Save\0Other\0MCI Extensions\0\0', w ? 11 : 26, { out: base + 65536 - delta });
        }
        for (const input of [0, 1, 2]) query(t, w, 'overlap-' + input,
          ['Save', input === 2 ? 'Absent' : 'Slot', 'Fallback'], 64, input === 2 ? 'Fallback\0' : 'Az7_qP\0', input === 2 ? 8 : 6, { overlap: input, offset: w ? 2 : 1 });
        query(t, w, 'unused-invalid-default', ['Save', 'Slot', 'Ignored'], 64, 'Az7_qP\0', 6, { invalidInput: 2 });
        if (!process.argv.includes('--ordinary-only') && !process.argv.includes('--nonshared')) query(t, w, 'unused-inaccessible-shared-default', ['Save', 'Slot', 'Ignored'], 64, 'Az7_qP\0', 6, { invalidInput: 2, invalidAddress: rounded.at(-1) + 8 });
        query(t, w, 'enumeration-unused-invalid-default', ['Save', null, 'Ignored'], 64, 'Slot\0Empty\0Dup\0dup\0Single\0Mixed\0Tail\0\0', 37, { invalidInput: 2 });
        if (!process.argv.includes('--ordinary-only')) {
          query(t, w, 'interior-WCHAR-default-split', ['Save', 'Absent', w ? '\u0100Q' : '\xe9Q'], 64, (w ? '\u0100Q' : '\xe9Q') + '\0', 2, { input: 2, address: base + 65535 });
          query(t, w, 'interior-WCHAR-output-split', ['Save', 'Absent', w ? '\u0100Q' : '\xe9Q'], 64, (w ? '\u0100Q' : '\xe9Q') + '\0', 2, { out: base + 65535 });
          query(t, w, 'key-enumeration-overlap', ['Save', null, 'D'], 64, 'Slot\0Empty\0Dup\0dup\0Single\0Mixed\0Tail\0\0', 37, { overlap: 0 });
        }
        query(t, w, 'input-alias', ['Dup', 'Dup', 'D'], 64, 'D\0', 1, { alias: true });
      }
      for (const n of [0, -2]) query(t, w, 'shared-nonpositive-current-policy', ['Save', 'Slot', 'D'], n, '', n - 1, { out: s + 16 });
      // Shared-input tests last: the old g2w path traps. Such a failure closes
      // this process scope; no further calls or cleanup are attempted in it.
      if (!process.argv.includes('--nonshared') && !process.argv.includes('--ordinary-only')) for (let input = 0; input < 3; input++) for (const address of [s + 16, s + 63, rounded[0] + 7]) {
        query(t, w, 'shared-input-' + input + '-' + (address & 63), ['Save', input === 2 ? 'Absent' : 'Slot', 'Fallback'], 64,
          input === 2 ? 'Fallback\0' : 'Az7_qP\0', input === 2 ? 8 : 6, { input, address });
      }
      if (!process.argv.includes('--nonshared') && !process.argv.includes('--ordinary-only')) for (const out of [s + 16, s + 63, rounded[0] + 7]) {
        query(t, w, 'shared-output', ['Save', 'Slot', 'D'], 7, 'Az7_qP\0', 6, { out });
        query(t, w, 'shared-list-output', [null, null, null], 64, w ? 'Save\0Other\0\0' : 'Save\0Other\0MCI Extensions\0\0', w ? 11 : 26, { out });
      }
    }
  }
  function terminalNullEnumeration() {
    const wide = process.argv.includes('--wide'), sections = process.argv.includes('--sections');
    const output = process.argv.includes('--invalid') ? 0xffffffff : 0;
    stats.current = { pid, label: 'long-null-enumeration-current-sink-policy', wide, sections, output }; stats.cases++;
    put(e, defaults[0], enc('Save\0', wide)); put(e, defaults[2], enc('D\0', wide));
    const literal = sections ? (wide ? 'Save\0Other\0\0' : 'Save\0Other\0MCI Extensions\0\0') : 'Slot\0Empty\0Dup\0dup\0Single\0Mixed\0Tail\0\0';
    const count = sections ? (wide ? 11 : 26) : 37;
    const sink = e.guest_to_wasm(output) >>> 0;
    eq('long null enumeration current count', api(e, 'GetProfileString' + (wide ? 'W' : 'A'), [sections ? 0 : defaults[0], 0, defaults[2], output, 64]), count);
    // The old sink can extend into adjacent constants. Observe the complete
    // literal output and end this process scope: no later guest call relies
    // on those constants after a deliberately invalid destination.
    eq('long null enumeration full sink bytes', Buffer.from(new Uint8Array(memory.buffer, sink, enc(literal, wide).length)), enc(literal, wide));
    stats.noGuestCallsAfterTerminal = true;
  }
  function terminalFailure(partial) {
    const wide = process.argv.includes('--wide');
    stats.current = { pid, label: partial ? 'shared-partial-write-failure' : 'wide-negative-capacity-error', wide }; stats.cases++;
    ['Save', 'Slot', 'fallback'].forEach((value, i) => put(e, defaults[i], enc(value + '\0', wide)));
    if (partial) {
      put(e, rounded[0], Buffer.alloc(128, 0x93));
      const output = rounded.at(-1) + 7;
      assert.throws(() => api(e, 'GetProfileString' + (wide ? 'W' : 'A'), [defaults[0], defaults[1], defaults[2], output, 7]), error => error.code === 'ESHAREDHEAP_ACCESS');
      // Host authority reads only after the terminal error: no guest re-entry.
      const actual = Buffer.from(Array.from({ length: 128 }, (_, i) => systemOperation(10, rounded[0] + i, 1, 0, 0, memory.buffer).value));
      const expected = Buffer.alloc(128, 0x93); expected[127] = 0x41;
      eq('current partial-write byte prefix and guards', actual, expected);
    } else {
      assert(wide, 'this terminal capacity-error control is W only');
      const output = direct + 2048, wa = e.guest_to_wasm(output) >>> 0;
      const before = Buffer.from(new Uint8Array(memory.buffer, wa - 32, 128));
      assert.throws(() => api(e, 'GetProfileStringW', [defaults[0], defaults[1], defaults[2], output, 0x80000000]), RangeError);
      eq('current capacity-error atomicity', Buffer.from(new Uint8Array(memory.buffer, wa - 32, 128)), before);
    }
    stats.noGuestCallsAfterTerminal = true;
  }
  function authority(t, rejoin = false) {
    for (const wide of [false, true]) {
      stats.current = { pid, label: rejoin ? 'authority-rejoin' : 'authority-other-instance', wide }; stats.cases++;
      put(e, s, Buffer.alloc(128, 0x75)); put(e, rounded[0], Buffer.alloc(128, 0x67));
      put(e, s + 63, enc('Save\0', wide)); put(e, rounded[0] + 7, enc('Slot\0', wide));
      const before = guarded.map(([p, n]) => read(e, p, n));
      if (rejoin) { init(t, 16); guarded.forEach(([p, n], i) => eq('rejoin retains byte authority', read(t, p, n), before[i])); }
      eq('other instance sees original shared input', read(t, s, 128), read(e, s, 128));
      eq('authority public result', api(t, 'GetProfileString' + (wide ? 'W' : 'A'), [s + 63, rounded[0] + 7, 0, s + 16, 7]), 6);
      enc('Az7_qP\0', wide).copy(before[1], 16);
      guarded.forEach(([p, n], i) => eq('whole rejoined authority guards', read(e, p, n), before[i]));
    }
  }
  function invalidOutputs(t) {
    for (const wide of [false, true]) for (const output of [0, 0xffffffff]) {
      for (const [label, app, key, size, literal, count] of [
        ['value', 'Save', 'Slot', 7, 'Az7_qP\0', 6],
        ['keys', 'Save', null, 7, 'Slot\0E\0', 6],
        ['sections', null, null, 7, 'Save\0O\0', 6],
        ['list-one', null, null, 1, '\0', 0],
      ]) {
        stats.current = { pid, label: 'null-invalid-output-' + label, wide, output }; stats.cases++;
        [app, key, 'fallback'].forEach((value, i) => { if (value !== null) put(t, defaults[i], enc(value + '\0', wide)); });
        // Observe the translator's current sink without writing private memory.
        const sentinel = t.guest_to_wasm(output) >>> 0;
        api(t, 'SetLastError', [0x76543210]);
        eq('invalid output current count', api(t, 'GetProfileString' + (wide ? 'W' : 'A'), [app === null ? 0 : defaults[0], key === null ? 0 : defaults[1], defaults[2], output, size]), count);
        eq('invalid output current sink bytes', Buffer.from(new Uint8Array(memory.buffer, sentinel, enc(literal, wide).length)), enc(literal, wide));
        eq('invalid output LastError preserved', api(t, 'GetLastError'), 0x76543210);
      }
    }
  }
  async function provider(failure = false, t = e, tid = 1) {
    for (const wide of (failure ? [process.argv.includes('--wide')] : [false, true])) {
      stats.current = { pid, label: failure ? 'provider-failure' : 'provider-pending', wide }; stats.cases++;
      eq('actual pending thread identity', api(t, 'GetCurrentThreadId'), tid);
      // The exact source was first created with ordinary guest CreateFile/WriteFile.
      // Replace only that run-owned VFS entry with its asynchronous provider.
      let reads = 0;
      const error = new Error('authored profile provider failure');
      vfs.setProviderFile(selectedTarget(wide), { provider: { size: source.length, tryRead: () => null, fill: () => {},
        readRange: async (off, n) => { reads++; if (failure) throw error; return source.subarray(off, off + n); } } });
      const pointers = [base + 65535, direct + 512, direct + 896];
      ['Save', 'Slot', 'fallback'].forEach((value, i) => put(t, pointers[i], enc(value + '\0', wide)));
      const out = failure ? direct + 2048 : s + 63;
      const outputWA = failure ? t.guest_to_wasm(out) >>> 0 : 0;
      const readOutput = failure ? () => Buffer.from(new Uint8Array(memory.buffer, outputWA, 128)) : () => read(t, s, 128);
      const guard = readOutput();
      const parked = api(t, 'GetProfileString' + (wide ? 'W' : 'A'), [pointers[0], pointers[1], pointers[2], out, 7], true);
      assert(parked && typeof parked.finish === 'function', 'real public controller path parked');
      eq('provider wait output atomicity', readOutput(), guard);
      await vfs.fillPendingRead(vfs.getPendingRead(tid));
      eq('one selected provider read', reads, 1);
      eq('fill alone publishes no output', readOutput(), guard);
      if (failure) {
        assert.throws(() => parked.finish(), value => value === error, 'actual provider error propagates');
        // Read only retained host bytes after the expected terminal error.
        // No more guest export calls are made in this failed process scope.
        eq('failed provider publishes no output', readOutput(), guard);
        return; // Terminal failure closes this process scope: no further guest calls.
      }
      eq('resumed public result', parked.finish(), 6);
      const expected = Buffer.from(guard); enc('Az7_qP\0', wide).copy(expected, 63);
      eq('resumed complete shared output guards', read(t, s, 128), expected);
      eq('materialized authored file unchanged', Buffer.from(vfs.files.get(selectedTarget(wide).toLowerCase()).data), source);
    }
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  return { e, api, audit, init, terminalNullEnumeration, terminalFailure, authority, provider, invalidOutputs, hash: () => sha(new Uint8Array(memory.buffer)),
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    close() {
      for (const p of shared.reverse()) eq('free owned shared allocation', api(e, 'HeapFree', [heap, 0, p]), 1);
      eq('destroy shared heap', api(e, 'HeapDestroy', [heap]), 1);
      for (const p of ranges.reverse()) eq('release reservation', api(e, 'VirtualFree', [p, 0, 0x8000]), 1);
      for (const name of [target, delegated]) { put(e, direct, enc(name + '\0', false)); eq('delete authored VFS file', api(e, 'DeleteFileA', [direct]), 1); }
      for (const p of allocations.reverse()) eq('release fixture allocation', e.guest_free(p), 1);
      vfs.files.delete(wideTarget); vfs.closeAllDiskHandles(); for (const ctx of contexts) { for (const [id] of vfs._threadIo) vfs.releaseIoState(id); ctx.stopAudio?.(); }
    } };
}
const win16 = fs.readFileSync(require('node:path').join(__dirname, '../src/09e-win16-api.wat'), 'utf8');
assert.match(win16, /\(call \$handle_GetProfileStringA \(local.get \$app\) \(local.get \$key\)/);
assert.match(win16.slice(win16.indexOf('(func $win16_GetProfileString'), win16.indexOf('(func $win16_WriteProfileString')), /\(call \$win16_api_return \(i32.const 18\)\)/);
const delegate = win16.slice(win16.indexOf('(func $win16_GetProfileString'), win16.indexOf('(func $win16_WriteProfileString'));
assert.match(delegate, /\(call \$win16_call32_begin \(i32.const 5\)\)/);
assert.match(delegate, /\(call \$win16_call32_arg \(i32.const 3\) \(local.get \$buf\)\)/);
assert.match(delegate, /\(call \$win16_call32_arg \(i32.const 4\) \(local.get \$size\)\)/);
assert.match(delegate, /\(i32.const 0xFFFF\)/);
const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
async function main() { try {
  const module = new WebAssembly.Module(wasm), a = fixture(module, 4652);
  if (process.argv.includes('--null-long')) { a.terminalNullEnumeration(); assert.equal(stats.failures, 0); return; }
  if (process.argv.includes('--partial-failure') || process.argv.includes('--capacity-failure')) { a.terminalFailure(process.argv.includes('--partial-failure')); assert.equal(stats.failures, 0); return; }
  if (process.argv.includes('--invalid-only')) { a.invalidOutputs(a.e); a.close(); assert.equal(stats.failures, 0); return; }
  if (process.argv.includes('--provider-only')) { await a.provider(); a.close(); assert.equal(stats.failures, 0); return; }
  if (process.argv.includes('--provider-failure')) { await a.provider(true); assert.equal(stats.failures, 0); return; }
  let last;
  for (let tid = 1; tid <= 16; tid++) { last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid); a.audit(last, tid === 1); if (!process.argv.includes('--nonshared') && !process.argv.includes('--ordinary-only')) a.authority(last); }
  if (!process.argv.includes('--nonshared') && !process.argv.includes('--ordinary-only')) a.authority(last, true);
  a.init(last, 16); eq('real TID after rejoin', a.api(last, 'GetCurrentThreadId'), 16); a.audit(last, false);
  const b = fixture(module, 4653), before = a.hash(); b.audit(b.e, true); b.close(); eq('independent process leaves A unchanged', a.hash(), before);
  a.audit(a.e, false); a.invalidOutputs(a.e); if (!process.argv.includes('--nonshared') && !process.argv.includes('--ordinary-only')) for (let tid = 1; tid <= 16; tid++) await a.provider(false, a.thread(tid), tid); a.close();
} finally { console.log(JSON.stringify(stats)); }
assert.equal(stats.failures, 0, 'whole GetProfileStringA/W current-policy mapping contract');
console.log('PASS authored whole default-profile strings A/W/publicPE/TIDs1..16/rejoin/two independent 512MiB processes; physical page aliases not exercised');

}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
