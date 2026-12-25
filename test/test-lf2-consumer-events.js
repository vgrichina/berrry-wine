'use strict';
// Authored x86 executed by the complete maintained Wasm. No game dependency,
// original gameplay claim, host-fed events, or scratch evidence dependency.
const assert = require('node:assert/strict');
const { make, install, le, jump, call, mov, sites, STACK, STOP } = require('./test-lf2-normal-observer');
const gates = [
  [0x41bf49, 0x41bf49, 0x41bf52, 0x41bf5b, 0x41bf6a, 0x41bc70, 0x41f769, 0x41bfba, 8],
  [0x41bf84, 0x41bf8f, 0x41bf93, 0x41bf9b, 0x41bfa5, 0x41bc70, 0x41f769, 0x41bfba, 8],
  [0x41a770, 0x41a77b, 0x41a77f, 0x41a78b, 0x41a9e5, 0x41a630, 0x42144a, 0x41ae27, 0],
  [0x42f011, 0x42f01c, 0x42f020, 0x42f028, 0x42f042, 0x42c370, 0x421119, 0x42f46c, 4],
  [0x42195c, 0x42195c, 0x421964, 0x42196c, 0x421973],
  [0x421995, 0x421995, 0x42199d, 0x4219a9, 0x421a3a],
  [0x421a77, 0x421a77, 0x421a7f, 0x421a87, 0x421adc],
];
const TRAMP = 0x490000, TAIL = 0x491000;
const rows = c => Array.from({ length: c.e.lf2_consumer_status(0) }, (_, r) =>
  Array.from({ length: 12 }, (_, f) => c.e.lf2_consumer_field(r, f) >>> 0));
const cmpMem = (addr, reg) => [0x39, 0x05 + reg * 8, ...le(addr)];
const jne = (pc, dest, wide = false) => wide
  ? [0x0f, 0x85, ...le(dest - pc - 6)] : [0x75, (dest - pc - 2) & 255];
function prepare(index, pause = 0, step = 0, operand = 1, repeats = 1) {
  const c = make(); install(c);
  const [start, cmp, second, work, skip, target, caller, ret, cleanup] = gates[index];
  // The ten-site frame remains the old authored fixture. Divert only its
  // first successor through this independently authored conditional region.
  c.write(sites[0] + 8, jump(sites[0] + 8, TRAMP));
  let pre = [...mov(0x448038, pause), ...mov(0x44803c, step), 0xba, ...le(operand)];
  if (target) {
    for (let n = 0; n < cleanup / 4; n++) pre.push(0x6a, 0);
    pre.push(...jump(TRAMP + pre.length, caller));
    c.write(caller, call(caller, target)); c.write(target, jump(target, start));
    c.write(caller + 5, jump(caller + 5, TAIL));
    c.write(ret, cleanup ? [0xc2, cleanup, 0] : [0xc3]);
  } else pre.push(...jump(TRAMP + pre.length, start));
  c.write(TRAMP, pre);
  let opReg = index >= 4 ? 2 : index === 2 ? 1 : 0;
  if (index === 0) c.write(start, [0x83, 0x3d, ...le(0x448038), 1]);
  else if (index >= 4) c.write(start, cmpMem(0x448038, 2));
  else {
    // Load then compare the register actually consumed by the source gate.
    const valueReg = index === 1 ? 1 : 2;
    c.write(start, [0x8b, 0x05 + valueReg * 8, ...le(0x448038),
      0xb8 + opReg, ...le(1)]);
    c.write(cmp, [0x3b, 0xc0 + valueReg * 8 + opReg]);
  }
  const cmpLen = index === 0 ? 7 : index >= 4 ? 6 : 2;
  c.write(cmp + cmpLen, jne(cmp + cmpLen, work));
  const secondCode = index === 0 ? [0x83, 0x3d, ...le(0x44803c), 1] : cmpMem(0x44803c, opReg);
  c.write(second, secondCode);
  const branch = second + secondCode.length;
  c.write(branch, jne(branch, skip, work - branch > 2));
  const finish = target ? ret : TAIL;
  c.write(work, jump(work, finish)); c.write(skip, jump(skip, finish));
  // Restore sampled guards only after the actual decision. This must not
  // hide a disqualifying consumer event.
  let tail = [...mov(0x448038, 0), ...mov(0x44803c, 0)];
  if (repeats > 1) {
    tail.push(0x4b, 0x0f, 0x85, ...le(TRAMP - (TAIL + tail.length + 7)));
    c.e.set_ebx(repeats);
  }
  tail.push(...jump(TAIL + tail.length, sites[1])); c.write(TAIL, tail);
  return c;
}
let checks = 0;
const observations = [];
function test(name, fn) { fn(); checks++; console.log('PASS ' + name); }

