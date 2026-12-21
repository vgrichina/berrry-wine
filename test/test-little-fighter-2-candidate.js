#!/usr/bin/env node

// End-to-end gate for the original Little Fighter 2 v1.9 installer. The
// proprietary freeware package remains a local/gitignored fixture, so this
// test is intentionally outside run-all.sh and skips when it is absent.

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { PNG } = require('pngjs');
const { diffPng } = require('../tools/png-diff');
const { startControlSession } = require('./control-session');

const ROOT = path.join(__dirname, '..');
const RUN = path.join(__dirname, 'run.js');
const CANDIDATE_ROOT = path.join(__dirname, 'binaries', 'candidates',
  'little-fighter-2-installer');
const INSTALLER = path.join(CANDIDATE_ROOT, 'lf2_v19.exe');
const DEBUG_WEB_DIR = path.join(CANDIDATE_ROOT, 'installed');
const INSTALLER_SHA256 = '1e4e93510fc47ac636c918cdde97c645e02bcac611ec9d3181f4ecaf9733b819';
const GAME_SHA256 = '41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251';

// The installed index is part of the original stock package. Never reduce it.
const STOCK_DATA_SHA256 = 'e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70';

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(filename) {
  return crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex');
}

function runCli(args) {
  const result = spawnSync('node', [RUN, ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const output = `${result.stdout || ''}${result.stderr || ''}`;
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`CLI exited ${result.status}${result.signal ? ` (${result.signal})` : ''}\n${output.slice(-8000)}`);
  }
  if (/UNIMPLEMENTED API:|\*\*\* CRASH|RuntimeError|LinkError/i.test(output)) {
    throw new Error(`CLI compatibility failure\n${output.slice(-8000)}`);
  }
  return output;
}

function imageStats(filename) {
  const png = PNG.sync.read(fs.readFileSync(filename));
  const colors = new Set();
  let nonBlack = 0;
  for (let i = 0; i < png.data.length; i += 4) {
    const r = png.data[i], g = png.data[i + 1], b = png.data[i + 2], a = png.data[i + 3];
    if (a && (r || g || b)) nonBlack++;
    if (a) colors.add((r << 16) | (g << 8) | b);
  }
  return { png, width: png.width, height: png.height, colors: colors.size, nonBlack };
}

function walkFiles(root, relative = '') {
  const rows = [];
  for (const entry of fs.readdirSync(path.join(root, relative), { withFileTypes: true })) {
    const child = path.join(relative, entry.name);
    if (entry.isDirectory()) rows.push(...walkFiles(root, child));
    else if (entry.isFile()) rows.push(child);
  }
  return rows;
}

