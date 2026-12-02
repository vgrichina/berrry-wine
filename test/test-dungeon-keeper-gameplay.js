#!/usr/bin/env node
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const { startControlSession } = require('./control-session');

const ROOT = path.join(__dirname, '..');
const PACKAGE = path.join(ROOT, 'test/binaries/win98-games-a-d',
  'Dungeon Keeper Demo-SWonly');
const INSTALLER = path.join(PACKAGE, 'KDDATA.EXE');
const INSTALLED = path.join(PACKAGE, 'installed');
const EXE = path.join(INSTALLED, 'KEEPER95.EXE');
const OUT = process.env.DUNGEON_KEEPER_CAPTURE_DIR ||
  path.join(ROOT, 'build/dungeon-keeper-gameplay');

// Opt-in diagnostics own a NEW directory, including its captures. mkdir is
// deliberately non-recursive: existing directories, files and symlinks fail
// before any child starts or any existing capture can be removed.
function prepareOutput({ diagnosticsDir, captureDir = OUT } = {}) {
  if (diagnosticsDir === undefined) {
    fs.rmSync(captureDir, { recursive: true, force: true });
    fs.mkdirSync(captureDir, { recursive: true });
    return { out: captureDir, diagnostics: null };
  }
  assert(typeof diagnosticsDir === 'string' && diagnosticsDir.trim(),
    'diagnostics destination must be a nonempty path to a new directory');
  const directory = path.resolve(diagnosticsDir);
  fs.mkdirSync(directory);
  const out = path.join(directory, 'captures');
  fs.mkdirSync(out);
  const fds = Object.fromEntries(['stdout.log', 'stderr.log', 'ledger.jsonl'].map(name =>
    [name, fs.openSync(path.join(directory, name), 'wx')]));
  let sequence = 0;
  const record = entry => fs.writeSync(fds['ledger.jsonl'], JSON.stringify({ sequence: ++sequence, ...entry }) + '\n');
  return { out, diagnostics: {
    record,
    attach(session) {
      const metadata = { pid: session.child.pid ?? null, exit: null, close: null,
        stdoutEnded: false, stderrEnded: false, errors: [] };
      for (const stream of ['stdout', 'stderr']) {
        session.child[stream].on('data', data => fs.writeSync(fds[`${stream}.log`], data));
        session.child[stream].on('end', () => { metadata[`${stream}Ended`] = true; });
        session.child[stream].on('error', error => metadata.errors.push({ stream, message: error.message }));
      }
      session.child.on('error', error => metadata.errors.push({ stream: 'child', message: error.message }));
      session.child.on('exit', (code, signal) => { metadata.exit = { code, signal }; });
      session.child.on('close', (code, signal) => { metadata.close = { code, signal }; });
      return metadata;
    },
    finish(metadata) {
      for (const fd of Object.values(fds)) fs.closeSync(fd);
      fs.writeFileSync(path.join(directory, 'closure.json'), JSON.stringify(metadata, null, 2) + '\n', { flag: 'wx' });
    },
  } };
}

