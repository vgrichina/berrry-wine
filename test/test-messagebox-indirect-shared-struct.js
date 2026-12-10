#!/usr/bin/env node
'use strict';
// Win98 guest display/message compatibility only. Authored x86 calls public
// exports; ordinary strings isolate the authority of MSGBOXPARAMSA itself.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  let observed, expectedBox, answered = 0;
  const harness = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
    extraHostOverrides: { message_box(owner, text, caption, type) {
      const read = p => { const b = new Uint8Array(harness.memory.buffer); let s = ''; for (; b[p]; p++) s += String.fromCharCode(b[p]); return s; };
      observed = { owner: owner >>> 0, text: read(text), caption: read(caption), type: type >>> 0 };
      return 99; // The actual dialog response, not this host log result, must win.
    } } });
  const { exports: e, memory, renderer, hostCtx } = harness;
  const ordinary = [], shared = [], entries = {};
  let dll = 0, heap = 0, owner = 0, calls = 0, queries = 0, api, call;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); ordinary.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
    const stackBase = alloc(8192), stack = stackBase + 4096, pc = alloc(128);
    call = (entry, args, dialog = null) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3); put(pc, body);
      put(stackBase, Buffer.alloc(8192, 0x6d)); e.guest_write32(stack, 0);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      let dismissed = false;
      for (let n = 0; n < 4096 && e.get_eip(); n++) {
        e.run(1);
        if (e.get_yield_reason() === 5) {
          const r = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(r && !r.terminal);
        } else if (e.modal_dialog_hwnd()) {
          assert(dialog && !dismissed, 'only expected modal dialog');
          assert.equal(e.guest_span_cursor_bytes(), 0, 'no span held across dialog yield');
          const dlg = e.modal_dialog_hwnd() >>> 0;
          assert.deepEqual(observed, expectedBox, 'literal host arguments');
          assert.equal(e.wnd_get_owner(dlg) >>> 0, expectedBox.owner, 'dialog owner');
          assert.equal(renderer.windows[dlg].title, expectedBox.caption, 'retained dialog caption');
          const ids = []; let slot = 0, button = 0;
          while ((slot = e.wnd_next_child_slot(dlg, slot)) !== -1) {
            const h = e.wnd_slot_hwnd(slot++) >>> 0;
            if ((e.ctrl_get_class(h) | 0) === 1) { const id = e.ctrl_get_id(h); ids.push(id); if (id === dialog.response) button = h; }
          }
          assert.deepEqual(ids, dialog.buttons, 'literal dialog buttons'); assert(button, 'actual response button exists');
          // Same notification as a native button: complete through the dialog WndProc.
          e.send_message(dlg, 0x111, dialog.response, button);
          assert.equal(e.modal_dialog_hwnd(), 0, 'dialog command completed modal');
          dismissed = true; answered++; e.clear_yield();
        } else if (e.get_yield_reason()) e.clear_yield();
      }
      assert.equal(e.get_eip(), 0, 'finite public x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall stack cleanup');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.deepEqual(bytes(stackBase, 256), Buffer.alloc(256, 0x6d), 'lower stack guard');
      assert.deepEqual(bytes(stack + 4, 4092), Buffer.alloc(4092, 0x6d), 'upper stack guard');
      assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
      if (dialog) assert(dismissed); calls++; return e.get_eax() >>> 0;
    };
    const kernel = call(e.guest_read32(iat('GetModuleHandleA')), [str('kernel32.dll')]); assert(kernel);
    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('user32.dll')]); assert(dll);
    api = (name, args = [], dialog = null) => {
      if (!entries[name]) entries[name] = call(e.guest_read32(iat('GetProcAddress')),
        [/^(Heap|SetLastError|GetLastError)/.test(name) ? kernel : dll, str(name)]);
      assert(entries[name], name + ' public export'); return call(entries[name], args, dialog);
    };
    heap = api('HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    const sharedAlloc = n => { const p = api('HeapAlloc', [heap, 8, n]); assert(p >= 0x80000000 && p < 0x81000000);
      shared.push(p); assert.equal(api('HeapSize', [heap, 0, p]), n); assert.equal(api('HeapValidate', [heap, 0, p]), 1); return p; };
    owner = api('CreateWindowExA', [0, str('STATIC'), str('owner'), 0x80000000, 1, 2, 200, 100, 0, 0, 0x400000, 0]); assert(owner);
    const text = str('Ordinary guest message body'), caption = str('Literal caption');
    const textBytes = bytes(text, 28), captionBytes = bytes(caption, 16);
    const linear = alloc(83), authority = sharedAlloc(83), unrelated = sharedAlloc(71);
    put(unrelated, Buffer.alloc(71, 0xa7));
    const rows = [
      { type: 0, buttons: [1], response: 1, owner: 0 },
      { type: 1, buttons: [1, 2], response: 2, owner },
      { type: 2, buttons: [3, 4, 5], response: 4, owner: 0 },
      { type: 3, buttons: [6, 7, 2], response: 7, owner },
      { type: 4, buttons: [6, 7], response: 6, owner: 0 },
      { type: 5, buttons: [4, 2], response: 2, owner },
      { type: 0x134, buttons: [6, 7], response: 7, owner },
      { type: 0x40, buttons: [1], response: 1, owner: 0 },
    ];
    api('SetLastError', [0x13572468]); observed = null;
    assert.equal(api('MessageBoxIndirectA', [0]), 0); assert.equal(observed, null);
    assert.equal(api('GetLastError'), 0x13572468); queries++;
    for (const p of [linear, authority]) {
      for (const offset of [16, 17, 18, 19, 43]) for (const [i, row] of rows.entries()) {
        const original = Buffer.alloc(83, 0xcd);
        // cbSize/instance/icon/context/callback/language stay intentionally ignored.
        const fields = [i % 2 ? 0 : 40, row.owner, 0xfedcba98, text, caption, row.type, 0xabcdef01, 0x87654321, 0x76543210, 0x409];
        fields.forEach((v, j) => original.writeUInt32LE(v >>> 0, offset + j * 4)); put(p, original);
        expectedBox = { owner: row.owner, text: 'Ordinary guest message body', caption: 'Literal caption', type: row.type };
        observed = null; api('SetLastError', [0x13572468]);
        console.log(JSON.stringify({ query: queries + 1, shared: p === authority, offset, type: row.type }));
        assert.equal(api('MessageBoxIndirectA', [p + offset], row), row.response, 'literal button result, not host hook result');
        assert.equal(api('GetLastError'), 0x13572468, 'LastError preserved');
        assert.deepEqual(bytes(p, 83), original, 'entire struct allocation and guards immutable');
        assert.deepEqual(bytes(unrelated, 71), Buffer.alloc(71, 0xa7));
        assert.deepEqual(bytes(text, 28), textBytes); assert.deepEqual(bytes(caption, 16), captionBytes);
        queries++;
      }
      console.log('PASS ' + (p === linear ? '40 linear literal controls' : '40 allocated HEAP_SHARED struct cases'));
    }
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(String(error.stack || error)); } };
      if (e.modal_dialog_hwnd()) clean(() => { e.send_message(e.modal_dialog_hwnd(), 0x111, 2, 0); e.clear_yield(); e.run(64); });
      if (owner) clean(() => assert.equal(api('DestroyWindow', [owner]), 1));
      for (const p of shared.reverse()) clean(() => assert.equal(api('HeapFree', [heap, 0, p]), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', [heap]), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of ordinary.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'cleanup'); assert.equal(e.guest_span_cursor_bytes(), 0);
      console.log('cleanup PASS shared allocations/heap/owner/DLL/guest allocations');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, queries, calls, answered, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
