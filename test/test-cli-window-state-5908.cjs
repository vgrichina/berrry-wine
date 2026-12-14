'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const { readWindowState, stateCode } = require('../tools/cli-window-state.cjs');
const ROOT = path.resolve(__dirname, '..');

function unit() {
  const { Win98Renderer } = require('../lib/renderer');
  const { createCanvas } = require('../lib/raster-canvas');
  const renderer = new Win98Renderer(createCanvas(800, 600));
  const before = Reflect.ownKeys(renderer);
  assert.equal(readWindowState(renderer).status, 'empty');
  assert.deepEqual(readWindowState(renderer).canvas, { width: 800, height: 600 });
  assert.equal(readWindowState(renderer).heldKeys, null);
  assert.deepEqual(Reflect.ownKeys(renderer), before);
  assert.deepEqual(readWindowState(null), { status: 'unavailable', windows: null });
  for (const windows of [new Map(), [], null, 2, { a: null }])
    assert.throws(() => readWindowState({ windows }), TypeError);
  assert.throws(() => readWindowState(renderer, 65), TypeError);
  const getter = {}; Object.defineProperty(getter, 'a', { enumerable: true, get() { throw Error('invoked'); } });
  assert.throws(() => readWindowState({ windows: getter }), /accessor field/);
  assert.throws(() => readWindowState({ windows: { a: { x: Infinity } } }), /invalid x/);
  assert.throws(() => readWindowState({ windows: { a: {}, b: {} } }, 1), RangeError);
  const small = { windows: Object.create(null), inputQueue: [], _physicalKeys: { 80: true, 65: false } };
  assert.deepEqual(readWindowState(small).heldKeys, [80]);
  small.windows.a = { hwnd: 2, title: 'x'.repeat(200), w: 1, h: 2, visible: true,
    graph: { event() { throw Error('must not inspect'); } } };
  const row = readWindowState(small).windows[0];
  assert.equal(row.title.length, 160); assert(row.titleTruncated); assert(!('graph' in row));
  assert.throws(() => readWindowState({ windows: {}, inputQueue: {} }), /queue/);
  console.log('PASS real Renderer construction, empty/unavailable, caps and wrong shapes');
}

function fixture() {
  const { MiniPe } = require('./helpers/mini-pe');
  const p = new MiniPe({ imports: { 'KERNEL32.dll': ['ExitProcess'],
    'USER32.dll': ['RegisterClassA', 'CreateWindowExA', 'SetForegroundWindow', 'GetMessageA', 'DispatchMessageA', 'DefWindowProcA'] } });
  const cls = p.data('class', 'CliWindow5908'), title = p.data('title', 'CLI window state 5908');
  const wc = p.data('wc', 40), msg = p.data('msg', 28), hwnd = p.data('hwnd', 4);
  const call = (name, args) => { for (const a of [...args].reverse()) p.push(a); p.callImport(name); };
  p.dataLabel('wc', 4, 'wndproc');
  const blob = p.blobs.find(b => b.at === wc - 0x401000).bytes;
  blob.writeUInt32LE(0x400000, 16); blob.writeUInt32LE(cls, 36);
  p.label('entry'); call('RegisterClassA', [wc]); p.testEax(); p.jz('fail');
  call('CreateWindowExA', [0, cls, title, 0x10000000, 40, 50, 320, 240, 0, 0, 0x400000, 0]);
  p.testEax(); p.jz('fail'); p.storeEax(hwnd); p.pushEax(); p.callImport('SetForegroundWindow');
  p.label('pump'); call('GetMessageA', [msg, 0, 0, 0]); p.testEax(); p.jz('done');
  call('DispatchMessageA', [msg]); p.jmp('pump');
  p.label('done'); call('ExitProcess', [0]);
  p.label('fail'); call('ExitProcess', [59]);
  p.label('wndproc'); p.jmpImport('DefWindowProcA');
  return p.build('entry');
}

