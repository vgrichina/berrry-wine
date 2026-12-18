'use strict';
// Emulator compatibility: original Win16 ordinal signatures and FAR Pascal ABI.
const fs = require('fs');
const assert = require('assert/strict');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { bootRenderHarness } = require('./render-helper');

function image(peer = false, startPeer = false) {
  const { b } = modalImage();
  b.fill(0, 0x200);
  const code = [], relocations = [], results = [];
  const emit = (...bytes) => code.push(...bytes);
  const word = n => emit(n & 255, (n >>> 8) & 255);
  const push = n => { emit(0x68); word(n); };
  const store = n => { emit(0xa3); word(n); };
  const handle = n => emit(0xff, 0x36, n, 0);
  const pointer = n => { emit(0x1e); push(n); };
  const call = (ordinal, expected) => {
    emit(0x9a);
    relocations.push([code.length, ordinal]);
    word(0xffff); word(0);
    if (expected !== undefined) {
      const slot = results.length;
      results.push(expected);
      store(0x320 + slot * 2);
      emit(0x8b, 0xc4); // mov ax,sp: every call must clean up exactly once.
      store(0x380 + slot * 2);
    }
  };
  if (peer) {
    pointer(0x100); pointer(0x140); push(77); pointer(0x180);
    call(127); // GetPrivateProfileInt: four DWORD Win32 bridge arguments.
    store(0x20);
    b.write('app\0', 0x1900);
    b.write('key\0', 0x1940);
    b.write('missing.ini\0', 0x1980);
  } else {
    if (startPeer) { pointer(0x1c0); push(1); call(166); }
    emit(0x8b, 0xc4); store(0x300);
    emit(0x8c, 0xd8); store(0x302); emit(0x8c, 0xd0); store(0x304);
    pointer(0x100); pointer(0x200); push(0); call(74, 'source');
    emit(0xa1, 0x20, 3); store(0);
    pointer(0x140); pointer(0x280); push(0x1000); call(74, 'destination');
    emit(0xa1, 0x22, 3); store(2);
    for (const count of [...Array(15).fill(16384), 1024]) {
      handle(0); pointer(0x1000); push(count); call(82, count);
      handle(2); pointer(0x1000); push(count); call(86, count);
    }
    handle(0); pointer(0x1000); push(16384); call(82, 0);
    handle(0); call(81, 0);
    handle(2); call(81, 0);
    emit(0x8c, 0xd8); store(0x306); emit(0x8c, 0xd0); store(0x308);
    b.write('C:\\MOTOSET\\uninst16.exe\0', 0x1900);
    b.write('C:\\WINDOWS\\uninst16.exe\0', 0x1940);
    b.write('CHILD.EXE\0', 0x19c0);
  }
  emit(0xc7, 6, 0xf0, 0, 0x0d, 0x60, 0xeb, 0xfe);
  assert(code.length < 4096);
  b.set(code, 0x200);
  b.writeUInt16LE(relocations.length, 0x1200);
  relocations.forEach(([at, ordinal], i) => {
    const p = 0x1202 + i * 8;
    b[p] = 3; b[p + 1] = 1;
    b.writeUInt16LE(at, p + 2);
    b.writeUInt16LE(2, p + 4); // KERNEL, imported by original ordinal.
    b.writeUInt16LE(ordinal, p + 6);
  });
  return { bytes: b, results };
}

