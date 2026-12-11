'use strict';

// Win98 guest API callback/queue engineering. The canonical module executes
// public Win32 thunks and an authored x86 WH_GETMESSAGE observer. No extra
// exports or production instrumentation. This is deterministic same-thread
// reentry, not a concurrency, deadlock, or Windows reference experiment.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {bootRenderHarness} = require('./render-helper');
const {compileSrcWasm} = require('./compile-src');
const {sourceFunction} = require('./wat-source-function');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {BASE} = require('../lib/region-map.generated');

const negative = process.argv.includes('--negative-child');
const supplied = process.env.WINE_TEST_WASM;
// Derive the member address from the maintained declaration, not a copied base.
const header = fs.readFileSync(path.join(__dirname, '../src/01-header.wat'), 'utf8');
const lockMember = header.match(/\(global \$LOCK_WND i32 \(region.addr \$LOCK_TABLE (0x[0-9A-Fa-f]+)\)\)/);
assert(lockMember, 'shared WND lock metadata declaration');
const lock = BASE.LOCK_TABLE + Number(lockMember[1]);

function misplacedClock(file, text) {
  if (file !== '09a-handlers.wat') return text;
  const fn = sourceFunction(text, 'timer_check_due_filtered');
  const sample = '(global.set $tick_count (call $host_get_ticks))';
  assert.equal(fn.split(sample).length, 2, 'one clock sample to relocate');
  assert.equal(fn.split('(call $lock_wnd_acquire)').length, 2, 'one lock acquisition');
  const changed = fn.replace(sample, '').replace('(call $lock_wnd_acquire)',
    '(call $lock_wnd_acquire)\n    ' + sample);
  console.log('CONTROL mutation applied exactly once: timer clock after acquire');
  return text.replace(fn, changed);
}

