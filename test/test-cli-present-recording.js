#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { makePe, iatOf } = require('../tools/snapshot-harness-fixtures');
const { startControlSession } = require('./control-session');

for (const tool of ['ffmpeg', 'ffprobe']) {
  if (spawnSync(tool, ['-version'], { stdio: 'ignore' }).status !== 0) {
    console.log(`SKIP  ${tool} not found`);
    process.exit(0);
  }
}

// An authored Win32 guest fills its DirectDraw primary in five different
// colors. Unequal Sleep intervals give distinct guest presentation times.
function makeGuest() {
  const imports = {
    'kernel32.dll': ['Sleep'],
    'ddraw.dll': ['DirectDrawCreate'],
    'user32.dll': ['CreateWindowExA'],
  };
  const desc = 0x402800;
  const fx = 0x402900;
  const dd = 0x402a00;
  const surface = dd + 4;
  const staticClass = 0x402b00;
  const le = value => [value & 255, (value >>> 8) & 255, (value >>> 16) & 255, value >>> 24];
  const push = value => [0x68, ...le(value)];
  const call = (dll, name) => [0xff, 0x15, ...le(iatOf(imports, dll, name))];
  const method = (object, slot, ...args) => [
    ...args.reverse().flatMap(arg => arg === 'hwnd' ? [0x56] : push(arg)),
    0xa1, ...le(object),   // mov eax, [object]
    0x50,                 // push this
    0x8b, 0x00,           // mov eax, [eax] (vtable)
    0xff, 0x50, slot * 4, // call [eax + slot * 4]
  ];
  const descriptor = Buffer.alloc(108);
  descriptor.writeUInt32LE(108, 0);
  descriptor.writeUInt32LE(1, 4);       // DDSD_CAPS
  descriptor.writeUInt32LE(0x200, 104); // DDSCAPS_PRIMARYSURFACE
  const bltFx = Buffer.alloc(100);
  bltFx.writeUInt32LE(bltFx.length, 0);
  const frames = [
    { color: 0xaaaa00, delay: 0 },
    { color: 0xff0000, delay: 40 },
    { color: 0x00ff00, delay: 105 },
    { color: 0x0000ff, delay: 65 },
    { color: 0xffffff, delay: 100 },
  ];
  const code = Buffer.from([
    ...[0, staticClass, 0, 0x90000000, 0, 0, 64, 64, 0, 0, 0, 0].reverse().flatMap(push),
    ...call('user32.dll', 'CreateWindowExA'), 0x89, 0xc6, // save hwnd in esi
    ...push(0), ...push(dd), ...push(0), ...call('ddraw.dll', 'DirectDrawCreate'),
    ...method(dd, 20, 'hwnd', 0x11), // SetCooperativeLevel, EXCLUSIVE | FULLSCREEN
    ...method(dd, 6, desc, surface, 0), // IDirectDraw::CreateSurface
    ...frames.flatMap(({ color, delay }) => [
      0xc7, 0x05, ...le(fx + 80), ...le(color), // mov [dwFillColor], color
      ...method(surface, 5, 0, 0, 0, 0x400, fx), // IDirectDrawSurface::Blt, DDBLT_COLORFILL
      ...(delay ? [...push(delay), ...call('kernel32.dll', 'Sleep')] : []),
    ]),
    ...push(20), ...call('kernel32.dll', 'Sleep'),
    0xeb, 0xf3, // repeat the final Sleep until the control protocol stops the guest
  ]);
  const image = makePe(imports, code, [
    [desc - 0x400000, descriptor], [fx - 0x400000, bltFx],
    [staticClass - 0x400000, Buffer.from('STATIC\0')],
  ]);
  // makePe writes a fixed import-directory size. Include all three DLL
  // descriptors and the trailing zero descriptor for this guest.
  image.writeUInt32LE(80, image.readUInt32LE(0x3c) + 24 + 108);
  return image;
}

