#!/usr/bin/env node

// End-to-end gameplay gate for Pixel's original Cave Story 1.0.0.6 package.
// The Japanese freeware payload is local/gitignored, so this candidate-only
// test skips when the corpus has not been fetched and stays outside run-all.

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { PNG } = require('pngjs');
const { diffPng } = require('../tools/png-diff');
const { startControlSession } = require('./control-session');

const ROOT = path.join(__dirname, '..');
const RUN = path.join(__dirname, 'run.js');
// --app=cave_story_en runs the same gate on the Aeon Genesis English build.
const APP = (process.argv.find(arg => arg.startsWith('--app=')) || '--app=cave_story').slice(6);
const LAYOUTS = {
  cave_story: { candidate: 'cave-story', fileRoot: 'doukutsu' },
  cave_story_en: { candidate: 'cave-story-en', fileRoot: 'CaveStory' },
};
const LAYOUT = LAYOUTS[APP];
if (!LAYOUT) throw new Error('unknown Cave Story app: ' + APP);
const CANDIDATE_ROOT = path.join(__dirname, 'binaries', 'candidates', LAYOUT.candidate);
const EXE = path.join(CANDIDATE_ROOT, LAYOUT.fileRoot, 'Doukutsu.exe');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function imageStats(filename) {
  const png = PNG.sync.read(fs.readFileSync(filename));
  const colors = new Set();
  for (let i = 0; i < png.data.length; i += 4) {
    if (!png.data[i + 3]) continue;
    colors.add((png.data[i] << 16) | (png.data[i + 1] << 8) | png.data[i + 2]);
  }
  return { png, width: png.width, height: png.height, colors: colors.size };
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
  if (!fs.existsSync(EXE)) {
    console.log('SKIP Cave Story candidate: fetch with node tools/fetch-candidate-corpus.js --id=' + LAYOUT.candidate);
    return;
  }
  for (const relative of ['data/Title.pbm', 'data/MyChar.pbm', 'data/Stage/Cave.pxm']) {
    assert(fs.existsSync(path.join(CANDIDATE_ROOT, LAYOUT.fileRoot, relative)),
      `Cave Story candidate is missing ${relative}`);
  }

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-cave-story-candidate-'));
  const probePath = process.env.CAVE_STORY_PROBE || path.join(temp, 'probe.png');
  const frameAPath = path.join(temp, 'gameplay-a.png');
  const frameBPath = process.env.CAVE_STORY_SCREENSHOT || path.join(temp, 'gameplay-b.png');
  const session = startControlSession([
    RUN,
    '--app=' + APP,
    '--screen=800x600',
    '--batch-size=100000',
    '--control-stdin',
    '--max-seconds=240',
    '--quiet-api',
    '--quiet-blocks',
    '--repaint-every=2000',
  ], { cwd: ROOT, idPrefix: 'c' });
  const { send } = session;

  async function waitFor(description, probe, ms) {
    const deadline = Date.now() + ms;
    let last;
    while (Date.now() < deadline) {
      last = await probe();
      if (last) return last;
      await sleep(1000);
    }
    throw new Error(`timed out waiting for ${description}; last=${JSON.stringify(last)}\n${session.output().slice(-6000)}`);
  }

  async function pulse(vk, gap = 300) {
    await send(`keydown:${vk}`);
    await sleep(120);
    await send(`keyup:${vk}`);
    await sleep(gap);
  }

  try {
    // Cave Story synthesizes its Organya samples during startup. The process is
    // live while LOADING is displayed; wait on the richer title palette rather
    // than guessing how many interpreter batches synthesis will take.
    const title = await waitFor('the Cave Story title screen', async () => {
      await send(`png:${probePath}`);
      const stats = imageStats(probePath);
      const bytes = fs.statSync(probePath).size;
      return stats.width === 800 && stats.height === 600 && stats.colors >= 10 &&
        bytes >= 7000 && bytes <= 10000 ? stats : null;
    }, 210000);

    await pulse(90, 1000); // Z selects the highlighted New Game entry.
    await pulse(90, 700);
    await pulse(90, 700);
    await waitFor('the opening in-engine scene', async () => {
      await send(`png:${probePath}`);
      const stats = imageStats(probePath);
      return stats.colors >= 20 ? stats : null;
    }, 20000);

    // Z advances dialogue as well as jumping. Extra pulses are harmless once
    // control is returned and avoid depending on Japanese typewriter timing.
    for (let i = 0; i < 16; i++) await pulse(90, 300);

    const room = await waitFor('the playable First Cave room', async () => {
      await send(`png:${probePath}`);
      const stats = imageStats(probePath);
      return fs.statSync(probePath).size > 60000 && stats.colors >= 25 ? stats : null;
    }, 30000);

    await send(`png:${frameAPath}`);
    await send('keydown:39'); // right
    await sleep(300);
    await send('keydown:90'); // jump
    await sleep(500);
    await send('keyup:90');
    await sleep(1200);
    await send(`png:${frameBPath}`);
    await send('keyup:39');

    const a = imageStats(frameAPath);
    const b = imageStats(frameBPath);
    assert(a.colors >= 25 && b.colors >= 25,
      `Cave Story gameplay palette regressed: ${a.colors}/${b.colors} colors`);
    const frameDiff = diffPng(a.png, b.png);
    assert(!frameDiff.sizeMismatch, 'cannot compare differently sized Cave Story frames');
    const changed = frameDiff.changed;
    assert(changed > 1000,
      `Cave Story did not move after right+jump input: ${changed} changed pixels`);
    assert(!/UNIMPLEMENTED API:|\*\*\* CRASH|RuntimeError|LinkError/i.test(session.output()),
      `Cave Story hit a compatibility failure\n${session.output().slice(-8000)}`);

    const code = await session.quit();
    assert(code === 0, `Cave Story CLI exited ${code}\n${session.output().slice(-8000)}`);
    console.log(`PASS Cave Story gameplay: ${title.colors}/${room.colors} title/room colors, ${changed} changed pixels`);
    console.log(`PASS Cave Story screenshot: ${frameBPath}`);
  } catch (error) {
    await session.quit({ ignoreReplyError: true });
    throw error;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(`FAIL Cave Story candidate: ${error.stack || error.message}`);
  process.exit(1);
});