(async () => {
  if (!negative) {
    // The bad import is detected by a read-only observer that throws immediately.
    // A separate finite process guard also bounds accidental fixture hangs.
    const control = spawnSync(process.execPath, [__filename, '--negative-child'], {
      encoding: 'utf8', timeout: 90000, maxBuffer: 1024 * 1024,
      env: {...process.env, WINE_TEST_WASM: ''},
    });
    process.stdout.write(control.stdout || '');
    assert.equal(control.error, undefined, 'negative control completes before watchdog');
    assert.equal(control.signal, null);
    assert.equal(control.status, 1, 'deliberately misplaced clock must fail');
    assert.match(control.stderr, /host clock under LOCK_WND owner=1 depth=1/);
    console.log('CONTROL detected: ' + control.stderr.split('\n')[0]);
    console.log('PASS bounded misplaced-import negative control (expected assertion failure)');
  }
  const bytes = negative ? compileSrcWasm(misplacedClock)
    : supplied ? fs.readFileSync(supplied) : compileSrcWasm();
  assert(WebAssembly.validate(bytes), 'full module compile/validation success');
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  let e, memory, ticks = 100, watching = false, msg = 0, hookActive = 0;
  const observations = [];
  const raw = p => Atomics.load(new Int32Array(memory.buffer), p >>> 2) >>> 0;
  const rd = p => e.guest_read32(p) >>> 0;
  const state = () => [raw(lock), raw(lock + 4)];
  const clock = () => {
    if (watching) {
      const [owner, depth] = state();
      assert.deepEqual([owner, depth], [0, 0], `host clock under LOCK_WND owner=${owner} depth=${depth}`);
      observations.push({header: [rd(msg), rd(msg + 4), rd(msg + 8), rd(msg + 12)],
        time: rd(msg + 16), last: raw(BASE.TIMER_TABLE + 12),
        queued: raw(BASE.THREAD_MSG_QUEUES), guest: rd(hookActive), owner, depth});
    }
    return ticks;
  };
  ({exports: e, memory} = await bootRenderHarness({fonts: 'none',
    prebuiltModule: new WebAssembly.Module(bytes), extraHostOverrides: {get_ticks: clock}}));
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const alloc = n => e.guest_alloc(n) >>> 0;
  const wr = (p, v) => e.guest_write32(p, v >>> 0);
  const input = b => {const p = alloc(b.length); b.forEach((v, i) => e.guest_write8(p + i, v)); return p;};
  const str = s => input(Buffer.from(s + '\0'));
  const stack = alloc(16384) + 12288;
  let calls = 0;
  function begin(entry, args) {
    calls++; wr(stack, 0); args.forEach((v, i) => wr(stack + 4 + i * 4, v));
    e.set_esp(stack); e.set_eip(entry); e.clear_yield();
    e.set_ebx(0x5a5a); e.set_ebp(0x4b4b); e.set_esi(0x6b6b); e.set_edi(0x7c7c);
  }
  function finish(argc) {
    for (let i = 0; i < 64 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048);
    assert.equal(e.get_eip(), 0, 'bounded public call completion');
    assert.equal(e.get_yield_reason(), 0);
    assert.equal(e.get_esp(), stack + 4 + argc * 4, 'stdcall cleanup');
    assert.deepEqual([e.get_ebx(), e.get_ebp(), e.get_esi(), e.get_edi()], [0x5a5a, 0x4b4b, 0x6b6b, 0x7c7c]);
    assert.deepEqual(state(), [0, 0], 'public call releases WND lock');
    return e.get_eax() >>> 0;
  }
  function call(entry, ...args) {begin(entry, args); return finish(args.length);}
  const moduleHandle = n => call(rd(iat('GetModuleHandleA')), str(n));
  const user = moduleHandle('user32.dll'), kernel = moduleHandle('kernel32.dll');
  const entries = {};
  for (const name of ['CreateWindowExA', 'DestroyWindow', 'SetTimer', 'KillTimer',
    'PeekMessageA', 'GetMessageA', 'PostMessageA', 'SetWindowsHookExA', 'UnhookWindowsHookEx']) {
    entries[name] = call(rd(iat('GetProcAddress')), user, str(name)); assert(entries[name]);
  }
  const tickEntry = call(rd(iat('GetProcAddress')), kernel, str('GetTickCount')); assert(tickEntry);
  const api = (name, ...a) => call(entries[name], ...a);
  const klass = str('STATIC'), title = str('timer clock observer');
  const create = () => api('CreateWindowExA', 0, klass, title, 0x80000000, 0, 0, 40, 30, 0, 0, 0x400000, 0);
  const a = create(), b = create(); assert(a && b && a !== b);
  const storage = alloc(44); msg = storage + 8;
  const sentinel = 0xa5a5a5a5;
  const reset = () => {for (let i = 0; i < 11; i++) wr(storage + i * 4, sentinel);};
  const shape = () => Array.from({length: 7}, (_, i) => rd(msg + i * 4));
  const guards = () => assert.deepEqual([rd(storage), rd(storage + 4), rd(msg + 28), rd(msg + 32)], Array(4).fill(sentinel));
  const queue = () => raw(BASE.THREAD_MSG_QUEUES);
  const last = (h, id) => {
    for (let i = 0; i < 16; i++) {
      const p = BASE.TIMER_TABLE + i * 20;
      if (raw(p) === h && raw(p + 4) === id) return raw(p + 12);
    }
    return null;
  };
  hookActive = alloc(4); const hookCount = alloc(4), hookTime = alloc(4), hookRemove = alloc(4);
  const arm = alloc(4), killed = alloc(4);
  for (const p of [hookActive, hookCount, hookTime, hookRemove, arm, killed]) wr(p, 0);
  const u32 = v => {const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return [...b];};
  // Guest callback observes the completed MSG, calls a host-backed public API,
  // and optionally reenters timer cancellation and queue posting synchronously.
  const code = [0xff, 0x05, ...u32(hookCount),
    0x8b, 0x44, 0x24, 12, 0x8b, 0x48, 16, 0x89, 0x0d, ...u32(hookTime),
    0x8b, 0x4c, 0x24, 8, 0x89, 0x0d, ...u32(hookRemove),
    0xc7, 0x05, ...u32(hookActive), ...u32(1),
    0xb8, ...u32(tickEntry), 0xff, 0xd0,
    0xc7, 0x05, ...u32(hookActive), ...u32(0),
    0x83, 0x3d, ...u32(arm), 0, 0x74, 0];
  const jump = code.length - 1;
  code.push(0xc7, 0x05, ...u32(arm), ...u32(0),
    0x6a, 9, 0x68, ...u32(a), 0xb8, ...u32(entries.KillTimer), 0xff, 0xd0, 0xa3, ...u32(killed),
    0x6a, 0, 0x6a, 77, 0x68, ...u32(0x700), 0x68, ...u32(a),
    0xb8, ...u32(entries.PostMessageA), 0xff, 0xd0);
  code[jump] = code.length - jump - 1; assert(code[jump] < 128);
  code.push(0x31, 0xc0, 0xc2, 12, 0);
  const hook = api('SetWindowsHookExA', 3, input(code), 0, e.get_current_thread_id()); assert(hook);
  let checks = 0;
  const check = (name, fn) => {fn(); checks++; console.log('PASS ' + name);};
  const poll = (name, h = a, min = 0x113, max = 0x113, remove = 1) => {
    reset(); observations.length = 0; const count = rd(hookCount);
    watching = true;
    let result;
    try {result = api(name, msg, h, min, max, ...(name === 'PeekMessageA' ? [remove] : []));}
    finally {watching = false;}
    guards(); assert(observations.length, 'public route reaches host clock');
    assert.equal(rd(hookCount), count + result, 'guest hook executes exactly for returned messages');
    return result;
  };
  for (const [route, remove] of [['PeekMessageA', 1], ['PeekMessageA', 0], ['GetMessageA', 1]]) {
    const label = route + ' remove=' + remove;
    ticks = 100; assert(api('SetTimer', a, 2, 100, 0x12345678));
    check(label + ' not due: Peek preserves MSG/table/queue', () => {
      ticks = 199; assert.equal(poll('PeekMessageA'), 0);
      assert.deepEqual(shape(), Array(7).fill(sentinel)); assert.equal(last(a, 2), 100); assert.equal(queue(), 0);
      assert(observations.every(o => o.header[1] === sentinel && o.last === 100 && !o.guest));
    });
    check(label + ' due: sample, MSG tail and guest callback outside WND', () => {
      ticks = 250; assert.equal(poll(route, a, 0x113, 0x113, remove), 1);
      assert.deepEqual(shape().slice(0, 5), [a, 0x113, 2, 0x12345678, 250]);
      assert.equal(last(a, 2), 200, 'whole-period phase consumption');
      assert.equal(queue(), remove ? 0 : 1, 'generation retains exactly one queued timer');
      const sample = observations.findIndex(o => o.last === 100 && o.header[1] === sentinel);
      const tail = observations.findIndex(o => o.last === 200 && o.header[1] === 0x113 && o.time === sentinel && !o.guest);
      const guest = observations.findIndex(o => o.guest === 1 && o.time === 250);
      assert(sample >= 0 && tail > sample && guest > tail, 'actual sample / captured header before tail / guest callback order');
      assert.equal(observations[tail].queued, 0, 'tail clock precedes queue publication');
      assert.equal(observations[guest].queued, remove ? 0 : 1);
      assert.equal(rd(hookTime), 250); assert.equal(rd(hookRemove), remove);
    });
    check(label + ' consumed period and generated retention', () => {
      if (!remove) {
        assert.equal(api('KillTimer', a, 2), 1);
        assert.equal(poll('PeekMessageA', a, 0x114, 0x114), 0); assert.equal(queue(), 1);
        assert.equal(poll('PeekMessageA', a, 0x113, 0x113, 0), 1); assert.equal(queue(), 1);
        assert.equal(poll('GetMessageA'), 1); assert.equal(queue(), 0);
        assert.deepEqual(shape().slice(0, 4), [a, 0x113, 2, 0x12345678]);
      } else {
        ticks = 299; assert.equal(poll('PeekMessageA'), 0); assert.equal(last(a, 2), 200);
        ticks = 300; assert.equal(poll('GetMessageA'), 1); assert.equal(last(a, 2), 300);
        assert.equal(api('KillTimer', a, 2), 1);
      }
    });
  }
  check('not-due GetMessage retains its frame, then consumes the newly due period', () => {
    ticks = 320; assert(api('SetTimer', a, 3, 100, 0)); ticks = 419;
    reset(); observations.length = 0; const count = rd(hookCount);
    watching = true;
    try {
      begin(entries.GetMessageA, [msg, a, 0x113, 0x113]);
      for (let i = 0; i < 64 && !e.get_yield_reason(); i++) e.run(2048);
      assert.equal(e.get_yield_reason(), 7, 'empty GetMessage parks on message_wait');
      assert.equal(e.get_eip() >>> 0, entries.GetMessageA);
      assert.equal(e.get_esp(), stack, 'original stdcall frame remains live');
      assert.deepEqual(shape(), Array(7).fill(sentinel)); guards();
      assert.equal(last(a, 3), 320); assert.equal(queue(), 0);
      assert.equal(rd(hookCount), count); assert.deepEqual(state(), [0, 0]);
      assert(observations.length && observations.every(o => o.header[1] === sentinel && o.last === 320));
      assert.equal(e.resume_message_wait(), 0, 'not-due scheduler resume reparks the same call');
      assert.equal(e.get_esp(), stack); assert.equal(e.get_yield_reason(), 7);
      ticks = 470; assert.equal(e.has_pending_message(), 1);
      assert.equal(last(a, 3), 320, 'scheduler readiness consumes no period');
      assert.equal(e.resume_message_wait(), 1); assert.equal(finish(4), 1);
      assert.deepEqual(shape().slice(0, 5), [a, 0x113, 3, 0, 470]); guards();
      assert.equal(last(a, 3), 420); assert.equal(queue(), 0);
      assert.equal(rd(hookCount), count + 1);
      assert(observations.some(o => o.guest === 1 && o.time === 470));
    } finally {watching = false;}
    assert.equal(api('KillTimer', a, 3), 1);
  });
  check('HWND/range exclusion retains due periods through Get and Peek', () => {
    ticks = 400; assert(api('SetTimer', a, 4, 100, 0)); assert(api('SetTimer', b, 6, 100, 0)); ticks = 550;
    assert.equal(poll('PeekMessageA', a, 0x114, 0x114), 0);
    assert.equal(last(a, 4), 400); assert.equal(last(b, 6), 400);
    assert.equal(poll('GetMessageA', b), 1); assert.equal(rd(msg + 8), 6);
    assert.equal(last(a, 4), 400); assert.equal(last(b, 6), 500);
    assert.equal(poll('PeekMessageA', b), 0); assert.equal(last(a, 4), 400);
    assert.equal(poll('PeekMessageA', a), 1); assert.equal(rd(msg + 8), 4);
    assert.equal(api('KillTimer', a, 4), 1); assert.equal(api('KillTimer', b, 6), 1);
  });
  check('guest hook reenters public KillTimer and PostMessage after release', () => {
    ticks = 600; assert(api('SetTimer', a, 9, 100, 0)); ticks = 750; wr(arm, 1);
    assert.equal(poll('GetMessageA'), 1); assert.equal(rd(msg + 8), 9);
    assert.equal(rd(killed), 1); assert.equal(last(a, 9), null); assert.equal(queue(), 1);
    assert.equal(poll('PeekMessageA'), 0); assert.equal(queue(), 1);
    assert.equal(poll('GetMessageA', a, 0x700, 0x700), 1);
    assert.deepEqual(shape().slice(0, 4), [a, 0x700, 77, 0]); assert.equal(queue(), 0);
  });
  assert.equal(api('UnhookWindowsHookEx', hook), 1);
  api('DestroyWindow', a); api('DestroyWindow', b);
  if (negative) assert.fail('negative mutation was not detected');
  require('./test-user-timer-clock-lock.cjs').run();
  console.log(`PASS ${checks} full-module public-path checks; ${calls} public thunk calls; 15 fixture checks`);
})().catch(error => {console.error(error.stack || error); process.exitCode = 1;});