for (let i = 0; i < gates.length; i++) test('actual named gate ' + gates[i][0].toString(16), () => {
  for (const [pause, step] of [[0, 0], [1, 0], [1, 1], [2, 0]]) {
    const c = prepare(i, pause, step); c.arm(); c.run(200);
    const r = rows(c), decision = r.find(r => r[0] === 4);
    assert(decision, JSON.stringify(r));
    assert.equal(decision[1], gates[i][pause !== 1 || step === 1 ? 3 : 4]);
    assert.equal(r.find(r => r[0] === 2)[9], 1);
    assert.equal(r.filter(r => r[0] === 3).length, pause === 1 ? 1 : 0);
    assert(r.every(r => r[2] === 1));
    if (i < 4) {
      const entry = r.find(r => r[0] === 5), exit = r.find(r => r[0] === 6);
      assert(entry && exit); assert.equal(entry[3], 1); assert.equal(exit[3], 1);
      assert.equal(exit[8], entry[4]); assert.equal(entry[7], gates[i][6] + 5);
      assert.equal(exit[10], gates[i][6] + 5);
    }
    assert.equal(c.status()[6] & 16, 0, JSON.stringify({ status: c.status(), r, old: c.records() }));
    assert.equal(Boolean(c.status()[6] & 32), pause !== 0 || step !== 0);
    assert.equal(c.status()[9], 0); assert.equal(c.status()[10], 1);
    observations.push({ gate: gates[i][0], pause, step, status: c.status(), events: r });
  }
});

test('parent compares preserve live EDX including zero and two', () => {
  for (const i of [4, 5, 6]) for (const edx of [0, 2, 0xffffffff]) {
    const c = prepare(i, 0, 0, edx); c.arm(); c.run(200);
    const compare = rows(c).find(r => r[0] === 2);
    assert.equal(compare[6], edx); assert.equal(compare[9], edx);
    assert.equal(rows(c).find(r => r[0] === 4)[1], gates[i][3]);
    assert.equal(c.status()[6], 0);
  }
});

test('loaded register provenance survives changed backing memory', () => {
  const c = prepare(2); // load EDX=0 then alter pause before compare
  c.write(0x41a776, jump(0x41a776, 0x492000));
  c.write(0x492000, [...mov(0x448038, 1), 0xb9, ...le(1), ...jump(0x49200f, 0x41a77b)]);
  c.arm(); c.run(200);
  const compare = rows(c).find(r => r[0] === 2);
  assert.equal(compare[8], 0); assert.equal(compare[9], 1);
  assert.equal(rows(c).find(r => r[0] === 4)[1], 0x41a78b);
  assert.equal(c.status()[6] & 16, 0);
});

test('unexecuted step comparison is absent evidence and never qualifies', () => {
  const c = prepare(2, 0, 1); c.arm(); c.run(200);
  assert.equal(rows(c).filter(r => r[0] === 3).length, 0);
  assert.equal(rows(c).find(r => r[0] === 4)[1], 0x41a78b);
  assert.equal(c.status()[9], 0); assert.equal(c.status()[10], 1);
});

test('repeated helper invocation keeps distinct IDs and exact stacks', () => {
  const c = prepare(2, 0, 0, 1, 3); c.arm(); c.run(300);
  const r = rows(c), calls = r.filter(r => r[0] === 5), returns = r.filter(r => r[0] === 6);
  assert.deepEqual(calls.map(r => r[3]), [1, 2, 3]);
  assert.deepEqual(returns.map(r => r[3]), [1, 2, 3]);
  assert(calls.every(r => r[4] === calls[0][4] && r[11] === 0));
  assert.equal(c.e.lf2_consumer_status(2), 0); assert.equal(c.status()[6], 0);
  observations.push({ kind: 'repeated-helper', status: c.status(), events: r });
});

