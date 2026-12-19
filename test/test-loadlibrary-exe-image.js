'use strict';
// Authored PE images, real production loader and x86 interpreter. No game inputs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const { createHostImports } = require(path.join(root, 'lib/host-imports'));
const loader = require(path.join(root, 'lib/dll-loader'));
const boot = require(path.join(root, 'lib/process-boot'));
function pe(dll, code, imports = false) {
  const b = Buffer.alloc(0x800), p = 0x80, o = p + 24, s = o + 0xe0;
  b.writeUInt16LE(0x5a4d, 0); b.writeUInt32LE(p, 0x3c);
  b.writeUInt32LE(0x4550, p); b.writeUInt16LE(0x14c, p + 4);
  b.writeUInt16LE(1, p + 6); b.writeUInt16LE(0xe0, p + 20);
  b.writeUInt16LE(dll ? 0x210e : 0x010e, p + 22);
  b.writeUInt16LE(0x10b, o); b.writeUInt32LE(0x1000, o + 16);
  b.writeUInt32LE(dll ? 0x10000000 : 0x400000, o + 28);
  b.writeUInt32LE(0x1000, o + 32); b.writeUInt32LE(0x200, o + 36);
  b.writeUInt32LE(0x2000, o + 56); b.writeUInt32LE(0x200, o + 60);
  b.writeUInt16LE(2, o + 68); b.writeUInt32LE(0x100000, o + 72);
  b.writeUInt32LE(16, o + 92);
  b.write('.text', s); b.writeUInt32LE(0x600, s + 8);
  b.writeUInt32LE(0x1000, s + 12); b.writeUInt32LE(0x600, s + 16);
  b.writeUInt32LE(0x200, s + 20); b.writeUInt32LE(0xe0000060, s + 36);
  Buffer.from(code).copy(b, 0x200);
  if (imports) {
    b.writeUInt32LE(0x1200, o + 104); b.writeUInt32LE(40, o + 108);
    b.writeUInt32LE(0x1300, 0x400); b.writeUInt32LE(0x1280, 0x40c);
    b.writeUInt32LE(0x1340, 0x410); b.writeUInt32LE(0x1380, 0x500);
    b.writeUInt32LE(0x1380, 0x540);
    b.write('absent-vendor.dll\0', 0x480); b.write('AuthoredMissingImport\0', 0x582);
  }
  return b;
}
(async () => {
  const module = await WebAssembly.compile(fs.readFileSync(process.env.WA_TEST_WASM || 'build/wine-assembly.wasm'));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const ctx = { getMemory: () => memory.buffer, resourceJson: { menus: {}, dialogs: {}, strings: {}, bitmaps: {} }, onExit() {} };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const e = (await WebAssembly.instantiate(module, imports)).exports; ctx.exports = e;
  const main = pe(false, [0xc3]); new Uint8Array(memory.buffer, e.get_staging(), main.length).set(main);
  boot.checkLoadPeEntry(e.load_pe(main.length));
  const saved = [e.get_eip(), e.get_esp(), e.get_eax(), e.get_ebx()];
  // Classification follows IMAGE_FILE_DLL, regardless of the filename suffix.
  const executable = pe(false, [0xeb, 0xfe], true);
  const mapped = loader.loadDll(e, memory.buffer, executable, 'C:\authored.dll');
  assert.equal(mapped.dllMain, 0, 'EXE entry must not be exposed as DllMain');
  assert.equal(e.guest_read32(mapped.loadAddr + 0x1340) >>> 0, 0x1380, 'EXE IAT stays unresolved');
  assert.equal(e.guest_read8(mapped.loadAddr + 0x1000), 0xeb, 'EXE section bytes remain mapped');
  const life = e.get_dll_lifecycle_table() + mapped.index * e.get_dll_lifecycle_stride();
  assert.equal(new DataView(memory.buffer).getUint32(life + 24, true), 0, 'no deferred EXE entry');
  loader.finishDllInitialization(e, memory.buffer, mapped, null);
  assert.equal(new DataView(memory.buffer).getUint32(life + 48, true), 0, 'mapping does not invent PROCESS_ATTACH');
  const walk = boot.loadLibraryDependencies(executable, 'authored.dll', new Set(), () => false);
  assert.deepEqual(walk.next(), { done: true, value: [] }, 'EXE cannot load static dependencies');
  loader.patchDllImports(e, memory.buffer, [{ name: 'authored.dll', bytes: executable }], [mapped]);
  assert.equal(e.guest_read32(mapped.loadAddr + 0x1340) >>> 0, 0x1380);
  assert.deepEqual([e.get_eip(), e.get_esp(), e.get_eax(), e.get_ebx()], saved, 'mapping preserves caller CPU');
  // A true DLL named .exe must still execute the actual initializer.
  const real = loader.loadDll(e, memory.buffer, pe(true, [0xb8, 1, 0, 0, 0, 0xc2, 12, 0]), 'C:\actual.exe');
  assert(real.dllMain);
  let outcome = loader.callDllMain(e, real.loadAddr, real.dllMain, null, { maxBlocks: 1 });
  assert.equal(outcome.completed, true); assert.equal(outcome.returnValue, 1);
  // A real, never-returning DLL remains incomplete under the unchanged bound.
  const loop = loader.loadDll(e, memory.buffer, pe(true, [0x43, 0xeb, 0xfd]), 'C:\loop.dll');
  const records = [];
  outcome = loader.callDllMain(e, loop.loadAddr, loop.dllMain, null, { maxBlocks: 1, traceSlice: r => records.push(r) });
  assert.equal(outcome.completed, false); assert.equal(outcome.halt, 1); assert.equal(outcome.yieldReason, 0);
  assert.equal(records.length, 65, 'existing 64 resume bound still rejects after 65 runs');
  assert.equal(records[64].ebx - records[0].ebx, 64, 'register progress survives each actual resume');
  assert(records.every(r => r.esp === records[0].esp && r.yieldReason === 0));
  for (let i = 1; i < records.length; i++)
    for (const name of Object.keys(records[i].start))
      assert.equal(records[i].start[name], records[i - 1][name], 'resume preserves ' + name);
  // A finite DLL requiring several slices returns on the same live stack.
  const finite = loader.loadDll(e, memory.buffer,
    pe(true, [0xb9, 7, 0, 0, 0, 0x49, 0x75, 0xfd, 0xb8, 1, 0, 0, 0, 0xc2, 12, 0]), 'C:\finite.dll');
  const finiteRecords = [];
  outcome = loader.callDllMain(e, finite.loadAddr, finite.dllMain, null,
    { maxBlocks: 1, traceSlice: r => finiteRecords.push(r) });
  assert.equal(outcome.completed, true); assert.equal(outcome.returnValue, 1);
  assert(finiteRecords.length > 1 && finiteRecords.length < 65);
  assert.equal(finiteRecords.at(-1).eip, 0);
  const untraced = loader.callDllMain(e, finite.loadAddr, finite.dllMain, null, { maxBlocks: 1 });
  assert.equal(untraced.completed, true, 'disabled tracing preserves ordinary initialization');
  assert.throws(() => loader.loadDll(e, memory.buffer, Buffer.alloc(80), 'C:\bad.exe'), /rejected image/);
  console.log('PASS executable image mapping, unchanged DLL initialization and bounded noncompletion');
})().catch(error => { console.error(error); process.exitCode = 1; });
