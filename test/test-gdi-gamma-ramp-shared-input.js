#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Guest Win98 memory/display API compatibility only; no real-system access.
// Public x86 calls, actual HEAP_SHARED allocation, independent literal oracle.
// The output test deliberately uses a linear setter; this tests shared input.
const RAMP_BYTES = 1536, GUARD = 32, TOTAL = RAMP_BYTES + GUARD * 2 + 3;
const CHANNEL_WORDS = [
  // Red: independent literal WORD oracle.
  [
    0, 273, 530, 787, 1044, 1301, 1558, 1815, 2072, 2329, 2586, 2843, 3100, 3357, 3614, 3871,
    4128, 4385, 4642, 4899, 5156, 5413, 5670, 5927, 6184, 6441, 6698, 6955, 7212, 7469, 7726, 7983,
    8240, 8497, 8754, 9011, 9268, 9525, 9782, 10039, 10296, 10553, 10810, 11067, 11324, 11581, 11838, 12095,
    12352, 12609, 12866, 13123, 13380, 13637, 13894, 14151, 14408, 14665, 14922, 15179, 15436, 15693, 15950, 16207,
    16464, 16721, 16978, 17235, 17492, 17749, 18006, 18263, 18520, 18777, 19034, 19291, 19548, 19805, 20062, 20319,
    20576, 20833, 21090, 21347, 21604, 21861, 22118, 22375, 22632, 22889, 23146, 23403, 23660, 23917, 24174, 24431,
    24688, 24945, 25202, 25459, 25716, 25973, 26230, 26487, 26744, 27001, 27258, 27515, 27772, 28029, 28286, 28543,
    28800, 29057, 29314, 29571, 29828, 30085, 30342, 30599, 30856, 31113, 31370, 31627, 31884, 32141, 32398, 32655,
    32912, 33169, 33426, 33683, 33940, 34197, 34454, 34711, 34968, 35225, 35482, 35739, 35996, 36253, 36510, 36767,
    37024, 37281, 37538, 37795, 38052, 38309, 38566, 38823, 39080, 39337, 39594, 39851, 40108, 40365, 40622, 40879,
    41136, 41393, 41650, 41907, 42164, 42421, 42678, 42935, 43192, 43449, 43706, 43963, 44220, 44477, 44734, 44991,
    45248, 45505, 45762, 46019, 46276, 46533, 46790, 47047, 47304, 47561, 47818, 48075, 48332, 48589, 48846, 49103,
    49360, 49617, 49874, 50131, 50388, 50645, 50902, 51159, 51416, 51673, 51930, 52187, 52444, 52701, 52958, 53215,
    53472, 53729, 53986, 54243, 54500, 54757, 55014, 55271, 55528, 55785, 56042, 56299, 56556, 56813, 57070, 57327,
    57584, 57841, 58098, 58355, 58612, 58869, 59126, 59383, 59640, 59897, 60154, 60411, 60668, 60925, 61182, 61439,
    61696, 61953, 62210, 62467, 62724, 62981, 63238, 63495, 63752, 64009, 64266, 64523, 64780, 65037, 65294, 65535,
  ],
  // Green: independent literal WORD oracle.
  [
    0, 241, 498, 755, 1012, 1269, 1526, 1783, 2040, 2297, 2554, 2811, 3068, 3325, 3582, 3839,
    4096, 4353, 4610, 4867, 5124, 5381, 5638, 5895, 6152, 6409, 6666, 6923, 7180, 7437, 7694, 7951,
    8208, 8465, 8722, 8979, 9236, 9493, 9750, 10007, 10264, 10521, 10778, 11035, 11292, 11549, 11806, 12063,
    12320, 12577, 12834, 13091, 13348, 13605, 13862, 14119, 14376, 14633, 14890, 15147, 15404, 15661, 15918, 16175,
    16432, 16689, 16946, 17203, 17460, 17717, 17974, 18231, 18488, 18745, 19002, 19259, 19516, 19773, 20030, 20287,
    20544, 20801, 21058, 21315, 21572, 21829, 22086, 22343, 22600, 22857, 23114, 23371, 23628, 23885, 24142, 24399,
    24656, 24913, 25170, 25427, 25684, 25941, 26198, 26455, 26712, 26969, 27226, 27483, 27740, 27997, 28254, 28511,
    28768, 29025, 29282, 29539, 29796, 30053, 30310, 30567, 30824, 31081, 31338, 31595, 31852, 32109, 32366, 32623,
    32880, 33137, 33394, 33651, 33908, 34165, 34422, 34679, 34936, 35193, 35450, 35707, 35964, 36221, 36478, 36735,
    36992, 37249, 37506, 37763, 38020, 38277, 38534, 38791, 39048, 39305, 39562, 39819, 40076, 40333, 40590, 40847,
    41104, 41361, 41618, 41875, 42132, 42389, 42646, 42903, 43160, 43417, 43674, 43931, 44188, 44445, 44702, 44959,
    45216, 45473, 45730, 45987, 46244, 46501, 46758, 47015, 47272, 47529, 47786, 48043, 48300, 48557, 48814, 49071,
    49328, 49585, 49842, 50099, 50356, 50613, 50870, 51127, 51384, 51641, 51898, 52155, 52412, 52669, 52926, 53183,
    53440, 53697, 53954, 54211, 54468, 54725, 54982, 55239, 55496, 55753, 56010, 56267, 56524, 56781, 57038, 57295,
    57552, 57809, 58066, 58323, 58580, 58837, 59094, 59351, 59608, 59865, 60122, 60379, 60636, 60893, 61150, 61407,
    61664, 61921, 62178, 62435, 62692, 62949, 63206, 63463, 63720, 63977, 64234, 64491, 64748, 65005, 65262, 65535,
  ],
  // Blue: independent literal WORD oracle.
  [
    0, 257, 522, 763, 1028, 1293, 1534, 1799, 2064, 2305, 2570, 2835, 3076, 3341, 3606, 3847,
    4112, 4377, 4618, 4883, 5148, 5389, 5654, 5919, 6160, 6425, 6690, 6931, 7196, 7461, 7702, 7967,
    8232, 8473, 8738, 9003, 9244, 9509, 9774, 10015, 10280, 10545, 10786, 11051, 11316, 11557, 11822, 12087,
    12328, 12593, 12858, 13099, 13364, 13629, 13870, 14135, 14400, 14641, 14906, 15171, 15412, 15677, 15942, 16183,
    16448, 16713, 16954, 17219, 17484, 17725, 17990, 18255, 18496, 18761, 19026, 19267, 19532, 19797, 20038, 20303,
    20568, 20809, 21074, 21339, 21580, 21845, 22110, 22351, 22616, 22881, 23122, 23387, 23652, 23893, 24158, 24423,
    24664, 24929, 25194, 25435, 25700, 25965, 26206, 26471, 26736, 26977, 27242, 27507, 27748, 28013, 28278, 28519,
    28784, 29049, 29290, 29555, 29820, 30061, 30326, 30591, 30832, 31097, 31362, 31603, 31868, 32133, 32374, 32639,
    32904, 33145, 33410, 33675, 33916, 34181, 34446, 34687, 34952, 35217, 35458, 35723, 35988, 36229, 36494, 36759,
    37000, 37265, 37530, 37771, 38036, 38301, 38542, 38807, 39072, 39313, 39578, 39843, 40084, 40349, 40614, 40855,
    41120, 41385, 41626, 41891, 42156, 42397, 42662, 42927, 43168, 43433, 43698, 43939, 44204, 44469, 44710, 44975,
    45240, 45481, 45746, 46011, 46252, 46517, 46782, 47023, 47288, 47553, 47794, 48059, 48324, 48565, 48830, 49095,
    49336, 49601, 49866, 50107, 50372, 50637, 50878, 51143, 51408, 51649, 51914, 52179, 52420, 52685, 52950, 53191,
    53456, 53721, 53962, 54227, 54492, 54733, 54998, 55263, 55504, 55769, 56034, 56275, 56540, 56805, 57046, 57311,
    57576, 57817, 58082, 58347, 58588, 58853, 59118, 59359, 59624, 59889, 60130, 60395, 60660, 60901, 61166, 61431,
    61672, 61937, 62202, 62443, 62708, 62973, 63214, 63479, 63744, 63985, 64250, 64515, 64756, 65021, 65286, 65535,
  ]
];
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = s => {
    const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length);
    b.forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stack = alloc(4096) + 2048, entries = {};
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length);
    body.forEach((v, i) => e.guest_write8(code + i, v));
    const argBase = stack - args.length * 4, lowGuard = argBase - 8;
    w(lowGuard, 0x1234abcd); w(stack, 0); w(stack + 4, 0xabcd1234);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal, 'public DLL unload completed');
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall stack cleanup');
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  const kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^(Heap|GetLastError|SetLastError)/.test(name) ? kernel : /^(GetDC|ReleaseDC)$/.test(name) ? user : dll, string(name)]);
      assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  const user = call(r(iat('LoadLibraryA')), [string('user32.dll')]); assert(user);
  let heap = 0, shared = 0, dc = 0;

  const observations = [];
  const bytes = p => Buffer.from(Array.from({ length: TOTAL }, (_, i) => e.guest_read8(p + i)));
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const seed = 0x12345678;
  let queries = 0;
  try {
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, TOTAL); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'actual HEAP_SHARED source');
    assert.equal(api('HeapSize', heap, 0, shared), TOTAL);
    assert.equal(api('HeapValidate', heap, 0, shared), 1);
    const linear = alloc(TOTAL), output = alloc(TOTAL);
    assert(linear < 0x80000000 && output < 0x80000000);
    dc = api('GetDC', 0); assert(dc);
    const targets = [['linear', linear]];
    if (!process.env.GAMMA_LINEAR_ONLY) targets.push(['shared', shared]);
    for (const [label, source] of targets) {
      for (let variant = 0; variant < 2; variant++) {
        for (let alignment = 0; alignment < 4; alignment++) {
          const offset = GUARD + alignment;
          const authored = Buffer.from(Array.from({length: TOTAL}, (_, i) => (i * 17 + alignment * 31 + variant * 47 + 0x53) & 255));
          const literal = Buffer.alloc(RAMP_BYTES);
          for (let ch = 0; ch < 3; ch++) {
            const channel = (ch + variant) % 3;
            for (let i = 0; i < 256; i++) {
              const delta = i === 0 || i === 255 ? 0 : channel === 0 ? 16 : channel === 1 ? -16 : ((i % 3) - 1) * 8;
              // Input authored separately from all 768 literal expected WORDs.
              authored.writeUInt16LE(i * 257 + delta, offset + ch * 512 + i * 2);
              literal.writeUInt16LE(CHANNEL_WORDS[channel][i], ch * 512 + i * 2);
            }
          }
          put(source, authored);
          const other = source === shared ? linear : shared, otherBefore = bytes(other);
          const untouchedOutput = bytes(output), generation = e.gamma_ramp_gen() >>> 0;
          api('SetLastError', seed);
          const returned = api('SetDeviceGammaRamp', dc, source + offset);
          assert.equal(returned, 1, 'setter BOOL');
          assert.equal(api('GetLastError'), seed, 'setter preserves LastError');
          assert.equal(e.gamma_ramp_gen() >>> 0, generation + 1, 'one display-state publication');
          assert.deepEqual(bytes(source), authored, 'all source bytes/guards immutable');
          assert.deepEqual(bytes(other), otherBefore, 'independent allocation untouched');
          assert.deepEqual(bytes(output), untouchedOutput, 'setter does not write output');
          const expected = bytes(output); literal.copy(expected, GUARD);
          api('SetLastError', seed);
          assert.equal(api('GetDeviceGammaRamp', dc, output + GUARD), 1);
          assert.equal(api('GetLastError'), seed);
          assert.deepEqual(bytes(output), expected, 'all 768 literal WORDs / 1536 bytes plus output guards');
          assert.deepEqual(bytes(source), authored, 'getter preserves independent source');
          queries++;
          console.log(JSON.stringify({label, variant, alignment, returned, exact: true, queries}));
        }
      }
    }
    // Fresh failed calls must preserve the installed ramp and generation.
    const brush = api('CreateSolidBrush', 0x102030); assert(brush);
    const deleted = api('CreateCompatibleDC', dc); assert(deleted);
    assert.equal(api('DeleteDC', deleted), 1);
    const pointers = [0, linear + GUARD];
    if (!process.env.GAMMA_LINEAR_ONLY) pointers.push(shared + GUARD + 1);
    for (const handle of [0, 0x12345678, brush, deleted, dc]) {
      for (const pointer of pointers) {
        if (handle === dc && pointer) continue;
        const sourceBefore = bytes(shared), linearBefore = bytes(linear);
        const installed = bytes(output), generation = e.gamma_ramp_gen() >>> 0;
        api('SetLastError', seed);
        assert.equal(api('SetDeviceGammaRamp', handle, pointer), 0, 'failed handle/NULL BOOL');
        assert.equal(api('GetLastError'), seed, 'failure preserves LastError');
        assert.equal(e.gamma_ramp_gen() >>> 0, generation, 'failure preserves display generation');
        assert.equal(api('GetDeviceGammaRamp', dc, output + GUARD), 1);
        assert.deepEqual(bytes(output), installed, 'failure preserves installed display ramp');
        assert.deepEqual(bytes(shared), sourceBefore);
        assert.deepEqual(bytes(linear), linearBefore);
        queries++;
      }
    }
    assert.equal(api('DeleteObject', brush), 1);
    observations.push({queries, shared: !process.env.GAMMA_LINEAR_ONLY, allAlignments: true, literalWords: 768});
  } finally {
    if (dc) assert.equal(api('ReleaseDC', 0, dc), 1);
    if (shared) {
      assert.equal(api('HeapValidate', heap, 0, shared), 1);
      assert.equal(api('HeapFree', heap, 0, shared), 1);
    }
    if (heap) assert.equal(api('HeapDestroy', heap), 1);
    assert.equal(call(r(iat('FreeLibrary')), [user]), 1);
    assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
    assert.equal(e.guest_span_cursor_bytes(), 0);
    assert.equal(e.guest_span_overflow_count(), 0);
    for (const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({ resourcesClosed: true, calls, queries }));
  }
  console.log(JSON.stringify({ passed: true, observations, guards: true, stdcall: true, nonvolatileRegisters: true }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