async function run(dir, clock, test) {
  const session = startControlSession([
    'test/run.js', `--exe=${path.join(dir, 'present.exe')}`, `--clock=${clock}`,
    '--frozen', '--control-stdin', '--no-build', '--no-close', '--quiet-api',
    '--quiet-blocks', '--repaint-every=1000000', '--screen=64x64', '--batch-size=100',
    '--max-seconds=25',
  ], { cwd: path.resolve(__dirname, '..'), ackTimeoutMs: 30000, outputTailBytes: 12000 });
  const watchdog = setTimeout(() => session.child.kill('SIGKILL'), 35000);
  try {
    await test(session);
    assert.equal(await session.quit(), 0);
  } catch (error) {
    console.error(session.output());
    throw error;
  } finally {
    if (session.child.exitCode === null && session.child.signalCode === null) session.child.kill('SIGKILL');
    await session.exited;
    clearTimeout(watchdog);
  }
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-present-recording-'));
  try {
    fs.writeFileSync(path.join(dir, 'present.exe'), makeGuest());
    const video = path.join(dir, 'present.mp4');
    const command = { action: 'record', mode: 'on', timing: 'present', name: video, scale: 2 };
    await run(dir, 'batch', async session => {
      await assert.rejects(session.send(command), /service/i);
      assert.equal(fs.existsSync(video), false);
    });
    await run(dir, 'service', async session => {
      await assert.rejects(session.send({ ...command, everyNSteps: 2 }), /every/i);
      const started = await session.send(command);
      assert.equal(started.recording, true);
      await assert.rejects(session.send({ action: 'frozen', mode: 'off' }), /stop present recording/i);
      const status = () => session.send({ action: 'record', mode: 'status' });
      assert.equal((await status()).presents, 0);
      await session.step(20);
      const count = (await status()).presents;
      assert.equal(count, 5);
      assert.equal((await status()).presents, count);
      const stopped = await session.send({ action: 'record', mode: 'off' });
      assert.equal(stopped.recording, false);
      const { streams } = JSON.parse(execFileSync('ffprobe', [
        '-v', 'error', '-show_streams', '-of', 'json', video,
      ], { encoding: 'utf8', timeout: 10000 }));
      const picture = streams.find(stream => stream.codec_type === 'video');
      const sound = streams.find(stream => stream.codec_type === 'audio');
      assert.deepEqual([picture.width, picture.height], [128, 128]);
      assert(Math.abs(Number(picture.duration) - stopped.duration) < 0.001);
      assert(Math.abs(Number(sound.duration) - stopped.duration) < 0.025);

      const { frames } = JSON.parse(execFileSync('ffprobe', [
        '-v', 'error', '-select_streams', 'v:0', '-show_frames',
        '-show_entries', 'frame=best_effort_timestamp_time', '-of', 'json', video,
      ], { encoding: 'utf8', timeout: 10000 }));
      assert.equal(frames.length, count + 2, 'includes the initial screen and terminal frame');
      const times = frames.map(frame => Math.round(Number(frame.best_effort_timestamp_time) * 1000));
      const gaps = times.slice(2, 6).map((time, i) => time - times[i + 1]);
      // Service time includes a few retired blocks on top of each Sleep.
      [0, 40, 105, 65].forEach((delay, i) => {
        assert(Math.abs(gaps[i] - delay) <= 2, `guest present gaps: ${gaps.join(', ')} ms`);
      });
      const hashes = execFileSync('ffmpeg', [
        '-v', 'error', '-i', video, '-map', '0:v:0', '-fps_mode', 'passthrough',
        '-f', 'framemd5', 'pipe:1',
      ], { encoding: 'utf8', timeout: 10000 }).split('\n')
        .filter(line => /^\d+,/.test(line)).map(line => line.split(',').pop().trim());
      assert.equal(new Set(hashes.slice(1, 6)).size, count, 'each primary color reaches the recording');
    });
    console.log('PASS frozen service clock records consecutive and delayed DirectDraw presents');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
