'use strict';
// tools/span-census.js: span-shape classification on real loop bodies (Heroes
// III's renderer, disassembled), and the trip-count arithmetic the go/no-go
// rests on. No wasm, no PE: the analyzer works on instruction text.
const assert = require('assert');
const { analyzeSpan, tripsFromProbe, spanGain } = require('../tools/span-census.js');

let n = 0;
const t = (name, fn) => { fn(); n++; console.log(`  ok ${name}`); };

// h3demo.exe 0x4723e6: the strict shape -- byte stream -> 16-bit table -> store
t('strict LUT8>16, dec/jnz counter', () => {
  const A = analyzeSpan([
    'xor ecx, ecx', 'mov cl, [edx]', 'add dword edi, 0x2', 'inc edx', 'dec ebp',
    'mov cx, [eax+ecx*2+0x1c]', 'mov [edi-0x2], cx', 'jnz short 0x4723e6']);
  assert.strictEqual(A.strict, true, A.near.join(';'));
  assert.strictEqual(A.kernel, 'LUT8>16');
  assert.strictEqual(A.counter, 'ebp');
  assert.strictEqual(A.probeExpr, 'ebp');
});

// 0x4714bc: the table base is re-read from the stack every iteration
t('table base reloaded from an invariant address is a hoist near-miss, still LUT', () => {
  const A = analyzeSpan([
    'mov ecx, [esp+0x40]', 'xor eax, eax', 'mov al, [edx]', 'add dword ebp, 0x2', 'inc edx', 'dec esi',
    'mov ax, [ecx+eax*2+0x1c]', 'mov [ebp-0x2], ax', 'jnz short 0x4714bc']);
  assert.strictEqual(A.strict, false);
  assert.deepStrictEqual(A.near, ['inv-mem-load(hoist)']);
  assert.strictEqual(A.kernel, 'LUT8>16');
  assert.strictEqual(A.probeExpr, 'esi');
});

// 0x471da6: halve a 16bpp pixel in place against a mask in memory
t('SHR_AND16 darken', () => {
  const A = analyzeSpan([
    'xor ebp, ebp', 'mov bp, [edi]', 'shr bp, 1', 'add dword edi, 0x2', 'and ebp, [0x5fa1b4]',
    'dec eax', 'mov [edi-0x2], bp', 'jnz short 0x471da6']);
  assert.strictEqual(A.kernel, 'SHR_AND16');
  assert.deepStrictEqual(A.near, ['inv-mem-load(hoist)']);
});

// 0x471dc2: 3/4 shadow; the upper half of eax is carried, never stored
t('BLEND16 with a partial-register carry', () => {
  const A = analyzeSpan([
    'mov ax, [edi]', 'xor ebp, ebp', 'mov bp, ax', 'shr bp, 0x2', 'and bp, [0x5fa1b2]', 'shr ax, 1',
    'add dword edi, 0x2', 'and eax, [0x5fa1b4]', 'add ebp, eax', 'dec ebx', 'mov [edi-0x2], bp',
    'jnz short 0x471dc2']);
  assert.strictEqual(A.kernel, 'BLEND16');
  assert.ok(A.near.includes('partial-reg-carry:eax'), A.near.join(';'));
  assert.ok(!A.near.some(r => r.startsWith('loop-carried')), A.near.join(';'));
});

t('FILL, COPY, pointer-compare counter', () => {
  const F = analyzeSpan(['mov [edi], al', 'inc edi', 'dec ecx', 'jnz short 0x410490']);
  assert.strictEqual(F.kernel, 'FILL8');
  assert.strictEqual(F.strict, true);
  const C = analyzeSpan(['mov eax, [esi]', 'add esi, 0x4', 'mov [edi], eax', 'add edi, 0x4', 'cmp esi, ebx', 'jb short 0x1000']);
  assert.strictEqual(C.kernel, 'COPY32');
  assert.strictEqual(C.exitKind, 'cmp-end');
  assert.strictEqual(C.probeExpr, 'ebx-esi>>2');
});

