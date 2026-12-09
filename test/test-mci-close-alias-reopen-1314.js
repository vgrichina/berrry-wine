#!/usr/bin/env node
'use strict';
// Windows 98 emulator MCI alias lifetime compatibility.
// One in-memory PCM8 WAVE file, replaced after close: 125 ms then 250 ms.
// Existing MCI string contract: cch includes NUL; return is MCIERR, not count.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], entries = {};
  let dll = 0, winmm = 0, calls = 0, queries = 0, api, call;
  const vfs = hostCtx.vfs;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'authored PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    call = (entry, args) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
      assert(body.length <= 128);
      const codeExpected = Buffer.alloc(128, 0x9b); Buffer.from(body).copy(codeExpected); put(pc, codeExpected);
      const expected = Buffer.alloc(4096, 0x6d);
      put(stackBase, expected); expected.writeUInt32LE(0, 2048);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      e.guest_write32(stack, 0);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 64 && e.get_eip(); n++) {
        e.run(64);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
          const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(outcome && !outcome.terminal, 'DLL unload serviced');
        }
      }
      assert.equal(e.get_eip(), 0, 'finite compiled x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      assert.deepEqual(bytes(stackBase, 4096), expected, 'complete call stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0, 'no retained spans');
      assert.equal(e.guest_span_overflow_count(), 0, 'no span overflow');
      assert.deepEqual(bytes(pc, 128), codeExpected, 'entire compiled call allocation unchanged');
      calls++; return e.get_eax() >>> 0;
    };
    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('kernel32.dll')]); assert(dll);
    winmm = call(e.guest_read32(iat('LoadLibraryA')), [str('winmm.dll')]); assert(winmm);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')),
          [name.startsWith('mci') ? winmm : dll, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    };
    const file = vfs._resolvePath('lifetime1314.wav');
    assert(!vfs.files.has(file));
    const output = alloc(64), commandAt = alloc(128), unrelated = alloc(73);
    const decoy = Buffer.alloc(73, 0x37); put(unrelated, decoy);
    // PCM8 mono at 8000 Hz. One file record, replaced only after closing.
    const wave = Buffer.alloc(1044, 128);
    wave.write('RIFF', 0); wave.writeUInt32LE(1036, 4); wave.write('WAVEfmt ', 8);
    wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22);
    wave.writeUInt32LE(8000, 24); wave.writeUInt32LE(8000, 28);
    wave.writeUInt16LE(1, 32); wave.writeUInt16LE(8, 34);
    wave.write('data', 36); wave.writeUInt32LE(1000, 40);
    vfs.files.set(file, { data: wave, attrs: 0x20 });
    const command = (text, result = null) => {
      const input = Buffer.alloc(128, 0xb7); Buffer.from(text + '\0').copy(input); put(commandAt, input);
      const wanted = Buffer.alloc(64, 0xa5); put(output, wanted);
      if (result !== null) Buffer.from(result + '\0').copy(wanted, 16);
      const rc = api('mciSendStringA', commandAt, result === null ? 0 : output + 16,
        result === null ? 0 : 4, 0);
      assert.deepEqual(bytes(commandAt, 128), input, 'entire command allocation');
      assert.deepEqual(bytes(output, 64), wanted, 'entire output allocation including untouched tail');
      assert.deepEqual(bytes(unrelated, 73), decoy, 'unrelated allocation');
      console.log(JSON.stringify({ command: text, rc, devices: [...hostCtx._mci.devices.keys()],
        aliases: [...hostCtx._mci.aliases.entries()] }));
      assert.equal(rc, 0, text);
      if (result !== null) queries++;
    };
    const lookup = () => api('mciGetDeviceIDA', str('SCORE1314'));
    command('open lifetime1314.wav type waveaudio alias Score1314');
    const firstId = lookup(), first = hostCtx._mci.devices.get(firstId);
    assert(firstId && first && first.wave); assert.equal(first.wave.frames, 1000);
    command('status Score1314 length', '125');
    // Same MCI alias, different spelling. A failed close leaves the old owner live.
    const oldInput = Buffer.from(wave);
    command('close score1314');
    assert.equal(lookup(), 0, 'closed alias lookup');
    assert.equal(hostCtx._mci.devices.size, 0); assert.equal(hostCtx._mci.aliases.size, 0);
    assert.equal(first.timer, null); assert.equal(first.waveSource || null, null);
    assert.equal(first.state, 'stopped'); assert.deepEqual(wave, oldInput);
    const secondWave = Buffer.alloc(2044, 128); wave.copy(secondWave);
    secondWave.writeUInt32LE(2036, 4); secondWave.writeUInt32LE(2000, 40);
    vfs.files.get(file).data = secondWave;
    const secondInput = Buffer.from(secondWave);
    command('open lifetime1314.wav type waveaudio alias Score1314');
    const secondId = lookup(), second = hostCtx._mci.devices.get(secondId);
    assert(secondId && second); assert.notEqual(secondId, firstId); assert.notEqual(second, first);
    assert(!hostCtx._mci.devices.has(firstId), 'old owner absent');
    assert.equal(second.wave.frames, 2000); assert.equal(second.wave.rate, 8000);
    assert.equal(hostCtx._mci.devices.size, 1); assert.equal(hostCtx._mci.aliases.size, 1);
    command('status SCORE1314 length', '250');
    command('close sCoRe1314');
    assert.equal(lookup(), 0); assert.equal(hostCtx._mci.devices.size, 0); assert.equal(hostCtx._mci.aliases.size, 0);
    assert.equal(second.timer, null); assert.equal(second.waveSource || null, null);
    assert.deepEqual(secondWave, secondInput); assert.equal(queries, 2);
    console.log(JSON.stringify({ firstId, secondId, lengths: [125, 250], queries, calls }));
  } finally {
    const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
    // Public close of exact stored keys also cleans the intentionally failing baseline.
    if (api && hostCtx._mci) for (const alias of [...hostCtx._mci.aliases.keys()])
      clean(() => assert.equal(api('mciSendStringA', str('close ' + alias), 0, 0, 0), 0));
    if (hostCtx._mci) {
      clean(() => assert.equal(hostCtx._mci.devices.size, 0));
      clean(() => assert.equal(hostCtx._mci.aliases.size, 0));
    }
    vfs.files.delete(vfs._resolvePath('lifetime1314.wav'));
    if (winmm) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [winmm]), 1));
    if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    vfs.closeAllDiskHandles(); if (hostCtx.stopAudio) hostCtx.stopAudio();
    assert.deepEqual(errors, [], 'all cleanup operations succeeded');
    assert.equal(e.guest_span_cursor_bytes(), 0);
    console.log('cleanup PASS public MCI close, maps, file, DLLs, guest allocations, spans');
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
