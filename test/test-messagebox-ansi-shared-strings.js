#!/usr/bin/env node
'use strict';
// Win98 guest display/message compatibility only. Authored x86 calls public
// exports with literal ANSI payloads; observe real dialogs and command responses.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  let observed, expectedBox, answered = 0, output;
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
          const ids = []; let slot = 0, button = 0, staticText = 0;
          while ((slot = e.wnd_next_child_slot(dlg, slot)) !== -1) {
            const h = e.wnd_slot_hwnd(slot++) >>> 0;
            if ((e.ctrl_get_class(h) | 0) === 3) staticText = h;
            if ((e.ctrl_get_class(h) | 0) === 1) { const id = e.ctrl_get_id(h); ids.push(id); if (id === dialog.response) button = h; }
          }
          assert(staticText, 'real static message child');
          assert.equal(e.send_message(staticText, 0x000e, 0, 0), expectedBox.text.length, 'retained static text length');
          assert.equal(e.send_message(staticText, 0x000d, 70000, output), expectedBox.text.length, 'retained static text copy');
          assert.deepEqual(bytes(output, expectedBox.text.length + 1), Buffer.from(expectedBox.text + '\0', 'latin1'), 'actual modal text after staging buffers freed');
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
    output = alloc(70000);
    const modes = process.argv.find(a => a.startsWith('--mode='))?.slice(7);
    assert(!modes || ['text', 'caption', 'both'].includes(modes));
    const struct = alloc(80), sharedStruct = sharedAlloc(80), decoy = sharedAlloc(91);
    put(decoy, Buffer.alloc(91, 0x93));
    const rows = [
      { type: 0x40, buttons: [1], response: 1 },
      { type: 1, buttons: [1, 2], response: 2 },
      { type: 2, buttons: [3, 4, 5], response: 4 },
      { type: 0x133, buttons: [6, 7, 2], response: 7 },
      { type: 4, buttons: [6, 7], response: 6 },
      { type: 5, buttons: [4, 2], response: 2 },
    ];
    function query(name, mode, alignment, row, options = {}) {
      const message = options.long ? ('a\n'.repeat(32768) + 'Z') : 'Guest body: caf\xe9\r\nSecond line!';
      const title = 'Guest caption \xa3';
      const blocks = [];
      function input(text, isShared, isNull) {
        if (isNull) return 0;
        const n = text.length + 1 + alignment + 32, p = isShared ? sharedAlloc(n) : alloc(n);
        const original = Buffer.alloc(n, 0xc7), offset = 32 + alignment;
        Buffer.from(text + '\0', 'latin1').copy(original, offset); put(p, original);
        blocks.push({ p, original }); return p + offset;
      }
      const text = input(message, mode === 'text' || mode === 'both', options.nullText);
      const caption = input(title, mode === 'caption' || mode === 'both', options.nullCaption);
      const parent = alignment % 2 ? owner : 0;
      const fields = [40, parent, 0xabcdef01, text, caption, row.type, 0, 0, 0, 0x409];
      const p = options.sharedStruct ? sharedStruct : struct, original = Buffer.alloc(80, 0xb9);
      fields.forEach((v, i) => original.writeUInt32LE(v >>> 0, 16 + alignment + i * 4)); put(p, original);
      expectedBox = { owner: parent, text: options.nullText ? '' : message, caption: options.nullCaption ? '' : title, type: row.type };
      observed = null; api('SetLastError', [0x13572468]);
      const args = name === 'MessageBoxIndirectA' ? [p + 16 + alignment] : [parent, text, caption, row.type, ...(name === 'MessageBoxExA' ? [0x411] : [])];
      console.log(JSON.stringify({ query: queries + 1, name, mode, alignment, type: row.type, options }));
      assert.equal(api(name, args, row), row.response, 'actual command response wins over host hook');
      assert.equal(api('GetLastError'), 0x13572468);
      assert.deepEqual(bytes(p, 80), original, 'full parameter allocation immutable');
      for (const { p, original } of blocks) assert.deepEqual(bytes(p, original.length), original, 'full string and guards immutable');
      assert.deepEqual(bytes(decoy, 91), Buffer.alloc(91, 0x93)); queries++;
    }
    for (const name of ['MessageBoxA', 'MessageBoxExA', 'MessageBoxIndirectA']) {
      for (const alignment of [0, 1, 2, 3]) for (const row of rows) query(name, 'linear', alignment, row);
      for (const options of [{ nullText: true }, { nullCaption: true }, { nullText: true, nullCaption: true }]) query(name, 'linear', 0, rows[0], options);
    }
    console.log('PASS 81 ordinary linear and NULL controls');
    for (const mode of modes ? [modes] : ['text', 'caption', 'both']) {
      for (const name of ['MessageBoxA', 'MessageBoxExA', 'MessageBoxIndirectA'])
        for (const alignment of [0, 1, 2, 3]) for (const row of rows)
          query(name, mode, alignment, row, { sharedStruct: name === 'MessageBoxIndirectA' && alignment % 2 === 1 });
      console.log('PASS actual HEAP_SHARED ' + mode);
    }
    query('MessageBoxIndirectA', modes || 'both', 3, rows[0], { long: true, sharedStruct: true });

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
