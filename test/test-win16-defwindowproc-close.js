'use strict';

// Whole production module, authored NE and ordinary far USER imports.
// WM_CLOSE defaults to DestroyWindow; destruction must call the far procedures
// before retiring their HWNDs. Only the application's WM_DESTROY posts quit.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {modalImage} = require('./helpers/ne-modal-destroy-image');

function closeImage({postQuit, direct}) {
  const {b} = modalImage();
  b.fill(0, 0x200, 0x1800);
  const c = [], labels = {}, refs = [], relocs = [];
  const emit = (...v) => c.push(...v);
  const word = v => emit(v & 255, v >>> 8 & 255);
  const push = v => { emit(0x68); word(v); };
  const store = (o, v) => { emit(0xc7, 0x06); word(o); word(v); };
  const save = o => { emit(0xa3); word(o); };
  const mempush = o => { emit(0xff, 0x36); word(o); };
  const label = n => { assert.equal(labels[n], undefined); labels[n] = c.length; };
  const address = n => { emit(0xb8); refs.push({at:c.length, n}); word(0); };
  const jump = (op, n) => {
    if (op !== 0xeb) emit(op ^ 1, 3);
    emit(0xe9); refs.push({at:c.length, n, relative:true}); word(0);
  };
  const api = ordinal => {
    emit(0x9a); relocs.push({at:c.length, ordinal}); word(0xffff); word(0);
  };
  // Class owns a real far procedure. hInstance is the loader's entry DI.
  emit(0x89, 0x3e, 0, 0); address('window'); save(0x82);
  emit(0x8c, 0xc8); save(0x84); emit(0xa1, 0, 0); save(0x8a);
  store(0x96, 0xc0); emit(0x8c, 0xd8); save(0x98);
  emit(0x1e); push(0x80); api(57); save(2);
  function create(out, parent) {
    emit(0x1e); push(0xc0); push(0); push(0);
    push(parent ? 0x4000 : 0x8000); push(0);
    push(0); push(0); push(40); push(30);
    if (parent) mempush(parent); else push(0);
    push(0); mempush(0); push(0); push(0); api(41); save(out);
  }
  create(4, 0); create(6, 4);
  if (postQuit) create(8, 0);
  // Non-close forwarding is a negative control and leaves all HWNDs live.
  mempush(4); push(0); push(0); push(0); push(0); api(107); save(0x3a);
  mempush(4); api(47); save(0x3c);
  emit(0x8b, 0xc4); save(0x30);
  emit(0xbb, 0x5a, 0x5a, 0xbe, 0x6b, 0x6b, 0xbf, 0x7c, 0x7c);
  mempush(4); push(0x10); push(0); push(0); push(0);
  api(direct ? 107 : 111); save(0x32); emit(0x89, 0x16); word(0x34);
  emit(0x8b, 0xc4); save(0x36);
  // Query immediately after the synchronous call, before pumping anything.
  mempush(4); api(47); save(0x38);
  mempush(6); api(47); save(0x3e);
  mempush(8); api(47); save(0x40);
  // With no windows left, NULL PostMessage still targets this task's queue.
  // Use a real posted message rather than relying on idle-pump behavior.
  if (!postQuit) {
    push(0); push(0x402); push(0x1234); push(0x5678); push(0x9abc);
    api(110); save(0x44);
  }
  // GetMessage consumes either the application's quit or its filtered post.
  emit(0x1e); push(0x100); push(0); push(postQuit ? 0 : 0x402);
  push(postQuit ? 0 : 0x402); api(108); save(0x42);
  store(0x7e, 0x600d); label('done'); jump(0xeb, 'done');

  label('window');
  emit(0x55, 0x8b, 0xec, 0x53, 0x56, 0x57, 0x06);
  // Window messages are HWND at BP+14, msg at +12, WP at +10, LP at +6.
  emit(0x83, 0x7e, 12, 2); jump(0x75, 'notDestroy');
  emit(0xff, 0x06, 0x20, 0);
  // The receiving window is still valid during its destruction callback.
  emit(0xff, 0x76, 14); api(47); emit(0x01, 0x06, 0x24, 0);
  // A nested synchronous far call must return into this exact callback.
  emit(0xff, 0x76, 14); push(0x401); push(0); push(0); push(0); api(111);
  emit(0x8b, 0x46, 14, 0x3b, 0x06, 4, 0); jump(0x75, 'returnZero');
  if (postQuit) { push(0); api(6); }
  jump(0xeb, 'returnZero');
  label('notDestroy'); emit(0x81, 0x7e, 12, 0x82, 0); jump(0x75, 'notNcDestroy');
  emit(0xff, 0x06, 0x22, 0); jump(0xeb, 'returnZero');
  label('notNcDestroy'); emit(0x81, 0x7e, 12, 1, 4); jump(0x75, 'notNested');
  emit(0xff, 0x06, 0x26, 0); jump(0xeb, 'returnZero');
  label('notNested'); emit(0x83, 0x7e, 12, 0x10); jump(0x75, 'notClose');
  // Forward the application's ordinary close to USER.107, as Castle does.
  emit(0xff, 0x76, 14, 0xff, 0x76, 12, 0xff, 0x76, 10,
    0xff, 0x76, 8, 0xff, 0x76, 6); api(107); jump(0xeb, 'restore');
  label('notClose'); emit(0xb8, 1, 0, 0x33, 0xd2); jump(0xeb, 'restore');
  label('returnZero'); emit(0x33, 0xc0, 0x33, 0xd2);
  label('restore'); emit(0x07, 0x5f, 0x5e, 0x5b, 0xc9, 0xca, 10, 0);
  for (const r of refs) {
    assert.notEqual(labels[r.n], undefined);
    const v = r.relative ? labels[r.n] - r.at - 2 : labels[r.n];
    c[r.at] = v & 255; c[r.at + 1] = v >>> 8 & 255;
  }
  assert(c.length < 0x1000); b.set(c, 0x200); b.writeUInt16LE(relocs.length, 0x1200);
  relocs.forEach((r, i) => {
    const p = 0x1202 + i * 8; b[p] = 3; b[p + 1] = 1;
    b.writeUInt16LE(r.at, p + 2); b.writeUInt16LE(1, p + 4);
    b.writeUInt16LE(r.ordinal, p + 6);
  });
  b.write('DefaultClose\0', 0x1800 + 0xc0, 'ascii');
  return b;
}