t('data exits, calls and accumulators are near-misses', () => {
  const S = analyzeSpan(['mov al, [esi]', 'inc esi', 'cmp al, 0xff', 'jnz short 0x1000']);
  assert.ok(S.near.includes('data-exit') && S.near.includes('no-store'));
  const K = analyzeSpan(['mov eax, [esi]', 'call 0x401000', 'add esi, 0x4', 'dec ecx', 'jnz short 0x1000']);
  assert.ok(K.near.includes('call'));
  // Heroes II 0x4cc66c's shape, shortened: the `loop` counter is not a carry
  const L = analyzeSpan(['mov al, [esi]', 'inc esi', 'mov [edi], al', 'inc edi', 'loop 0x1000']);
  assert.strictEqual(L.counter, 'ecx');
  assert.ok(!L.near.some(x => x.includes('ecx')), L.near.join(';'));
  const R = analyzeSpan(['add edx, [esi]', 'add esi, 0x4', 'dec ecx', 'jnz short 0x1000']);
  assert.ok(R.near.some(x => x.startsWith('loop-carried:edx')), R.near.join(';'));
});

// 0x472283 (one slot shown): Duff's device; exit test at the top, jmp back
t('unrolled body with the counter on the exit test', () => {
  const A = analyzeSpan([
    'xor ecx, ecx', 'mov cl, [esi]', 'add dword edx, 0x2', 'inc esi', 'dec edi', 'test edi, edi',
    'mov cx, [eax+ecx*2+0x1c]', 'mov [edx-0x2], cx', 'jle 0x472320',
    'xor ecx, ecx', 'mov cl, [esi]', 'add dword edx, 0x2', 'inc esi', 'dec edi',
    'mov cx, [eax+ecx*2+0x1c]', 'mov [edx-0x2], cx', 'jmp 0x472283']);
  assert.strictEqual(A.counter, 'edi');
  assert.ok(A.near.includes('top-test(jmp back)') && A.near.includes('extra-exit'), A.near.join(';'));
  assert.strictEqual(A.kernel, 'LUT8>16x2');
});

// counter values seen at the head: two entries of 3 trips, one of 1
t('trips by differencing, entry probes, inconsistency', () => {
  const T = tripsFromProbe({ 1: 3, 2: 2, 3: 2 });
  assert.deepStrictEqual([...T.trips], [[1, 1], [3, 2]]);
  assert.strictEqual(T.entries, 3);
  assert.strictEqual(T.iters, 7);
  assert.strictEqual(T.consistent, true);
  assert.strictEqual(T.buckets[0].entries, 1);
  assert.strictEqual(T.buckets[1].entries, 2);
  // probe keys are hex, as lib/value-probe.js writes them: 0x20 = 32
  const E = tripsFromProbe({ 20: 5, 2: 1 }, true);
  assert.strictEqual(E.entries, 6);
  assert.strictEqual(E.iters, 5 * 32 + 2);
  assert.strictEqual(E.buckets[5].entries, 5);
  const X = tripsFromProbe({ 1: 1, 2: 3, 4: 2 });   // neither a countdown nor a count-up
  assert.strictEqual(X.consistent, false);
  // Heroes II 0x499927: inc [ebp-4] / cmp 0xf6, head sees 0xa..0xf5 once per entry
  const h = {};
  for (let v = 0xa; v <= 0xf5; v++) h[v.toString(16)] = 3;
  const U = tripsFromProbe(h);
  assert.strictEqual(U.direction, 'up');
  assert.strictEqual(U.consistent, true);
  assert.strictEqual(U.entries, 3);
  assert.strictEqual(U.mean, 236);
});

t('span gain gates short spans', () => {
  // U=10 visits/iter, setup 8, 1 per iteration: N=1 loses 0 (gated) or -?
  const g = spanGain(new Map([[1, 10], [32, 1]]), 10, 8, 1);
  assert.strictEqual(g.always, 10 * (9 - 8) + (32 * 9 - 8));
  const h = spanGain(new Map([[1, 10]]), 5, 8, 1);
  assert.strictEqual(h.always, -40);
  assert.strictEqual(h.gated, 0);
});

console.log(`test-span-census: ${n} passed`);