function prepareDebugWeb(installRoot, destinationRoot = DEBUG_WEB_DIR) {
  // Replace directory entries atomically: a previous payload may be hardlinked.
  function replaceFile(filename, bytes) {
    const temporary = `${filename}.lf2-${crypto.randomUUID()}`;
    try {
      fs.writeFileSync(temporary, bytes, { flag: 'wx' });
      assert(fs.statSync(temporary).nlink === 1, 'LF2 staging file is not private');
      fs.renameSync(temporary, filename);
    } finally {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
  }
  fs.mkdirSync(destinationRoot, { recursive: true });
  for (const relative of walkFiles(installRoot)) {
    if (relative === 'lf2_v19.exe' || relative.startsWith(`windows${path.sep}`)) continue;
    const destination = path.join(destinationRoot, relative);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    replaceFile(destination, fs.readFileSync(path.join(installRoot, relative)));
  }
  const files = walkFiles(destinationRoot)
    .filter(relative => relative !== '.wine-assembly-browser.json')
    .sort((a, b) => a.localeCompare(b))
    .map(relative => ({
      url: relative.split(path.sep).join('/'),
      vfsPath: `c:\\${relative.split(path.sep).join('\\')}`,
    }));
  replaceFile(path.join(destinationRoot, '.wine-assembly-browser.json'),
    `${JSON.stringify({ schemaVersion: 1, files }, null, 2)}\n`);
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function runGameplay(gameExe, screenshotDir) {
  const menuPath = path.join(screenshotDir, 'menu.png');
  const frameAPath = path.join(screenshotDir, 'gameplay-a.png');
  const frameBPath = path.join(screenshotDir, 'gameplay-b.png');
  const useRegisteredApp = process.env.PREPARE_LF2_DEBUG_WEB === '1';
  const args = [
    RUN,
    useRegisteredApp ? '--app=little_fighter_2' : `--exe=${gameExe}`,
    ...(useRegisteredApp ? [] : ['--vfs-include=**/*']),
    '--screen=1024x768',
    // Deterministic acceptance clock; this is not a normal-play speed test.
    '--clock=batch',
    '--tick-ms-per-batch=200',
    '--batch-size=100000',
    '--control-stdin',
    '--frozen',
    '--max-seconds=300',
    '--quiet-api',
    '--quiet-blocks',
    '--no-build',
  ];
  const session = startControlSession(args, { cwd: ROOT, idPrefix: 'lf', ackTimeoutMs: 45000 });
  const { send } = session;
  let exitStepError = null;

  // Short stepped bursts cap continuous CPU use. Between bursts the frozen
  // CLI blocks on stdin and executes no emulator work.
  async function stepTotal(count, chunk = 25) {
    let remaining = count;
    while (remaining > 0) {
      const n = Math.min(chunk, remaining);
      const reply = await send({ action: 'step', n });
      assert(reply.ran === n,
        `LF2 requested ${n} steps but ran ${reply.ran}: ${JSON.stringify(reply)}\n${session.output().slice(-5000)}`);
      remaining -= n;
      if (remaining) await sleep(40);
    }
  }

  async function pulse(vk, downSteps = 3, upSteps = 5) {
    await send(`keydown:${vk}`);
    await stepTotal(downSteps, downSteps);
    await send(`keyup:${vk}`);
    await stepTotal(upSteps, upSteps);
  }

  try {
    const stock = await send({ action: 'eval', code: `[...ctx.vfs.files].filter(([p]) => p.toLowerCase().endsWith(${JSON.stringify('\\data\\data.txt')})).map(([, f]) => Array.from(f.data))` });
    assert(stock.length === 1 && stock[0].length === 3445 && crypto.createHash('sha256').update(Buffer.from(stock[0])).digest('hex') === STOCK_DATA_SHA256,
      'LF2 gameplay did not mount the complete original stock index');
    console.log(`PASS original stock VFS: 3445 bytes, ${STOCK_DATA_SHA256}`);
    await stepTotal(2, 2);
    await send('mousemove:400:313');
    await stepTotal(1, 1);
    await send('mousedown:400:313');
    await stepTotal(1, 1);
    await send('mouseup:400:313');
    await stepTotal(5, 5);

    // The complete stock profile needs all sprite sheets, not the old three-fighter subset.
    await stepTotal(4500);
    const regions = require('../lib/region-map.generated');
    const surfaces = await send({ action: 'eval', code: `(() => { const v = new DataView(memory.buffer); let n = 0; for (let p = ${regions.BASE.DX_OBJECTS}; p < ${regions.BASE.DX_OBJECTS + regions.SIZE.DX_OBJECTS}; p += 32) if (v.getUint32(p, true) === 2 && v.getUint32(p + 4, true) > 0) n++; return n; })()` });
    assert(surfaces >= 245, `LF2 stock sheets did not finish loading: ${surfaces} live surfaces`);
    console.log(`PASS original stock capacity: ${surfaces} live surfaces`);
    await send({ action: 'png', path: menuPath });
    const menu = imageStats(menuPath);
    assert(menu.width === 1024 && menu.height === 768 && menu.colors > 200,
      `LF2 mode menu did not render: ${menu.width}x${menu.height}, ${menu.colors} colors, ${menu.nonBlack} nonblack pixels`);

    await pulse(13); // VS mode.
    for (let i = 0; i < 3; i++) await pulse(13); // P3 joins, picks fighter/team.
    for (let i = 0; i < 3; i++) await pulse(83); // P2 attack: join/fighter/team.
    await stepTotal(180);
    await pulse(39); // One computer player.
    await pulse(13);
    await pulse(13); // CPU fighter.
    await pulse(13); // CPU team.
    await pulse(38); // Overlay selection: Reset Random -> Reset All.
    await pulse(38); // Reset All -> Fight.
    await pulse(13);
    // The fight starts immediately, but LF2 leaves only player labels visible
    // during its opening countdown. Wait for the actual fighter sprites.
    await stepTotal(180);

    await send({ action: 'png', path: frameAPath });
    await send('keydown:39'); // P3 right.
    await stepTotal(12, 6);
    await send('keydown:13'); // P3 attack.
    await stepTotal(5, 5);
    await send('keyup:13');
    await send('keyup:39');
    await stepTotal(8, 4);
    await send({ action: 'png', path: frameBPath });

    const a = imageStats(frameAPath);
    const b = imageStats(frameBPath);
    for (const [label, stats] of [['first', a], ['second', b]]) {
      assert(stats.width === 1024 && stats.height === 768,
        `LF2 ${label} combat frame was ${stats.width}x${stats.height}`);
      assert(stats.nonBlack > 400000 && stats.colors > 1000,
        `LF2 ${label} frame was not textured combat: ${stats.colors} colors, ${stats.nonBlack} nonblack pixels`);
    }
    const frameDiff = diffPng(a.png, b.png);
    assert(!frameDiff.sizeMismatch, 'cannot compare differently sized LF2 frames');
    const changed = frameDiff.changed;
    assert(changed > 50000,
      `LF2 fighters/arena did not advance after movement and attack: ${changed} pixels`);
    assert(!/UNIMPLEMENTED API:|\*\*\* CRASH|RuntimeError|LinkError/i.test(session.output()),
      `LF2 hit a compatibility failure\n${session.output().slice(-8000)}`);

    await send('keydown:27');
    await send('keyup:27');
    // ESC may exit before replying to the step that consumes it. Require the
    // actual guest exit and drained child instead of issuing a host Quit.
    const exitStep = send({ action: 'step', n: 5 }).catch(error => { exitStepError = error; });
    let timer;
    const code = await Promise.race([session.exited, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('LF2 did not exit after ordinary ESC')), 10000);
    })]).finally(() => clearTimeout(timer));
    await exitStep;
    if (exitStepError) {
      assert(/^run\.js exited before replying to \S+ \(exit 0\)$/.test(exitStepError.message),
        `LF2 exit step failed: ${exitStepError.message}`);
      console.log(`LF2 final step ACK absent after exit: ${exitStepError.message}`);
    }
    assert(/\[Exit\] code=0/.test(session.output()), 'LF2 did not report ordinary guest exit 0');
    assert(code === 0 && session.child.signalCode === null &&
      session.child.stdout.readableEnded && session.child.stderr.readableEnded,
      `LF2 gameplay CLI exited ${code}\n${session.output().slice(-8000)}`);
    console.log('PASS ordinary ESC: guest exit 0, child exit 0, stdout/stderr drained');
    return { a, b, changed, frameAPath, frameBPath };
  } catch (error) {
    if (session.child.exitCode === null && session.child.signalCode === null) session.child.kill('SIGTERM');
    const killTimer = setTimeout(() => session.child.kill('SIGKILL'), 2000);
    await session.exited.finally(() => clearTimeout(killTimer));
    throw error;
  } finally {
    fs.writeFileSync(path.join(screenshotDir, 'gameplay.log'), session.output());
    fs.writeFileSync(path.join(screenshotDir, 'gameplay-process.json'), `${JSON.stringify({
      args, pid: session.child.pid, exitCode: session.child.exitCode,
      signal: session.child.signalCode, stdoutEOF: session.child.stdout.readableEnded,
      stderrEOF: session.child.stderr.readableEnded, exitStepError: exitStepError?.message || null,
    }, null, 2)}\n`);
  }
}