(async () => {
  const file = process.env.WINE_TEST_WASM || path.join(__dirname, '../build/wine-assembly.wasm');
  const bytes = fs.readFileSync(file), module = new WebAssembly.Module(bytes);
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  for (const direct of [true, false]) for (const postQuit of [false, true]) {
    const {exports:e, memory} = await bootRenderHarness({fonts:'none', prebuiltModule:module});
    const b = closeImage({direct, postQuit});
    new Uint8Array(memory.buffer).set(b, e.get_staging()); assert(e.load_ne(b.length));
    const data = e.win16_seg_base_of(3);
    const get = o => e.guest_read8(data + o) | e.guest_read8(data + o + 1) << 8;
    for (let i = 0; i < 80 && get(0x7e) !== 0x600d; i++) { e.clear_yield(); e.run(300); }
    console.log(JSON.stringify({direct, postQuit, words:Array.from({length:36}, (_, i) => get(2*i))}));
    assert.equal(get(0x7e), 0x600d, 'real far caller returns and GetMessage completes');
    assert(get(2) && get(4) && get(6), 'real registered root and child');
    if (postQuit) assert(get(8), 'real unrelated window');
    assert.equal(get(0x20), 2, 'WM_DESTROY runs synchronously for root and child');
    assert.equal(get(0x22), 2, 'WM_NCDESTROY runs synchronously for root and child');
    assert.equal(get(0x24), 2, 'each receiver remains valid during WM_DESTROY');
    assert.equal(get(0x26), 2, 'nested far calls complete during destruction');
    assert.equal(get(0x3a), 0, 'WM_NULL retains native default zero result');
    assert.equal(get(0x3c), 1, 'non-close leaves root alive');
    assert.equal(get(0x38), 0, 'root retired before caller resumes');
    assert.equal(get(0x3e), 0, 'child retired before caller resumes');
    assert.equal(get(0x40), postQuit ? 1 : 0, 'unrelated window survives when present');
    assert.deepEqual([get(0x32), get(0x34)], [0, 0], 'DefWindowProc close returns LONG zero');
    assert.equal(get(0x30), get(0x36), 'ten Pascal argument bytes and FAR return removed');
    assert.deepEqual([e.get_ebx() & 65535, e.get_esi() & 65535, e.get_edi() & 65535],
      [0x5a5a, 0x6b6b, 0x7c7c], 'nonvolatile registers survive nested callbacks');
    assert.equal(get(0x42), postQuit ? 0 : 1, 'only guest PostQuitMessage ends GetMessage');
    if (postQuit) assert.equal(get(0x102), 0x12, 'own queue receives WM_QUIT');
    else {
      assert.equal(get(0x44), 1, 'NULL PostMessage succeeds after last window retires');
      assert.deepEqual([get(0x100), get(0x102), get(0x104), get(0x106), get(0x108)],
        [0, 0x402, 0x1234, 0x9abc, 0x5678], 'own task consumes the real posted message');
      assert.equal(e.get_quit_flag(), 0, 'last-window destruction never invents quit');
    }
    assert.equal(e.get_current_thread_id(), 1, 'callbacks and message pump stay on owning task');
  }
  console.log('PASS Win16 DefWindowProc WM_CLOSE far destruction, queue quit and Pascal ABI');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