test('repeated decisions inside one callee retain every occurrence', () => {
  const c = prepare(2); c.e.set_ebx(3);
  const work = gates[2][3];
  c.write(work, [0x4b, 0x0f, 0x85, ...le(0x41a770 - (work + 7)), ...jump(work + 7, 0x41ae27)]);
  c.arm(); c.run(300);
  const r = rows(c), decisions = r.filter(r => r[0] === 4);
  assert.equal(decisions.length, 3); assert(decisions.every(r => r[3] === 1));
  assert.equal(r.filter(r => r[0] === 5).length, 1);
  assert.equal(r.filter(r => r[0] === 6).length, 1); assert.equal(c.status()[6], 0);
});

test('both interaction returns and all stage returns are actual paired events', () => {
  const interaction = prepare(3);
  interaction.write(0x42f028, jump(0x42f028, 0x42f505));
  interaction.write(0x42f505, [0xc2, 4, 0]); interaction.arm(); interaction.run(200);
  assert.equal(rows(interaction).find(r => r[0] === 6)[1], 0x42f505);
  assert.equal(interaction.status()[6], 0);
  for (const ret of [0x434dc3, 0x435566, 0x435578]) {
    const c = make(); install(c);
    c.write(sites[0] + 8, jump(sites[0] + 8, TRAMP));
    c.write(TRAMP, [0x6a, 0, 0x6a, 0, ...jump(TRAMP + 4, 0x42147a)]);
    c.write(0x42147a, call(0x42147a, 0x4341f0));
    c.write(0x4341f0, jump(0x4341f0, ret)); c.write(ret, [0xc2, 8, 0]);
    c.write(0x42147f, jump(0x42147f, sites[1])); c.arm(); c.run(200);
    assert.deepEqual(rows(c).map(r => r[0]), [5, 6]);
    assert.equal(rows(c)[1][1], ret); assert.equal(c.status()[6], 0);
    assert.equal(c.status()[9], 0);
  }
});

test('selected nested calls retain parent identity; unfinished nesting is excluded', () => {
  const c = prepare(0);
  // Authored callback-like control path, not an original CFG claim.
  c.write(0x41bf5b, jump(0x41bf5b, 0x42144a));
  c.write(0x42144a, call(0x42144a, 0x41a630));
  c.write(0x41a630, jump(0x41a630, 0x41ae27)); c.write(0x41ae27, [0xc3]);
  c.write(0x42144f, jump(0x42144f, 0x41bfba));
  c.arm(); c.run(200); const r = rows(c);
  assert.deepEqual(r.filter(r => r[0] === 5).map(r => [r[3], r[11]]), [[1, 0], [2, 1]]);
  assert.deepEqual(r.filter(r => r[0] === 6).map(r => [r[3], r[11]]), [[2, 1], [1, 0]]);
  assert.equal(c.e.lf2_consumer_status(2), 0); assert.equal(c.status()[9], 0);
  const broken = prepare(2); broken.write(0x41a78b, [0x89, 0xec, ...jump(0x41a78d, sites[8])]);
  broken.arm(); broken.run(200); assert(broken.status()[6] & 16);
});

test('missing compare, wrong destination and unmatched return fail closed', () => {
  for (const mode of ['missing', 'wrong-branch', 'unmatched']) {
    const c = prepare(2);
    if (mode === 'missing') c.write(0x41a770, jump(0x41a770, 0x41a78b));
    if (mode === 'wrong-branch') c.write(0x41a77d, [0xeb, (0x41a77f - 0x41a77f) & 255]);
    if (mode === 'unmatched') {
      c.write(TRAMP, [0x68, ...le(STOP), ...jump(TRAMP + 5, 0x41ae27)]);
    }
    c.arm(); c.run(200); assert(c.status()[6] & 16, mode); assert.equal(c.status()[9], 0);
  }
});