async function runGameplay({ out, diagnostics = null, startSession = startControlSession }) {
  let session;
  let metadata = { pid: null, exit: null, close: null };
  let failure = null;
  let cleanupError = null;
  let lastObservedBatch = null;
  const record = entry => { if (diagnostics) diagnostics.record(entry); };
  let quitAttempted = false;
  try {
    session = startSession([
      'test/run.js', '--app=dungeon_keeper_demo', '--control-stdin', '--frozen',
      '--max-batches=1000000', '--max-seconds=240', '--batch-size=200000',
      '--tick-ms-per-batch=100', '--repaint-every=1', '--screen=640x480',
      '--quiet-api', '--quiet-blocks', '--no-build', '--no-close',
    ], { cwd: ROOT, idPrefix: 'dk-game-' });
    if (diagnostics) metadata = diagnostics.attach(session);
    const raw = session;
    let request = 0;
    session = {
      ...raw,
      async send(command) {
        const id = ++request;
        record({ kind: 'request', request: id, command, lastObservedBatch });
        try {
          const value = await raw.send(command);
          const observedBatch = Number.isInteger(value?.batch) ? value.batch : null;
          if (observedBatch !== null) lastObservedBatch = observedBatch;
          record({ kind: 'reply', request: id, value, observedBatch });
          return value;
        } catch (error) {
          record({ kind: 'reply-error', request: id, error: error.message });
          throw error;
        }
      },
      step: n => session.send({ action: 'step', n }),
      async quit(options) {
        quitAttempted = true;
        record({ kind: 'quit-request', options: options || {}, lastObservedBatch });
        try {
          const code = await raw.quit(options);
          record({ kind: 'quit-complete', code });
          return code;
        } catch (error) {
          record({ kind: 'quit-error', error: error.message });
          throw error;
        }
      },
    };
    await play(session, out, record, () => lastObservedBatch);
  } catch (error) {
    failure = error;
  } finally {
    if (session) {
      try {
        if (!quitAttempted) await session.quit({ ignoreReplyError: true });
      } catch (error) {
        cleanupError = error;
      }
      // exited resolves on close, after exit AND pipe drain, not a quit ACK.
      // Join it even when the quit request itself failed.
      await session.exited;
    }
    try {
      if (diagnostics) diagnostics.finish({ ...metadata,
        failure: failure ? { name: failure.name, message: failure.message, stack: failure.stack } : null,
        cleanupError: cleanupError?.message || null,
      });
    } catch (error) {
      cleanupError = cleanupError || error;
    }
  }
  // Keep the original assertion as the primary failure, even if cleanup fails.
  if (failure) {
    if (cleanupError) failure.diagnosticsCleanupError = cleanupError;
    throw failure;
  }
  if (cleanupError) throw cleanupError;
}

function sha256(filename) {
  return crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex');
}

function stats(png) {
  const colors = new Set();
  let nonBlack = 0;
  let bright = 0;
  let red = 0;
  let orange = 0;
  let bottomOrange = 0;
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const i = (y * png.width + x) * 4;
      const r = png.data[i];
      const g = png.data[i + 1];
      const b = png.data[i + 2];
      colors.add(`${r >> 3},${g >> 3},${b >> 3}`);
      if (r + g + b > 30) nonBlack++;
      if (r + g + b > 500) bright++;
      if (r > 70 && r > g * 1.4 && r > b * 1.3) red++;
      if (r > 140 && g > 45 && g < 170 && b < 70) {
        orange++;
        if (y >= 350 && x >= 140) bottomOrange++;
      }
    }
  }
  return { colors: colors.size, nonBlack, bright, red, orange, bottomOrange };
}

function changedPixels(a, b) {
  assert.strictEqual(a.width, b.width);
  assert.strictEqual(a.height, b.height);
  let changed = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const delta = Math.abs(a.data[i] - b.data[i]) +
      Math.abs(a.data[i + 1] - b.data[i + 1]) +
      Math.abs(a.data[i + 2] - b.data[i + 2]);
    if (delta > 30) changed++;
  }
  return changed;
}

async function main() {
  if (!fs.existsSync(INSTALLER)) {
    console.log('SKIP  Dungeon Keeper demo source package is absent');
    return;
  }
  assert(fs.existsSync(EXE),
    'original Dungeon Keeper installer output is absent; run node tools/install-dungeon-keeper-demo.js');
  assert.strictEqual(sha256(INSTALLER),
    'f121c2f77583e35a258617308f609aefbd73ca249974e3cdbac7520c4cdda92a');
  assert.strictEqual(sha256(EXE),
    '4d3cd6a7866520f360288b08440e0f20379b4b39216a9576c388e42fcdf72c84');
  assert.strictEqual(sha256(path.join(INSTALLED, 'LEVELS/MAP00001.DAT')),
    '57f068b16b43b42e268bcf03794a966debb1bf0524f6a4ce2d1f875cb60c7fa9');

  const diagnosticsDir = process.env.DUNGEON_KEEPER_DIAGNOSTICS_DIR;
  assert(!(diagnosticsDir !== undefined && process.env.DUNGEON_KEEPER_CAPTURE_DIR !== undefined),
    'use DUNGEON_KEEPER_DIAGNOSTICS_DIR alone; captures go inside its new directory');
  await runGameplay(prepareOutput({ diagnosticsDir }));
}