// Every eval below is sent to the actual test/run.js public HTTP evaluator.
// External preloads/module are caller inputs; this test never reads run evidence.
async function gate({ directory, wasm, stack = [], env = {}, port = 8598 }) {
  fs.mkdirSync(directory); const file = path.join(directory, 'authored.exe');
  fs.writeFileSync(file, fixture(), { flag: 'wx' });
  fs.mkdirSync(directory + '/workers');
  const deadline = Date.now() / 1000 + 60, abort = new AbortController();
  const events = [], save = (n, v) => fs.writeFileSync(directory + '/' + n, JSON.stringify(v, null, 2) + '\n', { flag: 'wx' });
  let terminal = false, first = null;
  const command = [process.execPath, ...stack, '--require', ROOT + '/test/helpers/cli-worker-observer.cjs',
    ROOT + '/test/run.js', '--exe=' + file, '--no-build', '--wasm=' + wasm,
    '--frozen', '--control=' + port, '--screen=800x600', '--quiet-api', '--quiet-blocks', '--no-close', '--max-seconds=45'];
  save('command.json', command);
  const running = require('../tools/native-owned-command.cjs').runOwnedCommand({ directory, command,
    sources: [__filename, ROOT + '/tools/cli-window-state.cjs', file, wasm], signal: abort.signal,
    outputs: { stdout: 'stdout.log', stderr: 'stderr.log', sourcePins: 'pins.json', receipt: 'terminal.json', supervisor: 'supervisor.log' },
    options: { cwd: ROOT, env: { ...process.env, ...env, CLI_WORKER_RECEIPTS: directory + '/workers' },
      deadline, cleanup_deadline: deadline + 15, disk: { path: '/home', minFreeBytes: 1600000000 } } });
  running.then(() => { terminal = true; }, () => { terminal = true; });
  async function send(body, negative = false) {
    if (terminal || Date.now() >= deadline * 1000) throw Error('closed or expired authored scope');
    const response = await fetch('http://127.0.0.1:' + port + '/ctl', { method: 'POST',
      body: JSON.stringify(body), signal: AbortSignal.timeout(6000) });
    const reply = await response.json(); events.push({ body, reply });
    if (!negative && !reply.ok) throw Error(reply.error);
    return negative ? reply : reply.value;
  }
  try {
    // Read readiness from the owning stdout; never retry a closed endpoint.
    while (!fs.readFileSync(directory + '/stdout.log', 'utf8').includes('[control] listening')) {
      if (terminal || Date.now() >= (deadline - 10) * 1000) throw Error('authored startup failed');
      await new Promise(r => setTimeout(r, 25));
    }
    const empty = await send({ action: 'eval', code: stateCode });
    assert.equal(empty.status, 'empty'); assert.equal(empty.currentHwnd, null);
    await send({ action: 'step', n: 20 });
    const visible = await send({ action: 'eval', code: stateCode });
    const w = visible.windows.find(w => w.title === 'CLI window state 5908');
    assert(w?.visible); assert.deepEqual([w.x, w.y, w.w, w.h], [40, 50, 320, 240]);
    assert.equal(visible.currentHwnd, w.hwnd); assert.equal(visible.mouse.buttons, 0);
    assert.deepEqual(visible.canvas, { width: 800, height: 600 });
    // Exact 5900 expression at the identical callsite/runtime, BEFORE input.
    const old = '({batch:tickState.batch,canvas:{width:renderer.canvas.width,height:renderer.canvas.height},mouse:{x:renderer._mouseX,y:renderer._mouseY,buttons:renderer._mouseButtonsMask},inputQueue:renderer.inputQueue.length,windows:[...renderer.windows.values()].map(w=>({hwnd:w.hwnd,x:w.x,y:w.y,width:w.width,height:w.height})),cursor:{x:instance.exports.get_mouse_x?.(),y:instance.exports.get_mouse_y?.()}})';
    const reverted = await send({ action: 'eval', code: old }, true);
    assert.equal(reverted.ok, false); assert.match(reverted.error, /renderer.windows.values.*not a function/);
    const typed = await send({ action: 'eval', code: '(()=>{try{' + old + ';return false}catch(e){return e instanceof TypeError}})()' });
    assert.equal(typed, true);
    await send({ cmd: 'mousedown:100:100' }); await send({ action: 'step', n: 1 });
    assert.equal((await send({ action: 'eval', code: stateCode })).mouse.buttons, 1);
    await send({ cmd: 'mouseup:100:100' }); await send({ action: 'step', n: 1 });
    assert.equal((await send({ action: 'eval', code: stateCode })).mouse.buttons, 0);
    await send({ cmd: 'keydown:80' }); await send({ action: 'step', n: 1 });
    assert((await send({ action: 'eval', code: stateCode })).heldKeys.includes(80));
    await send({ cmd: 'keyup:80' }); await send({ action: 'step', n: 1 });
    assert.deepEqual((await send({ action: 'eval', code: stateCode })).heldKeys, []);
    await send({ action: 'quit' });
    const receipt = await running;
    assert.equal(receipt.native.exit, 0); assert.equal(receipt.native.signal, null); assert.equal(receipt.native.leaked, false);
    assert(receipt.join.stdoutEOF && receipt.join.stderrEOF && receipt.join.closed);
    const rows = fs.readdirSync(directory + '/workers').flatMap(n => fs.readFileSync(directory + '/workers/' + n, 'utf8').trim().split('\n').map(JSON.parse));
    const created = rows.filter(r => r.type === 'worker-created');
    for (const r of created) {
      assert(rows.some(e => e.pid === r.pid && e.type === 'worker-exit' && e.id === r.id));
      assert(rows.some(e => e.pid === r.pid && e.type === 'terminate-joined' && e.id === r.id));
    }
    save('gate.json', { pass: true, empty, visible, expectedReversion: reverted, actualWorkersJoined: created.length, receipt });
    return { pass: true, receipt };
  } catch (e) { first = e; abort.abort(); try { await running; } catch (_) {} throw e; }
  finally { save('eval-events.json', { firstFailure: first?.stack ?? null, events }); }
}

async function admittedGate(options) {
  const held = [];
  try {
    const sf = fs.statfsSync('/home'), available = +/MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8'))[1] * 1024;
    if (sf.bavail * sf.bsize <= 1600000000 || available < 2500 * 1024 * 1024) return { status: 'WAIT', code: 75 };
    for (let slot = 1; slot <= 3; slot++) {
      const fd = fs.openSync('/tmp/wine-emu-slot-' + slot + '.lock', 'a');
      const r = cp.spawnSync('flock', ['-n', '3'], { stdio: ['ignore', 'ignore', 'pipe', fd] });
      if (r.status === 0) { held.push(fd); break; } fs.closeSync(fd);
    }
    if (!held.length) return { status: 'WAIT', code: 75 };
    return await gate(options); // one cooperative 512 MiB guest, weight one
  } finally { held.forEach(fd => fs.closeSync(fd)); }
}
module.exports = { unit, fixture, gate: admittedGate };
if (require.main === module) {
  unit();
  const directory = process.argv.find(a => a.startsWith('--output='))?.slice(9);
  const wasm = process.argv.find(a => a.startsWith('--wasm='))?.slice(7);
  if (directory && wasm) admittedGate({ directory: path.resolve(directory), wasm: path.resolve(wasm) })
    .then(r => { console.log(JSON.stringify(r)); process.exitCode = r.code ?? 0; })
    .catch(e => { console.error(e); process.exitCode = 1; });
}