test('first 32 immutable events overflow invalidates the entire window', () => {
  const c = prepare(4, 0, 0, 1, 15); c.arm(); c.run(400);
  assert.equal(c.e.lf2_consumer_status(0), 32); assert(c.status()[6] & 4);
  const saved = rows(c); assert.deepEqual(rows(c), saved); assert.equal(c.status()[9], 0);
});

test('selected call nesting overflow invalidates without overwriting four frames', () => {
  const c = prepare(2);
  c.write(0x41a630, jump(0x41a630, 0x42144a));
  c.arm(); c.e.run(32);
  assert(c.status()[6] & 4); assert.equal(c.e.lf2_consumer_status(2), 4);
  assert.deepEqual(rows(c).map(r => [r[3], r[11]]), [[1, 0], [2, 1], [3, 2], [4, 3]]);
  c.stop(); assert(c.status()[6] & 64); assert.equal(c.status()[9], 0);
});

for (const reset of [0x42b84f, 0x42c110, 0x431517, 0x4335b4, 0x434e84, 0x437ac6,
  0x4239b6, 0x41bfcd, 0x424dca, 0x43556c, 0x434dd5]) test('reset/exclusion occurrence ' + reset.toString(16), () => {
  const c = make(); install(c); c.put(0x448004, 0);
  c.write(sites[0] + 8, jump(sites[0] + 8, reset));
  c.write(reset, [...mov(0x448004, 0), ...jump(reset + 10, sites[1])]);
  c.arm(); c.run(200);
  assert(c.status()[6] & 128); const event = rows(c).find(r => r[0] === 7);
  assert.equal(event[1], reset); assert.equal(event[8], 0); assert.equal(c.status()[9], 0);
  if (reset === 0x434e84) observations.push({ kind: 'zero-to-zero-reset', status: c.status(), events: rows(c) });
});

test('pointer reset exclusions retain actual EAX/EDX/EDI destinations and store values', () => {
  for (const [site, reg, value, modrm] of [[0x43556c, 0, 300, 0x00], [0x41bfcd, 2, 0, 0x02], [0x424dca, 7, 2, 0x07]]) {
    const c = make(); install(c); const pointer = 0x450100 + reg * 4;
    c.put(pointer, value); // equal-valued stores remain exclusions
    c.write(sites[0] + 8, jump(sites[0] + 8, TRAMP));
    c.write(TRAMP, [0xb8 + reg, ...le(pointer), ...jump(TRAMP + 5, site)]);
    const store = [0xc7, modrm, ...le(value)];
    c.write(site, [...store, ...jump(site + store.length, sites[1])]);
    c.arm(); c.run(200); const event = rows(c).find(r => r[0] === 7);
    assert.equal(event[9], value); assert.equal(event[10], pointer);
    assert(c.status()[6] & 128); assert.equal(c.status()[9], 0);
    observations.push({ kind: 'pointer-reset', status: c.status(), events: rows(c) });
  }
});

test('incomplete helper disable and wrong owner preserve immutable stream', () => {
  const c = prepare(2); c.arm();
  for (let n = 0; n < 100 && !c.e.lf2_consumer_status(2); n++) c.e.run(1);
  assert.equal(c.e.lf2_consumer_status(2), 1); const saved = rows(c);
  assert.equal(c.e.configure_lf2_normal(c.id + 1, 1, 0), 0); assert.deepEqual(rows(c), saved);
  c.stop(); assert(c.status()[6] & 64); assert.deepEqual(rows(c), saved);
  assert.equal(c.arm(2), 1); assert.equal(c.e.lf2_consumer_status(0), 0);
});
test('disabled cached execution retains consumer rows and invalidity unchanged', () => {
  const c = prepare(2); c.arm(); c.run(200); c.stop();
  const saved = rows(c), status = c.status();
  c.seed(); c.run(200); assert.deepEqual(rows(c), saved); assert.deepEqual(c.status(), status);
});
console.log(JSON.stringify({ pass: true, checks, authoredX86: true, qualified: 0, coverageGap: 1, observations }));