async function play(session, out, record, observedBatch) {
  const capture = async name => {
    const filename = path.join(out, `${name}.png`);
    await session.send({ action: 'png', path: filename });
    const png = PNG.sync.read(fs.readFileSync(filename));
    record({ kind: 'capture', name, filename, lastObservedBatch: observedBatch(), stats: stats(png) });
    return { filename, png };
  };

    await session.step(20);
    let menu = null;
    for (let stage = 0; stage < 20 && !menu; stage++) {
      await session.send('keydown:27');
      await session.send('keypress:27');
      await session.send('di-keydown:27');
      await session.step(1);
      await session.send('keyup:27');
      await session.send('di-keyup:27');
      await session.step(9);
      const candidate = await capture('menu-probe');
      const s = stats(candidate.png);
      if (s.nonBlack > 260000 && s.bright > 5000 && s.red > 28000) menu = candidate;
    }
    assert(menu, `Dungeon Keeper main menu was not reached:\n${session.output().slice(-5000)}`);
    fs.copyFileSync(menu.filename, path.join(out, 'main-menu.png'));

    // Relative mouse motion controls the game's software cursor. Small steps
    // are intentional: the game applies its own sensitivity and clipping.
    await session.send('mousemove:172:116');
    await session.step(1);
    for (let i = 0; i < 20; i++) {
      await session.send('relmousemove:-10:-10');
      await session.step(1);
    }
    for (let i = 0; i < 5; i++) {
      await session.send('relmousemove:0:-10');
      await session.step(1);
    }
    const hover = await capture('new-game-hover');
    assert(changedPixels(menu.png, hover.png) > 1000,
      'relative mouse input did not highlight Start New Game');

    // The menu takes Win32 button messages while reading cursor motion from
    // DirectInput. Click at the renderer's unchanged host point so no false
    // DirectInput delta is introduced.
    const pointer = await session.send({
      action: 'eval', code: '({x:renderer._mouseX|0,y:renderer._mouseY|0})',
    });
    await session.send(`mousedown:${pointer.x}:${pointer.y}`);
    await session.step(3);
    await session.send(`mouseup:${pointer.x}:${pointer.y}`);
    await session.step(1);

    let dungeon = null;
    for (let stage = 0; stage < 14 && !dungeon; stage++) {
      await session.step(10);
      const candidate = await capture('dungeon-probe');
      const s = stats(candidate.png);
      if (s.colors > 160 && s.nonBlack > 190000 && s.nonBlack < 255000 &&
          s.bright < 2000 && s.bottomOrange < 2000) {
        dungeon = candidate;
      }
    }
    assert(dungeon, `Dungeon Keeper did not load its playable level:\n${session.output().slice(-5000)}`);
    fs.copyFileSync(dungeon.filename, path.join(out, 'dungeon-live.png'));

    await session.send('di-keydown:39');
    await session.step(8);
    const tutorial = await capture('dungeon-tutorial');
    await session.send('di-keyup:39');
    await session.step(2);

    const dungeonStats = stats(dungeon.png);
    const tutorialStats = stats(tutorial.png);
    const changed = changedPixels(dungeon.png, tutorial.png);
    assert(tutorialStats.bottomOrange > 3000,
      `the live level did not expose its tutorial UI (${JSON.stringify(tutorialStats)})`);
    assert(changed > 30000,
      `the dungeon did not advance into the tutorial (${changed} changed pixels)`);
    assert(!/RuntimeError|unreachable|FATAL:/.test(session.output()),
      `Dungeon Keeper trapped:\n${session.output().slice(-5000)}`);

    const code = await session.quit();
    assert.strictEqual(code, 0, session.output().slice(-5000));
    console.log(`PASS  Dungeon Keeper installer payload reached live gameplay: ${JSON.stringify(dungeonStats)}`);
    console.log(`PASS  Dungeon Keeper tutorial advanced: ${changed} changed pixels`);
    console.log(`PASS  Dungeon Keeper screenshots: ${out}`);
}

if (require.main === module) main().catch(error => {
  console.error(error.stack || error);
  if (error.diagnosticsCleanupError) console.error('Diagnostics/cleanup:', error.diagnosticsCleanupError);
  process.exitCode = 1;
});

module.exports = { prepareOutput, runGameplay };
