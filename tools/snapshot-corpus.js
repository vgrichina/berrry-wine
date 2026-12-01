#!/usr/bin/env node
// snapshot-corpus.js -- run the snapshot VERIFY gate over the app corpus.
//
//   tl;dr
//   node tools/snapshot-corpus.js --out=DIR [--only=a,b] [--heavy] [--gl] [--list]
//   for each corpus row: tools/snapshot-verify.js --out=DIR/<row> --at=N --k=K
//     -- --app=<app> <args> --input=<route>
//   then DIR/corpus.json + DIR/corpus.md: PASS / REFUSE (part: reason) /
//   FAIL (first difference) / ERROR per row.
//   Rows with heavy:true are gameplay routes (minutes of CPU each); run them
//   on the bench box, not a laptop (--heavy includes them, default skips).
//   They save with B+ (slide to the first quiet batch): a gameplay route holds
//   buttons and the hold timer is a wall-clock refusal.
//   Rows with gl:true run the WebGL executor through --headless-gl (needs its
//   native deps and an awake display); --gl includes them.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const arg = (n, d) => { const a = process.argv.find(x => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const flag = n => process.argv.includes(`--${n}`);

const click = (x, y, at) => [`${at}:mousemove:${x}:${y}`, `${at + 40}:mousedown:${x}:${y}`, `${at + 80}:mouseup:${x}:${y}`];
const key = (vk, ch, at) => [`${at}:keydown:${vk}`, `${at + 10}:keypress:${ch}`];
const tap = (x, y, at) => [`${at}:mousemove:${x}:${y}`, `${at + 2}:mousedown:${x}:${y}`, `${at + 4}:mouseup:${x}:${y}`];

