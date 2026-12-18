'use strict';
// Authored PE only. Public lookup and a guest-style EAT walk must identify
// the same executable DSOUND entry, across imports and thread instances.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHostImports} = require('../lib/host-imports');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');

const exportsByName = [
  ['DirectSoundCreate', 1], ['DirectSoundCreate8', 11], ['DirectSoundEnumerateA', 2],
];
function fixture(ordinal, stripped, dynamic) {
  const b = makeFixture(), raw = rva => rva - 4096 + 512;
  if (dynamic) return b;
  const desc = raw(0x1814);
  b.writeUInt32LE(stripped ? 0 : 0x1c00, desc);
  b.writeUInt32LE(0x1b80, desc + 12); b.writeUInt32LE(0x1c00, desc + 16);
  b.write('DSOUND.dll\0', raw(0x1b80));
  b.writeUInt32LE(60, 0x98 + 108);
  exportsByName.forEach(([name, ord], i) => {
    b.writeUInt32LE(ordinal ? 0x80000000 + ord : 0x1d00 + i * 32, raw(0x1c00 + i * 4));
    b.write(name + '\0', raw(0x1d02 + i * 32));
  });
  return b;
}

async function main() {
  const module = await WebAssembly.compile(fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm'));
  const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true});
  const bytes = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
  const instance = () => {
    const ctx = {getMemory:() => memory.buffer, onExit() {}};
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const e = new WebAssembly.Instance(module, imports).exports; ctx.exports = e; return e;
  };
  const e = instance(), wa = p => e.guest_to_wasm(p) >>> 0;
  const read = p => dv.getUint32(wa(p), true);
  const string = p => {
    let s = ''; for (let n = 0; n < 128; n++) { const b = e.guest_read8(p + n); if (!b) return s; s += String.fromCharCode(b); }
    throw Error('bounded PE string');
  };
  let scratch, stack, walker;
  const put = text => {bytes.set(Buffer.from(text + '\0'), wa(scratch)); return scratch;};
  const call = (cpu, address, args = []) => {
    const saved = {ebx:0x12345678, ebp:0x23456789, esi:0x3456789a, edi:0x456789ab};
    for (const [r,v] of Object.entries(saved)) cpu['set_' + r](v);
    bytes.fill(0x6d, wa(stack), wa(stack) + 128);
    cpu.clear_yield(); cpu.set_esp(stack + 496);
    cpu.call_func(address, ...args, ...Array(4 - args.length).fill(0));
    const before = cpu.get_esp() >>> 0;
    for (let n = 0; n < 1000 && cpu.get_eip(); n++) cpu.run(128);
    assert.equal(cpu.get_eip(), 0, 'bounded ordinary dispatch');
    assert.equal(cpu.get_yield_reason(), 0, 'no loader park');
    assert.equal(cpu.get_esp() >>> 0, before + (args.length + 1) * 4, 'stdcall cleanup');
    for (const [r,v] of Object.entries(saved)) assert.equal(cpu['get_' + r]() >>> 0, v, r + ' preserved');
    assert(bytes.subarray(wa(stack), wa(stack) + 128).every(b => b === 0x6d), 'stack guard preserved');
    return cpu.get_eax() >>> 0;
  };
  const api = (cpu, name, args) => call(cpu, read(iat(name)), args);

  const cases = [{dynamic:true, ordinal:false, stripped:false}];
  for (const ordinal of [false,true]) for (const stripped of [false,true]) cases.push({dynamic:false, ordinal, stripped});
  for (const {dynamic, ordinal, stripped} of cases) {
    const image = fixture(ordinal, stripped, dynamic); bytes.set(image, e.get_staging());
    assert(e.load_pe(image.length) >= 0, 'authored imports load');
    e.init_dx_com_thunks();
    scratch = e.guest_alloc(256) >>> 0; stack = e.guest_alloc(512) >>> 0;
    walker = e.guest_alloc(64) >>> 0;
    // Authored x86 walks module+e_lfanew, the export directory, ordinal base
    // and EAT, then returns the entry VA. It uses no emulator lookup helper.
    bytes.set(Buffer.from('8b5424048b423c01d08b407801d08b4c24082b48108b401c01d08b048801d0c20800','hex'), wa(walker));
    e.invalidate_code_range(walker, 64);
    const h = api(e, 'GetModuleHandleA', [put('dsound.dll')]); assert(h);
    const pe = h + read(h + 60), expRva = read(pe + 120), size = read(pe + 80);
    assert(expRva > 0, 'native DSOUND has a PE export directory');
    assert.equal(read(pe), 0x4550); assert.equal(read(pe + 52), h);
    assert.equal(size, 8192); assert.equal(dv.getUint16(wa(pe + 6), true), 1);
    const exp = h + expRva, base = read(exp + 16), count = read(exp + 20);
    const eat = h + read(exp + 28), names = h + read(exp + 32), ords = h + read(exp + 36);
    assert.equal(base, 1); assert.equal(count, 11); assert.equal(read(exp + 24), 3);
    assert.equal(string(h + read(exp + 12)), 'DSOUND.DLL');
    const directory = Buffer.from(bytes.subarray(wa(h + expRva), wa(h + expRva) + read(pe + 124)));
    const tables = new Map();
    for (let n = 0; n < 3; n++) {
      const name = string(h + read(names + n * 4));
      const index = dv.getUint16(wa(ords + n * 2), true);
      tables.set(name, {ordinal:base + index, address:h + read(eat + index * 4)});
    }
    assert.deepEqual([...tables.keys()], exportsByName.map(([name]) => name), 'sorted names');
    for (const [name, ord] of exportsByName) {
      const entry = tables.get(name); assert.equal(entry.ordinal, ord);
      assert(entry.address >= h + expRva + read(pe + 124) && entry.address < h + size, 'code outside forwarder span');
      assert.equal(e.guest_read8(entry.address), 0xe9, 'executable JMP entry');
      assert.equal(api(e, 'GetProcAddress', [h, put(name)]), entry.address, 'name = PE walk');
      assert.equal(api(e, 'GetProcAddress', [h, ord]), entry.address, 'ordinal = PE walk');
      assert.equal(call(e, walker, [h, ord]), entry.address, 'actual guest x86 PE walk');
      if (!dynamic) assert.equal(read(0x401c00 + exportsByName.findIndex(([n]) => n === name) * 4), entry.address, 'IAT = PE walk');
      assert.equal(api(e, 'GetProcAddress', [h, put(name)]), entry.address, 'stable repeated lookup');
    }
    for (const absent of [0,3,4,10,12,65535]) {
      assert.equal(api(e, 'GetProcAddress', [h, absent]), 0, 'ordinal hole/bound');
      assert.equal(api(e, 'GetLastError', []), 127);
    }
    for (const absent of ['MissingExport','GetLastError','directsoundcreate']) {
      assert.equal(api(e, 'GetProcAddress', [h, put(absent)]), 0, 'module ownership/case/missing name');
      assert.equal(api(e, 'GetLastError', []), 127);
    }
    for (const name of ['DirectSoundCreate','DirectSoundCreate8']) {
      const out = e.guest_alloc(4) >>> 0;
      assert.equal(call(e, tables.get(name).address, [0,out,0]), 0, 'real handler creates interface');
      assert(read(out) && read(read(out)), 'real DirectSound interface and vtable');
    }
    assert.equal(api(e, 'LoadLibraryA', [put('dsound.dll')]), h);
    assert.equal(api(e, 'GetModuleHandleA', [put('dsound.dll')]), h, 'native identity persists');
    const child = instance();
    child.init_thread(1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva());
    assert.equal(api(child, 'GetModuleHandleA', [put('DSOUND.dll')]), h, 'shared module identity');
    for (const [name, ord] of exportsByName) {
      assert.equal(api(child, 'GetProcAddress', [h, ord]), tables.get(name).address, 'child ordinal identity');
      assert.equal(api(child, 'GetProcAddress', [h, put(name)]), tables.get(name).address, 'child named identity');
      assert.equal(call(child, walker, [h, ord]), tables.get(name).address, 'child x86 PE walk');
    }
    assert.equal(call(child, tables.get('DirectSoundCreate8').address, [0,0,0]), 0x80070057, 'child executable entry validates output');
    assert.deepEqual(Buffer.from(bytes.subarray(wa(h + expRva), wa(h + expRva) + read(pe + 124))), directory, 'lookup leaves PE metadata unchanged');
    console.log('PASS DSOUND native PE/name/ordinal/IAT/context', {dynamic, ordinal, stripped});
  }
}
main().catch(e => {console.error(e); process.exitCode = 1;});