async function probe(lazy, readonly, overlapPeer = false) {
  const mod = new WebAssembly.Module(fs.readFileSync(process.env.WINE_TEST_WASM ||
    __dirname + '/../build/wine-assembly.wasm'));
  const peerImage = image(true).bytes;
  const starts = [];
  let harness, child, readCalls = 0, overlap = null;
  const get = (e, address) => e.guest_read8(address) | (e.guest_read8(address + 1) << 8);
  harness = await bootRenderHarness({
    prebuiltModule: mod, fonts: 'none',
    extraHostOverrides: {
      process_ctl: () => -1,
      win16_stage_module: (name, id) => {
        new Uint8Array(harness.memory.buffer).set(peerImage, harness.exports.win16_dll_staging(id));
        return peerImage.length;
      },
      create_thread: (...args) => { starts.push(args); return 2; },
    },
    beforeInstantiate(ctx, host) {
      const read = host.fs_read_file;
      host.fs_read_file = (...args) => {
        const result = read(...args);
        if (overlapPeer && ++readCalls === 2) {
          // Deterministically schedule a real sibling NE at the boundary where
          // the browser owning CPU can overlap it. Preserve all host results,
          // counts and file data; the peer itself executes the colliding store.
          assert.equal(starts.length, 1);
          const stack = child.guest_stack_alloc(4096);
          child.guest_write32(stack + 4092, starts[0][1]);
          child.guest_write32(stack + 4088, 0);
          child.set_esp(stack + 4088);
          child.set_eip(starts[0][0]);
          const view = new DataView(harness.memory.buffer);
          const wa = harness.exports.guest_to_wasm(args[3]);
          const before = view.getUint32(wa, true);
          let data;
          for (let i = 0; i < 20; i++) {
            child.clear_yield(); child.run(1000);
            data = child.win16_seg_base_of(3);
            if (get(child, data + 0xf0) === 0x600d) break;
          }
          assert.equal(get(child, data + 0xf0), 0x600d, 'peer completes');
          overlap = { before, after: view.getUint32(wa, true),
            countAddress: args[3], peerResult: get(child, data + 0x20) };
          assert.equal(overlap.peerResult, 77, 'real public GetPrivateProfileInt');
        }
        return result;
      };
    },
  });
  const { exports: e, memory, hostCtx: { vfs } } = harness;
  if (overlapPeer) {
    for (const path of ['c:\\child.exe', 'c:\\windows\\child.exe'])
      vfs.files.set(path, { data: peerImage, attrs: 32 });
    child = (await WebAssembly.instantiate(mod, { host: harness.host })).exports;
    child.init_thread(1, 0, 0, 0, 0, 0, 0, 0);
  }
  const source = Uint8Array.from({ length: 246784 }, (_, i) => (i * 31 + (i >>> 8)) & 255);
  const src = 'c:\\motoset\\uninst16.exe', dst = 'c:\\windows\\uninst16.exe';
  vfs.ensureParentDirs(src); vfs.ensureParentDirs(dst);
  const attrs = readonly ? 33 : 32;
  if (lazy) vfs.setProviderFile(src, { provider: {
    size: source.length, readRange: async (o, n) => source.slice(o, o + n),
  }, attrs });
  else vfs.files.set(src, { data: source.slice(), attrs });
  const original = vfs.files.get(src), provider = original._provider;
  const program = image(false, overlapPeer);
  new Uint8Array(memory.buffer).set(program.bytes, e.get_staging());
  e.load_ne(program.bytes.length);
  const data = e.win16_seg_base_of(3), readWord = n => get(e, data + n);
  let fills = 0;
  const events = [];
  for (const name of ['readFile', 'writeFile']) {
    const operation = vfs[name];
    vfs[name] = function (...args) {
      const before = [...this.handles.values()].map(x => [x.path, x.pos]);
      const result = Reflect.apply(operation, this, args);
      events.push({ name, before,
        after: [...this.handles.values()].map(x => [x.path, x.pos]),
        ok: result.ok, count: result.bytesRead ?? result.bytesWritten });
      return result;
    };
  }
  for (let i = 0; i < 200 && readWord(0xf0) !== 0x600d; i++) {
    e.clear_yield(); e.run(1000);
    const pending = vfs.getPendingRead(1);
    if (pending) { await vfs.fillPendingRead(pending); fills++; }
  }
  if (overlapPeer) console.log('actual public peer overlap', overlap);
  assert.equal(readWord(0xf0), 0x600d);
  const initialSP = readWord(0x300);
  assert.equal(readWord(0x302), readWord(0x306), 'DS preserved');
  assert.equal(readWord(0x304), readWord(0x308), 'SS preserved');
  program.results.forEach((expected, i) => {
    assert.equal(readWord(0x380 + i * 2), initialSP, 'Pascal cleanup call ' + i);
    if (typeof expected === 'number')
      assert.equal(readWord(0x320 + i * 2), expected, 'exact count/status call ' + i);
  });
  assert.equal(readWord(0x320), readWord(0));
  assert.equal(readWord(0x322), readWord(2));
  assert(readWord(0) >= 5 && readWord(0) !== 0xffff);
  assert(readWord(2) >= 5 && readWord(2) !== 0xffff);
  assert.notEqual(readWord(0), readWord(2));
  assert.equal(vfs.files.get(src), original);
  assert.equal(original._provider, provider);
  assert.equal(original.attrs, attrs);
  if (lazy) assert.deepEqual(await provider.readRange(0, source.length), source);
  else assert.deepEqual(original.data, source);
  assert.deepEqual(vfs.files.get(dst).data, source);
  const handles = [...vfs.handles.values()];
  assert.equal(handles.length, 2);
  assert.notEqual(handles[0], handles[1]);
  assert.notEqual(handles[0].entry, handles[1].entry);
  assert.deepEqual(handles.map(x => x.pos), [source.length, source.length]);
  assert(handles.every(x => x.closed), 'both public closes retire their own handle');
  for (const event of events) {
    if (event.name === 'writeFile' && event.ok)
      assert.equal(event.before[0][1], event.after[0][1], 'source cursor independent of write');
    if (event.name === 'readFile')
      assert.equal(event.before[1][1], event.after[1][1], 'destination cursor independent of read');
  }
  if (overlapPeer) assert.equal(overlap.after, overlap.before, 'peer preserves completed count');
  console.log('PASS public NE full copy', { lazy, readonly, overlapPeer, fills, calls: program.results.length });
}

(async () => {
  for (const lazy of [false, true])
    for (const readonly of [false, true]) await probe(lazy, readonly);
  await probe(false, false, true);
  await probe(true, true, true);
})().catch(error => { console.error(error); process.exitCode = 1; });