// Each row saves at `at` and compares at at+k. Input after `at` exercises the
// restored input path; routes are the ones tools/uop-game-ab.js measures.
const ROWS = [
  { id: 'sol', app: 'sol', at: 20, k: 30, input: [...tap(200, 200, 30), ...tap(260, 220, 40)] },
  { id: 'notepad', app: 'notepad', at: 30, k: 30, input: [...key(72, 104, 35), ...key(73, 105, 45)] },
  { id: 'mspaint', app: 'mspaint', at: 30, k: 30, input: [`35:mousemove:200:200`, `37:mousedown:200:200`, `40:mousemove:260:240`, `43:mouseup:260:240`] },
  { id: 'skifree', app: 'ski32', at: 30, k: 40, input: ['35:keydown:40', '45:keyup:40'] },
  { id: 'taipei', app: 'taipei', at: 30, k: 30, input: tap(200, 200, 35) },
  { id: 'win16-sol', app: 'sol16', at: 40, k: 30, input: tap(200, 200, 45), class: 'Win16' },
  { id: 'win16-winmine', app: 'winmine16', at: 40, k: 30, input: tap(30, 70, 45), class: 'Win16' },
  { id: 'd3d-boids', app: 'dx_boids', at: 60, k: 30, class: 'D3D' },
  { id: 'd3d-twist', app: 'dx_twist', at: 60, k: 30, class: 'D3D' },
  { id: 'ddraw-donuts', app: 'dx_donuts', at: 60, k: 30, class: 'DirectDraw' },
  { id: 'audio-winamp-mod', app: 'winamp_mod', at: 60, k: 40, class: 'audio' },
  // SDL's waveOut stream (CALLBACK_FUNCTION): saved with a WAVEHDR queued on
  // the guest clock, so its WHDR_DONE and callback land after the restore.
  // wDSound streams the intro through DSBCAPS_CTRLPOSITIONNOTIFY buffers (three
  // positions each, a guest refill thread waiting on the events). At 620 one
  // voice's notify is active; the "AudBuffer error in lock" box (re-notes,
  // pre-existing, also without snapshot flags) follows near 622, and 635 is a
  // LoadLibrary yield, so the compare point stays at 630.
  { id: 'audio-slavezero-dsnotify', app: 'slave_zero_demo', at: 620, k: 10, heavy: true, class: 'audio',
    live: 'dsnotify', exact: true, args: ['--batch-size=200000'] },
  { id: 'audio-lmarbles-waveout', app: 'lmarbles_108', at: 1000, k: 200, class: 'audio', live: 'waveout', exact: true },
  // Saved mid-track: AoE's menu plays open.mid through MCI sequencer with
  // MCI_NOTIFY (play near batch ~2900 at these settings); `live` checks the
  // saved device is 'playing', `exact` that the save did not slide.
  { id: 'audio-aoe1-mci', app: 'aoe1', at: 3500, k: 300, class: 'audio', live: 'mci', exact: true,
    args: ['--batch-size=64000', '--tick-ms-per-batch=16'] },
  { id: 'spelunky_classic', app: 'spelunky_classic', at: 300, k: 60, args: ['--batch-size=20000'], heavy: true },
  { id: 'heroes2_demo', app: 'heroes2_demo', at: 1700, k: 120, heavy: true,
    args: ['--batch-size=20000', '--repaint-every=50'],
    input: ['400:click:535:225', '700:click:528:68', '1200:click:283:373',
      '1700:click:508:193', '1725:click:425:85', '1745:click:610:379', '1755:click:238:239', '1795:click:421:81'] },
  { id: 'heroes3_demo', app: 'heroes3_demo', at: 4100, k: 100, heavy: true,
    args: ['--screen=800x600', '--batch-size=200000', '--thread-slices=1', '--tick-ms-per-batch=100', '--repaint-every=50'],
    input: ['700:mousedown:400:300', '702:mouseup:400:300', '1300:mousedown:400:300', '1302:mouseup:400:300',
      '1900:mousedown:400:300', '1902:mouseup:400:300', '2500:mousedown:400:300', '2502:mouseup:400:300',
      '3500:mousedown:650:80', '3502:mouseup:650:80', '4050:mousedown:400:414', '4052:mouseup:400:414',
      '4160:mousemove:5:300'] },
  { id: 'diablo', app: 'diablo_shareware', at: 2900, k: 120, heavy: true,
    args: ['--batch-size=200000', '--tick-ms-per-batch=50', '--repaint-every=20'],
    input: [...click(320, 213, 1000), ...click(420, 298, 1300), ...click(348, 446, 1600),
      ...key(71, 103, 1900), ...key(65, 97, 1950), ...key(76, 108, 2000), ...click(348, 446, 2200),
      ...click(450, 230, 2950)] },
  { id: 'starcraft_shareware', app: 'starcraft_shareware', at: 1750, k: 120, heavy: true,
    args: ['--no-threads', '--batch-size=20000'],
    input: ['100:focus-main-window', '120:keydown:27', '125:keyup:27',
      '670:mousemove:320:240', '675:mousedown:320:240', '685:mouseup:320:240',
      '990:mousemove:320:240', '995:mousedown:320:240', '1005:mouseup:320:240',
      '1140:mousemove:545:393', '1145:mousedown:545:393', '1155:mouseup:545:393',
      '1540:mousemove:198:261', '1545:mousedown:198:261', '1555:mouseup:198:261'] },
  { id: 'red_alert_95_demo', app: 'red_alert_95_demo', at: 1500, k: 120, heavy: true, args: ['--batch-size=20000'] },
  // 50000-block batches, as docs/re-notes/hexen2-demo.md's route: at 20000 the
  // demo is still behind its startup dialog at batch 860 (37 API calls).
  { id: 'gl-hexen2', app: 'hexen2_demo', at: 800, k: 60, heavy: true, class: 'GL', args: ['--gl-renderer=software', '--batch-size=50000'] },
  { id: 'glide-nfs2se', app: 'nfs2se_glide_demo', at: 800, k: 60, heavy: true, class: 'Glide', args: ['--batch-size=20000'] },
  { id: 'audio-moorhuhn3', app: 'moorhuhn_3', at: 1750, k: 100, heavy: true, class: 'audio',
    args: ['--batch-size=200000'],
    input: ['1450:mousedown:320:240', '1453:mouseup:320:240', '1700:mousedown:320:240', '1703:mouseup:320:240',
      ...tap(320, 200, 1760)] },
  { id: 'threads-smoke', app: 'sol', at: 20, k: 30, args: ['--threads'], class: 'threads' },
  // Live guest-thread Workers, adopted one SNAP each (S8). --threads-serial:
  // parallel Workers interleave by wall clock, so only a serial schedule
  // replays the same way twice.
  { id: 'threads-winamp', app: 'winamp_mod', at: 60, k: 40, args: ['--threads', '--threads-serial'], class: 'threads' },
  { id: 'threads-diablo', app: 'diablo_shareware', at: 2900, k: 120, heavy: true, class: 'threads',
    args: ['--threads', '--threads-serial', '--batch-size=200000', '--tick-ms-per-batch=50', '--repaint-every=20'],
    input: [...click(320, 213, 1000), ...click(420, 298, 1300), ...click(348, 446, 1600),
      ...key(71, 103, 1900), ...key(65, 97, 1950), ...key(76, 108, 2000), ...click(348, 446, 2200),
      ...click(450, 230, 2950)] },
  // The WebGL executor (S10: journal keyframe + replay, no readback). gl:true
  // rows need --headless-gl's native deps and an awake display (caffeinate
  // -dimsu on a Mac); --gl selects them.
  { id: 'glide-nfs2se-webgl', app: 'nfs2se_glide_demo', at: 800, k: 60, heavy: true, gl: true, class: 'Glide/WebGL',
    args: ['--batch-size=20000', '--headless-gl'] },
  { id: 'gl-hexen2-webgl', app: 'hexen2_demo', at: 800, k: 60, heavy: true, gl: true, class: 'GL/WebGL',
    args: ['--gl-renderer=software', '--batch-size=50000', '--headless-gl'] },
  // D3D IM and D3D9 on the same journal. Pawn shows its board by surface
  // uploads (draws=0); Spelunky Classic HD draws (shaders, ~1100 draws by
  // batch 53600, its first Present is near batch 51000).
  { id: 'd3dim-flip3dtl-webgl', app: 'dx_flip3dtl', at: 60, k: 30, gl: true, class: 'D3DIM/WebGL', args: ['--headless-gl'] },
  { id: 'd3d9-pawn-webgl', app: 'pawn', at: 8000, k: 300, heavy: true, gl: true, class: 'D3D9/WebGL',
    args: ['--headless-gl', '--d3d9-programmable'] },
  { id: 'd3d9-spelunkyhd-webgl', app: 'spelunky_classic_hd', at: 53000, k: 600, heavy: true, gl: true, class: 'D3D9/WebGL',
    args: ['--screen=1024x768', '--tick-ms-per-batch=5', '--stuck-after=0', '--headless-gl'] },
];

