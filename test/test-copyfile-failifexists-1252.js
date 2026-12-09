#!/usr/bin/env node
'use strict';
// Emulator compatibility: authored x86 calls through the public KERNEL32 IAT.
// Two tiny in-memory files only; no host mounts, media or Windows/Wine oracle.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

(async () => {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
    'CopyFileA', 'CopyFileW', 'CreateFileA', 'WriteFile', 'ReadFile', 'CloseHandle', 'DeleteFileA',
  ] } });
  const names = { source: 'c:\\copyfile-1252-source.sav', destination: 'c:\\copyfile-1252-destination.sav' };
  const source = [0x81, 0, 0x37, 0xfe, 0x52, 0xa9, 0x16];
  const destination = [0x93, 0x62, 0, 0xe7, 0x4a, 0x21, 0xbc, 0x55, 0x18, 0xf3, 0x29];
  const immutable = [];
  function input(label, data) {
    const guarded = Buffer.concat([Buffer.alloc(8, 0xa5), data, Buffer.alloc(8, 0x5a)]);
    pe.data(label, guarded); immutable.push([label, Array.from(guarded)]);
  }
  for (const [label, name] of Object.entries(names)) {
    input(label + 'A', Buffer.from(name + '\0', 'latin1'));
    input(label + 'W', Buffer.from(name + '\0', 'utf16le'));
  }
  input('sourceBytes', Buffer.from(source)); input('destinationBytes', Buffer.from(destination));
  pe.data('count', 24); pe.data('buffer', 48); pe.data('result', 8);
  pe.label('entry'); pe.ret();
  const image = pe.build('entry');
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(), ctx = { vfs, getMemory: () => memory.buffer };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports);
  ctx.exports = e;
  new Uint8Array(memory.buffer, e.get_staging(), image.length).set(image);
  assert(checkLoadPeEntry(e.load_pe(image.length)));
  const read = p => e.guest_read32(p) >>> 0;
  const bytes = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
  const put = (p, values) => values.forEach((v, i) => e.guest_write8(p + i, v));
  const seed = (p, n) => { const b = Array.from({ length: n }, (_, i) => (0x53 + i * 17) & 255); put(p, b); return b; };
  const allocations = [], handles = new Set(), created = new Set();
  const liveHandleCount = () => Array.from(vfs.handles.values()).filter(record => !record.closed).length;
  const initialHandleCount = liveHandleCount();
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const stack = alloc(8192) + 4096, code = alloc(256), result = pe.addr('result');
  const ptr = label => pe.addr(label) + 8;
  let calls = 0, checks = 0;
  function api(name, args) {
    const instructions = [], word = n => instructions.push(n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255);
    for (const arg of args.slice().reverse()) { instructions.push(0x68); word(arg); }
    instructions.push(0xff, 0x15); word(pe.iat.get(name));
    instructions.push(0xa3); word(result);
    instructions.push(0x89, 0x25); word(result + 4); instructions.push(0xc3);
    put(code, instructions); e.invalidate_code_range(code, instructions.length);
    const guards = { ebx: 0x13572468, ebp: 0x24681357, esi: 0x35792468, edi: 0x46813579 };
    for (const [r, v] of Object.entries(guards)) e['set_' + r](v);
    e.set_esp(stack); e.call_func(code, 0, 0, 0, 0);
    for (let n = 0; n < 100 && e.get_eip(); n++) e.run(1000);
    assert.equal(e.get_eip(), 0, name + ' bounded guest return');
    assert.equal(e.get_yield_reason(), 0, name + ' synchronous return');
    assert.equal(read(result + 4), stack - 20, name + ' stdcall argument cleanup');
    assert.equal(e.get_esp() >>> 0, stack - 16, name + ' return cleanup');
    for (const [r, v] of Object.entries(guards)) assert.equal(e['get_' + r]() >>> 0, v, name + ' preserves ' + r);
    assert.equal(e.guest_span_cursor_bytes(), 0, name + ' releases spans');
    for (const [label, before] of immutable) assert.deepEqual(bytes(pe.addr(label), before.length), before, name + ' preserves ' + label + ' and guards');
    calls++; return read(result);
  }
  function open(label, access, disposition) {
    const h = api('CreateFileA', [ptr(label + 'A'), access, 0, 0, disposition, 0x80, 0]);
    assert(h && h !== 0xffffffff, 'open ' + label); handles.add(h); return h;
  }
  function close(h) {
    assert.equal(api('CloseHandle', [h]), 1); handles.delete(h);
    assert.equal(vfs.getOpenFile(h), null, 'closed disk handle');
  }
  function counted(expected, invoke) {
    const p = pe.addr('count'), before = seed(p, 24);
    assert.notEqual(invoke(p + 8), 0);
    assert.deepEqual(bytes(p, 24), [...before.slice(0, 8), expected, 0, 0, 0, ...before.slice(12)], 'exact count DWORD and every guard');
  }
  function author(label, payload, disposition) {
    const h = open(label, 0x40000000, disposition); created.add(label);
    try { counted(payload.length, count => api('WriteFile', [h, ptr(label + 'Bytes'), payload.length, count, 0])); }
    finally { close(h); }
  }
  function verify(label, expected, stage) {
    const h = open(label, 0x80000000, 3);
    try {
      const p = pe.addr('buffer'), before = seed(p, 48);
      counted(expected.length, count => api('ReadFile', [h, p + 8, 32, count, 0]));
      assert.deepEqual(bytes(p, 48), [...before.slice(0, 8), ...expected, ...before.slice(8 + expected.length)],
        stage + ' exact ' + label + ' bytes, EOF, guards and unused capacity'); checks++;
    } finally { close(h); }
  }
  try {
    author('source', source, 1);
    for (const variant of ['A', 'W']) {
      author('destination', destination, variant === 'A' ? 1 : 2);
      verify('source', source, variant + ' before'); verify('destination', destination, variant + ' before');
      const bufferBefore = bytes(pe.addr('buffer'), 48), countBefore = bytes(pe.addr('count'), 24);
      assert.equal(api('CopyFile' + variant, [ptr('source' + variant), ptr('destination' + variant), 1]), 0, variant + ' refuses existing destination');
      assert.deepEqual(bytes(pe.addr('buffer'), 48), bufferBefore, 'CopyFile has no buffer output');
      assert.deepEqual(bytes(pe.addr('count'), 24), countBefore, 'CopyFile has no count output');
      verify('destination', destination, variant + ' refused'); verify('source', source, variant + ' refused');
      const bufferBeforeOverwrite = bytes(pe.addr('buffer'), 48), countBeforeOverwrite = bytes(pe.addr('count'), 24);
      assert.notEqual(api('CopyFile' + variant, [ptr('source' + variant), ptr('destination' + variant), 0]), 0, variant + ' allows overwrite');
      assert.deepEqual(bytes(pe.addr('buffer'), 48), bufferBeforeOverwrite, 'overwrite has no buffer output');
      assert.deepEqual(bytes(pe.addr('count'), 24), countBeforeOverwrite, 'overwrite has no count output');
      verify('destination', source, variant + ' overwritten'); verify('source', source, variant + ' overwritten');
    }
  } finally {
    try { for (const h of Array.from(handles)) close(h); }
    finally {
      try {
        for (const label of created) {
          assert.equal(api('DeleteFileA', [ptr(label + 'A')]), 1);
          assert.equal(vfs.files.has(names[label]), false, 'owned file removed');
        }
        assert.equal(liveHandleCount(), initialHandleCount, 'live disk handle count restored (closed records are retained)');
      } finally { vfs.closeAllDiskHandles(); ctx.stopAudio?.(); for (const p of allocations.reverse()) e.guest_free(p); }
    }
  }
  console.log('PASS public CopyFileA/W ' + JSON.stringify({ moduleSHA256: sha(wasm), fixtureSHA256: sha(image), calls, checks,
    sourceLength: 7, originalDestinationLength: 11, refusalPreservesDestination: true, overwriteCopiesSource: true,
    sourceUnchanged: true, fullGuards: true, stdcall: true, nonvolatiles: true, cleanup: 'PASS' }));
})().catch(error => { console.error(error); process.exitCode = 1; });