async function main() {
  if (!fs.existsSync(INSTALLER)) {
    console.log('SKIP LF2 candidate: fetch with node tools/fetch-candidate-corpus.js --id=little-fighter-2-installer');
    return;
  }
  assert(sha256(INSTALLER) === INSTALLER_SHA256, 'LF2 installer hash does not match the pinned v1.9 package');

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-lf2-candidate-'));
  const inputRoot = path.join(temp, 'input');
  const installRoot = path.join(temp, 'installed-vfs');
  const screenshotDir = process.env.LF2_SCREENSHOT_DIR ||
    path.join(ROOT, 'build', 'little-fighter-2-candidate');
  const installerPng = path.join(screenshotDir, 'installer-finished.png');
  fs.mkdirSync(inputRoot, { recursive: true });
  fs.mkdirSync(screenshotDir, { recursive: true });
  fs.copyFileSync(INSTALLER, path.join(inputRoot, 'lf2_v19.exe'));

  try {
    const installedSeed = String(process.env.LF2_INSTALLED_ROOT || '').trim();
    if (installedSeed) {
      console.log(`Little Fighter 2 candidate stage 1/2: reusing installed debug seed ${installedSeed}`);
      fs.cpSync(installedSeed, installRoot, { recursive: true });
    } else {
      console.log('Little Fighter 2 candidate stage 1/2: running original installer...');
      const installerOutput = runCli([
        `--exe=${path.join(inputRoot, 'lf2_v19.exe')}`,
        '--screen=800x600',
        '--batch-size=10000',
        '--max-batches=9000',
        '--max-seconds=300',
        '--repaint-every=1000',
        '--stuck-after=9000',
        '--no-close',
        '--quiet-api',
        '--quiet-blocks',
        '--no-build',
        '--input=0:wait-title:Welcome:500,1:click:490:469,' +
          '2:wait-title:Directory:500,3:click:490:469,' +
          '4:wait-title:Confirmation:500,5:click:490:469,' +
          '6:wait-title-dump-stop:Install_Program_-_End:8000:lf2',
        `--save-vfs=${installRoot}`,
        `--png=${installerPng}`,
      ]);
      assert(/wait-title: matched "Install Program - End"/.test(installerOutput),
        `LF2 installer did not reach its completion page\n${installerOutput.slice(-8000)}`);
      assert(/successfully installed/i.test(installerOutput),
        `LF2 installer did not report success\n${installerOutput.slice(-8000)}`);
      const installer = imageStats(installerPng);
      assert(installer.width === 800 && installer.height === 600 && installer.colors > 10,
        `LF2 completion page was not visibly rendered: ${installer.width}x${installer.height}, ${installer.colors} colors`);
      console.log(`PASS installer: ${installer.width}x${installer.height}, ${installer.colors} colors`);
    }

    const gameExe = path.join(installRoot, 'lf2.exe');
    for (const [relative, minBytes] of [
      ['lf2.exe', 3800000], ['uninstal.exe', 60000], ['readme.txt', 7000],
      [path.join('data', 'data.txt'), 3000], [path.join('bg', 'sys', 'thv', 'bg.dat'), 100],
    ]) {
      const filename = path.join(installRoot, relative);
      assert(fs.existsSync(filename), `LF2 installer omitted ${relative}`);
      assert(fs.statSync(filename).size >= minBytes, `LF2 installer truncated ${relative}`);
    }
    assert(sha256(gameExe) === GAME_SHA256, 'LF2 installer produced an unexpected game executable');
    assert(sha256(path.join(installRoot, 'data', 'data.txt')) === STOCK_DATA_SHA256,
      'LF2 installer index differs from the complete original stock profile');
    const readme = fs.readFileSync(path.join(installRoot, 'readme.txt'), 'latin1');
    assert(/Copyright 1999-2002[\s\S]*Marti Wong and Starsky Wong[\s\S]*All rights reserved/i.test(readme),
      'LF2 installed readme omitted its copyright notice');
    if (process.env.PREPARE_LF2_DEBUG_WEB === '1') {
      prepareDebugWeb(installRoot);
      console.log(`prepared debug web payload: ${path.relative(ROOT, DEBUG_WEB_DIR)}`);
    }

    console.log('Little Fighter 2 candidate stage 2/2: driving frozen VS combat...');
    const gameplay = await runGameplay(gameExe, screenshotDir);
    console.log(`PASS gameplay: ${gameplay.a.colors}/${gameplay.b.colors} colors, ${gameplay.changed} changed pixels`);
    console.log(`PASS screenshots: ${gameplay.frameAPath} ${gameplay.frameBPath}`);
    console.log('Little Fighter 2 candidate: PASS 2/2');
  } finally {
    if (process.env.KEEP_LF2_CANDIDATE_TMP === '1') {
      console.log(`kept candidate artifacts: ${temp}`);
    } else {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  }
}

module.exports = { prepareDebugWeb };

if (require.main === module) main().catch(error => {
  console.error(`FAIL LF2 candidate: ${error.stack || error.message}`);
  process.exit(1);
});