// A row with `live` must save WHILE that state is live: the saved `audio`
// part is decoded and searched, so a row whose save point drifted to a quiet
// batch (or whose route stopped reaching the state) FAILs instead of passing
// on nothing. A row with `exact` never slides, heavy or not.
//   dsnotify  a DirectSound voice with active notify positions
//   mci       an MCI device in state 'playing' (sequencer, waveaudio, cdaudio)
//   waveout   a waveOut header queued on the guest clock (WHDR_DONE not yet due)
const LIVE = {
  dsnotify: o => !!(o.notify && o.notify.active === true && Array.isArray(o.notify.entries) && o.notify.entries.length),
  mci: o => o.state === 'playing' && typeof o.type === 'string',
  waveout: o => Array.isArray(o.waveDoneQueue) && o.waveDoneQueue.length > 0 &&
    o.waveScheduledHeaders instanceof Map && o.waveScheduledHeaders.size > 0,
};
function liveInSnapshot(file, kind) {
  const format = require('../lib/snapshot/format');
  const codec = require('../lib/snapshot/codec');
  const ch = format.readSnapshot(file).find(c => c.tag === 'HOST' && c.id === 'audio');
  if (!ch) return 'no audio part in the snapshot';
  // HOST chunk = '{"v":N}' NUL encodeHost(...) (lib/snapshot/session.js splitHost)
  const { json, blobs } = format.decodeHost(ch.data.subarray(ch.data.indexOf(0) + 1));
  // Views of guest memory decode over a stand-in buffer (lazily zero-filled,
  // never read here): only the host-side state is searched.
  const root = codec.decode(json, blobs, { memory: new ArrayBuffer(2 ** 32), revive: t => t });
  const seen = new Set(), test = LIVE[kind];
  let hits = 0;
  const walk = v => {
    if (!v || typeof v !== 'object' || seen.has(v) || ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return;
    seen.add(v);
    if (test(v)) hits++;
    if (v instanceof Map) for (const [a, b] of v) { walk(a); walk(b); }
    else if (v instanceof Set || Array.isArray(v)) for (const x of v) walk(x);
    else for (const k of Object.keys(v)) walk(v[k]);
  };
  walk(root);
  return hits ? null : `nothing ${kind} live in the saved audio part`;
}

if (flag('list')) { for (const r of ROWS) console.log(r.id, r.app, r.at, r.k, r.heavy ? 'heavy' : ''); process.exit(0); }
const out = arg('out', null);
if (!out) { console.error('usage: snapshot-corpus.js --out=DIR [--only=a,b] [--heavy] [--gl]'); process.exit(3); }
const only = arg('only', null) && new Set(arg('only').split(','));
const rows = ROWS.filter(r => only ? only.has(r.id) : (!r.heavy || flag('heavy')) && (!r.gl || flag('gl')));
fs.mkdirSync(out, { recursive: true });
const results = [];
for (const r of rows) {
  const dir = path.join(out, r.id);
  const runArgs = [`--app=${r.app}`, ...(r.args || []), ...(r.input && r.input.length ? [`--input=${r.input.join(',')}`] : [])];
  const t0 = Date.now();
  const p = spawnSync(process.execPath, [path.join(__dirname, 'snapshot-verify.js'), `--out=${dir}`,
    `--at=${r.at}`, `--k=${r.k}`, '--xlog', ...(r.heavy && !r.exact ? ['--slide'] : []), `--timeout=${arg('timeout', '1800')}`, '--', ...runArgs],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
  let v = {};
  try { v = JSON.parse(fs.readFileSync(path.join(dir, 'verdict.json'), 'utf8')); } catch (_) { v = { status: 'ERROR', reason: (p.stderr || p.stdout || '').slice(-400) }; }
  const row = { id: r.id, app: r.app, class: r.class || '2D', at: r.at, k: r.k, status: v.status,
    detail: v.reason || (v.diffs || []).join('; ') || '', savedAt: v.savedAt, bytes: v.snapshotBytes,
    firstDivergence: v.firstDivergence ? v.firstDivergence.A[3] + ' | ' + v.firstDivergence.C[3] : undefined,
    seconds: Math.round((Date.now() - t0) / 1000) };
  // gl rows: the WebGL executor must have run (a [gps] stats line in both A
  // and C) and must report readbacks=0 -- a restore that reads pixels back
  // from the GPU fails the row even when the frames match.
  if (r.gl && row.status === 'PASS') {
    for (const run of ['A', 'C']) {
      let log = '';
      try { log = fs.readFileSync(path.join(dir, `${run}.log`), 'utf8'); } catch (_) {}
      const counts = [...log.matchAll(/^\[gps\] .*\breadbacks=(\d+)/gm)].map(m => Number(m[1]));
      if (!counts.length) { row.status = 'FAIL'; row.detail = `${run}: no [gps] stats line (WebGL executor not used)`; break; }
      if (counts.some(n => n > 0)) { row.status = 'FAIL'; row.detail = `${run}: GPU readbacks=${Math.max(...counts)}`; break; }
    }
  }
  if (r.live && row.status === 'PASS') {
    let why;
    try { why = liveInSnapshot(path.join(dir, 'S.wasnap'), r.live); } catch (e) { why = `live check: ${e.message}`; }
    if (why) { row.status = 'FAIL'; row.detail = why; } else row.detail = `${r.live} live at the save`;
  }
  if (r.exact && row.status === 'PASS' && row.savedAt !== r.at) {
    row.status = 'FAIL'; row.detail = `saved at ${row.savedAt}, not the exact batch ${r.at}`;
  }
  results.push(row);
  console.log(`${row.id.padEnd(22)} ${String(row.status).padEnd(7)} ${row.seconds}s ${row.detail.slice(0, 200)}`);
  fs.writeFileSync(path.join(out, 'corpus.json'), JSON.stringify(results, null, 1));
}
const md = ['| row | app | class | save@ | +k | verdict | snapshot | detail |', '|---|---|---|---:|---:|---|---:|---|',
  ...results.map(r => `| ${r.id} | ${r.app} | ${r.class} | ${r.savedAt ?? r.at} | ${r.k} | ${r.status} | ` +
    `${r.bytes ? (r.bytes / 1e6).toFixed(1) + ' MB' : ''} | ${(r.detail || '').replace(/\|/g, '/').slice(0, 240)} |`)];
fs.writeFileSync(path.join(out, 'corpus.md'), md.join('\n') + '\n');
