#!/usr/bin/env node
'use strict';
// Unit test for tools/perf-release-report.js: the release perf suite's
// verdicts (regressed / improved / same / void), its void rules, the history
// fold over several runs, and that the SVG/story renderers produce a
// self-contained block. Pure functions, no box, no wasm.
const assert = require('assert/strict');
const path = require('path');
const R = require(path.join(__dirname, '..', 'tools', 'perf-release-report.js'));

const workloads = [
  { id: 'g', group: 'game', window: [10, 20], what: 'game' },
  { id: 'micro', group: 'micro', kind: 'micro' },
];
const game = (build, rep, insns, cpu, extra = {}) => ({ build, workload: 'g', rep, group: 'game', exit: 0,
  perf: { instructions: insns, 'task-clock': cpu }, blocks: 100, apiCalls: 5, frameSha: 'aa', ...extra });
const micro = (build, rep, native, checksum = 'c1', check = 'ok') => ({ build, workload: 'micro', rep, group: 'micro',
  shapes: [{ shape: 'alu', nativeInsnPerInsn: native, dispatchesPerInsn: 1, blocksPerInsn: 0.1, nsPerInsn: 5, checksum, check }] });

// 1. A 5% instruction increase with a 0.1% band is a regression; CPU inside its floor is "same".
{
  const s = R.analyze({ workloads, rows: [game('baseline', 0, 1000e6, 100), game('baseline', 1, 1001e6, 104),
    game('candidate', 0, 1050e6, 101), game('candidate', 1, 1051e6, 102)] });
  const g = s.find(x => x.id === 'g');
  assert.equal(g.primary, 'instructions');
  assert.equal(g.verdict, 'regressed');
  assert.ok(Math.abs(g.compare.instructions.deltaPct - 4.995) < 0.01);
  assert.equal(g.compare.cpuMs.change, 'same');
}
// 2. Within 1%: same. Faster by 3%: improved.
{
  const same = R.analyze({ workloads, rows: [game('baseline', 0, 1000e6, 1), game('candidate', 0, 1005e6, 1)] });
  assert.equal(same[0].verdict, 'same');
  const imp = R.analyze({ workloads, rows: [game('baseline', 0, 1000e6, 1), game('candidate', 0, 970e6, 1)] });
  assert.equal(imp[0].verdict, 'improved');
}
// 3. A wide band raises the threshold: 3% delta inside a 2% band (threshold 4%) is same.
{
  const s = R.analyze({ workloads, rows: [game('baseline', 0, 1000e6, 1), game('baseline', 1, 1020e6, 1),
    game('candidate', 0, 1040e6, 1), game('candidate', 1, 1041e6, 1)] });
  assert.equal(s[0].verdict, 'same');
}
// 4. Void: reps disagree on the frame, the candidate draws a different frame, a rep failed.
{
  const nd = R.analyze({ workloads, rows: [game('baseline', 0, 1e9, 1), game('baseline', 1, 1e9, 1, { frameSha: 'bb' }), game('candidate', 0, 1e9, 1)] });
  assert.equal(nd[0].verdict, 'void');
  assert.match(nd[0].void[0], /baseline: frameSha differs between reps/);
  const changed = R.analyze({ workloads, rows: [game('baseline', 0, 1e9, 1), game('candidate', 0, 1e9, 1, { frameSha: 'cc' })] });
  assert.equal(changed[0].verdict, 'void');
  assert.match(changed[0].void.join(';'), /output changed: frameSha/);
  const failed = R.analyze({ workloads, rows: [game('baseline', 0, 1e9, 1), { build: 'candidate', workload: 'g', rep: 0, error: 'exit 1' }] });
  assert.equal(failed[0].verdict, 'void');
}
// 5. Micro: per-shape series; a wrong checksum against the baseline voids it; a failed check voids it.
{
  const s = R.analyze({ workloads, rows: [micro('baseline', 0, 80), micro('candidate', 0, 100)] });
  const m = s.find(x => x.id === 'micro/alu');
  assert.equal(m.primary, 'nativeInsnPerInsn');
  assert.equal(m.verdict, 'regressed');
  assert.equal(R.analyze({ workloads, rows: [micro('baseline', 0, 80), micro('candidate', 0, 60, 'c2')] })[0].verdict, 'void');
  assert.equal(R.analyze({ workloads, rows: [micro('baseline', 0, 80), micro('candidate', 0, 60, 'c1', 'wrong')] })[0].verdict, 'void');
}
// 6. History: two runs, three commits, ordered by commit date; latest run wins per commit.
{
  const run = (finishedAt, b, c, bv, cv) => ({ finishedAt, box: { cpuModel: 'X' },
    builds: { baseline: b, candidate: c },
    series: R.analyze({ workloads, rows: [game('baseline', 0, bv, 1), game('candidate', 0, cv, 1)] }) });
  const A = { commit: 'a'.repeat(40), label: 'r1', commitDate: '2026-11-01' };
  const B = { commit: 'b'.repeat(40), label: 'r2', commitDate: '2026-11-10' };
  const C = { commit: 'c'.repeat(40), label: 'main', commitDate: '2026-12-01' };
  const h = R.history([run('2026-12-02', B, C, 900e6, 800e6), run('2026-12-01', A, B, 1000e6, 950e6)], { boxCpu: 'X' });
  const g = h.find(x => x.id === 'g');
  assert.deepEqual(g.points.map(p => p.label), ['r1', 'r2', 'main']);
  assert.deepEqual(g.points.map(p => p.value), [1000e6, 900e6, 800e6]);
  const svg = R.svgChart(g);
  assert.match(svg, /^<svg viewBox=/);
  assert.doesNotMatch(svg, /lower is better/i);
  assert.equal((svg.match(/<circle/g) || []).length, 3);
  assert.ok(!g.points.some(p => p.workChanged));
  const D = { commit: 'd'.repeat(40), label: 'next', commitDate: '2026-12-05' };
  const r3 = { finishedAt: '2026-12-06', box: { cpuModel: 'X' }, builds: { baseline: C, candidate: D },
    series: R.analyze({ workloads, rows: [game('baseline', 0, 800e6, 1), game('candidate', 0, 700e6, 1, { frameSha: 'zz' })] }) };
  const g2 = R.history([run('2026-12-02', B, C, 900e6, 800e6), run('2026-12-01', A, B, 1000e6, 950e6), r3], { boxCpu: 'X' }).find(x => x.id === 'g');
  assert.deepEqual(g2.points.map(p => !!p.workChanged), [false, false, false, true]);
  assert.match(R.svgChart(g2), /stroke-dasharray/);
  const block = R.storyBlock({ generatedAt: '2026-12-10T00:00:00Z', box: 'X', series: h });
  assert.match(block, /^<!-- perf-history:start/);
  assert.match(block, /<!-- perf-history:end -->$/);
  assert.ok(!/<script/i.test(block), 'story block must be static');
}
// 7. Markdown summary has one table row per series.
{
  const series = R.analyze({ workloads, rows: [game('baseline', 0, 1e9, 1), game('candidate', 0, 1.1e9, 1), micro('baseline', 0, 80), micro('candidate', 0, 80)] });
  const md = R.summaryMarkdown({ series, reps: 1, wallSeconds: 300,
    box: { cpuModel: 'X', vcpu: 4, node: 'v24', v8: '13' },
    builds: { baseline: { label: 'r1', commit: 'a'.repeat(40), wasmBytes: 2048 }, candidate: { label: 'main', commit: 'b'.repeat(40), wasmBytes: 4096 } } });
  assert.match(md, /\| g \| instructions \| 1\.000 G \| 1\.100 G \| \+10\.00% \|/);
  assert.match(md, /\| micro\/alu \|/);
}
// 8. Step-pinned rows (docs/perf-comparable-design.md): primary is native
// instructions per counted step; equal guest branches = exact work, within 5% =
// equivalent (still compared), beyond = void; unequal steps = void.
{
  const pw = [{ id: 'p', group: 'game', class: 'gameplay', pin: { addr: '0x1', start: 10, frames: 100, maxBatches: 50 } }];
  const pinned = (build, insns, steps, branches, pages = {}) => ({ build, workload: 'p', rep: 0, group: 'game', exit: 0,
    perf: { instructions: insns, 'task-clock': 10 }, blocks: branches,
    pin: { framesCounted: steps, blocks: branches, openFrames: 10, openPages: pages, closePages: pages } });
  const exact = R.analyze({ workloads: pw, rows: [pinned('baseline', 100e6, 100, 5000, { a: '1', b: '2' }), pinned('candidate', 90e6, 100, 5000, { a: '1', b: '3' })] });
  assert.equal(exact[0].primary, 'instructionsPerStep');
  assert.equal(exact[0].builds.baseline.metrics.instructionsPerStep.median, 1e6);
  assert.equal(exact[0].work, 'exact');
  assert.equal(exact[0].class, 'gameplay');
  assert.equal(exact[0].verdict, 'improved');
  assert.deepEqual(exact[0].dataPages.open, { differ: 1, pages: 2 });
    const eq = R.analyze({ workloads: pw, rows: [pinned('baseline', 100e6, 100, 5000), pinned('candidate', 101e6, 100, 5150)] });
  assert.equal(eq[0].work, 'equivalent');
  assert.equal(eq[0].verdict, 'same');
  const diff = R.analyze({ workloads: pw, rows: [pinned('baseline', 100e6, 100, 5000), pinned('candidate', 50e6, 100, 2500)] });
  assert.equal(diff[0].work, 'different');
  assert.equal(diff[0].verdict, 'void');
  const near = R.analyze({ workloads: pw, rows: [pinned('baseline', 100e6, 100, 5000), pinned('candidate', 101e6, 101, 5050)] });
  assert.equal(near[0].work, 'equivalent');
  assert.equal(near[0].verdict, 'same');
  const steps = R.analyze({ workloads: pw, rows: [pinned('baseline', 100e6, 100, 5000), pinned('candidate', 100e6, 110, 5500)] });
  assert.equal(steps[0].verdict, 'void');
  const md = R.summaryMarkdown({ series: exact, reps: 1, wallSeconds: 1, box: { cpuModel: 'X', vcpu: 4, node: 'v24', v8: '13' },
    builds: { baseline: { label: 'r1', commit: 'a'.repeat(40), wasmBytes: 1 }, candidate: { label: 'main', commit: 'b'.repeat(40), wasmBytes: 1 } } });
  assert.match(md, /\| p \| instructionsPerStep \| 1\.00 M \| 0\.90 M \| -10\.00% \|.*improved \(exact work\)/);
  // History and story: a "work changed" void marks the candidate point; a game
  // with a `_steps` twin is charted by the twin only, pinned charts first.
  const B2 = { label: 'r1', commit: 'a'.repeat(40), commitDate: '2026-10-01' };
  const C2 = { label: 'r2', commit: 'b'.repeat(40), commitDate: '2026-10-02' };
  const steprun = { finishedAt: '2026-12-10', box: { cpuModel: 'X' }, builds: { baseline: B2, candidate: C2 },
    series: diff.map(s => ({ ...s, id: 'g_steps', group: 'game' })) };
  const hs = R.history([steprun], { boxCpu: 'X' });
  assert.equal(hs[0].class, 'gameplay');
  assert.deepEqual(hs[0].points.map(q => q.workChanged), [false, true]);
  const batch = { id: 'g', group: 'game', primary: 'instructions', points: [{ commit: 'a', label: 'r1', value: 1e9, workChanged: false }] };
  const other = { id: 'h', group: 'game', primary: 'instructions', points: batch.points };
  assert.deepEqual(R.storyGames([batch, other, ...hs]).map(x => x.id), ['g_steps', 'h']);
  const sb = R.storyBlock({ generatedAt: '2026-12-10', box: 'X', series: [batch, other, ...hs] });
  assert.deepEqual(hs[0].points.map(q => q.cpuMsPerStep), [0.1, 0.1]);
  assert.match(sb, /CPU ms per game step/);
  assert.equal((sb.match(/stroke-dasharray/g) || []).length, 2);
  assert.doesNotMatch(sb, /lower is better|<img/i);
  const legacy = { ...hs[0], points: hs[0].points.map(({ cpuMsPerStep, ...p }) => p) };
  assert.doesNotMatch(R.storyBlock({ series: [legacy] }), /CPU ms per game step/);
  assert.match(sb, /M instructions per game step/);
  assert.doesNotMatch(sb, /aria-label="g: /);
}
// 9. Every gameplay/intro workload names its guest clock (run.js's default
// changed batch -> service on 2026-11-10 and changed what a StarCraft step
// does); a step twin inherits its base's args. The shipped file passes.
{
  const wl = (extra = {}) => [{ id: 'g', group: 'game', class: 'gameplay', args: ['--app=x', '--branch-clock'], ...extra },
    { id: 'g_steps', from: 'g', class: 'gameplay', pin: { addr: '0x1', start: 1, frames: 2, maxBatches: 3 } },
    { id: 'm', group: 'micro', class: 'micro', kind: 'micro' }, { id: 's', group: 'startup', class: 'startup', args: ['--app=y'] }];
  assert.throws(() => R.validateWorkloads(wl()), /no explicit guest clock.*: g, g_steps$/);
  assert.throws(() => R.validateWorkloads([{ id: 'i', class: 'intro', args: ['--app=z'] }]), /: i$/);
  assert.throws(() => R.validateWorkloads([{ id: 'i', class: 'intro', args: ['--tick-ms-per-batch='] }]), /: i$/);
  assert.equal(R.validateWorkloads(wl({ args: ['--app=x', '--tick-ms-per-batch=200', '--branch-clock'] })), true);
  assert.equal(R.validateWorkloads(wl({ args: ['--app=x', '--clock=service'] })), true);
  assert.deepEqual(R.resolveWorkloads(wl({ args: ['--tick-ms-per-batch=200'] }))[1].args, ['--tick-ms-per-batch=200']);
  assert.throws(() => R.resolveWorkloads([{ id: 't', from: 'nope' }]), /unknown workload nope/);
  const shipped = JSON.parse(require('fs').readFileSync(path.join(__dirname, '..', 'tools', 'perf-release-workloads.json'), 'utf8')).workloads;
  assert.equal(R.validateWorkloads(shipped), true);
}
// 10. History drops points measured under an older definition of the workload
// (here: before the clock pin), so a changed route or clock never charts as an
// earlier value of the same series.
{
  const A = { commit: 'a'.repeat(40), label: 'r1', commitDate: '2026-11-01' };
  const B = { commit: 'b'.repeat(40), label: 'r2', commitDate: '2026-11-10' };
  const C = { commit: 'c'.repeat(40), label: 'main', commitDate: '2026-12-01' };
  const old = workloads.map(w => ({ ...w, args: ['--branch-clock'] }));
  const pinned = workloads.map(w => ({ ...w, args: ['--tick-ms-per-batch=200', '--branch-clock'] }));
  const run = (finishedAt, b, c, bv, cv, wls) => ({ finishedAt, box: { cpuModel: 'X' }, builds: { baseline: b, candidate: c }, workloads: wls,
    series: R.analyze({ workloads: wls, rows: [game('baseline', 0, bv, 1), game('candidate', 0, cv, 1)] }) });
  const h = R.history([run('2026-12-01', A, B, 1000e6, 1900e6, old), run('2026-12-02', B, C, 1900e6, 1800e6, old),
    run('2026-12-03', B, C, 1100e6, 1000e6, pinned)], { boxCpu: 'X' }).find(x => x.id === 'g');
  assert.deepEqual(h.points.map(p => [p.label, p.value]), [['r2', 1100e6], ['main', 1000e6]]);
  // Runs from before workloads were recorded, and unchanged definitions, still count.
  const legacy = R.history([{ ...run('2026-12-01', A, B, 1000e6, 950e6, old), workloads: undefined },
    run('2026-12-02', B, C, 950e6, 900e6, old)], { boxCpu: 'X' }).find(x => x.id === 'g');
  assert.deepEqual(legacy.points.map(p => p.label), ['r1', 'r2', 'main']);
}
{ // A run whose jobs mostly failed never reaches the append-only history (2027-01-02: 56 of 68 failed, still published).
  const { publishBlocker } = require('../tools/perf-release-suite');
  const ok = {}, bad = { error: 'no perf' };
  assert.equal(publishBlocker({ rows: [ok, ok, bad] }), null);
  assert.equal(publishBlocker({ rows: [ok, bad, bad] }), '2 of 3 jobs failed');
  assert.equal(publishBlocker({ rows: [] }), '0 of 0 jobs failed');
}
{ // The daily run: games once, the cheap noisy groups twice, flagged workloads once more.
  const { planJobs, confirmJobs } = require('../tools/perf-release-suite');
  const B = [{ role: 'baseline' }, { role: 'candidate' }];
  const wl = [{ id: 'g', group: 'game' }, { id: 'm', group: 'micro' }];
  const count = (jobs, id) => jobs.filter(j => j.workload === id).length;
  const daily = planJobs(wl, B, 2, 1);
  assert.deepEqual([count(daily, 'g'), count(daily, 'm')], [2, 4]);
  assert.equal(count(planJobs(wl, B, 2), 'g'), 4);
  const rows = [{ workload: 'g', rep: 0 }, { workload: 'm', rep: 1 }];
  const flagged = [{ workload: 'g', verdict: 'same' }, { workload: 'm', verdict: 'regressed' }, { workload: 'm', verdict: 'improved' }, { workload: 'g', verdict: 'void' }];
  assert.deepEqual(confirmJobs(flagged, rows, B), 
    [2, 3].flatMap(rep => ['baseline', 'candidate'].map(build => ({ build, workload: 'm', rep }))));
  const { lastRecorded, perfLog, perfChart, WORKLOADS } = require('../tools/perf-daily');
  const r = (finishedAt, commit, rows) => ({ finishedAt, rows, builds: { candidate: { commit } } });
  assert.equal(lastRecorded([r('2027-01-01', 'old', [{}]), r('2027-01-03', 'void', [{ error: 'x' }]), r('2027-01-02', 'good', [{}])]), 'good');
  const one = (finishedAt, rows) => ({ finishedAt, rows, builds: { baseline: { label: 'A' }, candidate: { label: 'B' } },
    series: [{ id: 'heroes3', verdict: 'regressed', primary: 'instructions', compare: { instructions: { deltaPct: 4.25 } }, builds: { candidate: { metrics: { instructions: { median: 52e9 } } } } }] });
  const logRows = perfLog([one('2027-01-01T10:00:00Z', [{}]), one('2027-01-02T10:00:00Z', [{ error: 'x' }])]).split('\n').filter(l => l.startsWith('| 20'));
  assert.match(logRows[0], /2027-01-02 10:00 .*run failed \(1 of 1 jobs\)/);
  assert.match(logRows[1], /heroes3 \+4\.3% .*52\.0 G/);
  const P = (date, value) => ({ date, value });
  const svg = perfChart({ series: [{ id: 'heroes3', points: [P('2027-01-03T09:00:00Z', 60), P('2027-01-01T09:00:00Z', 200), P('2027-01-02T09:00:00Z', 100), P('2027-01-03T10:00:00Z', 50)] },
    { id: 'warcraft3', points: [P('2027-01-03T09:00:00Z', 5)] }] });
  assert.equal((svg.match(/<circle/g) || []).length, 3); // one point a day
  assert.match(svg, />25%<\/text>/); // the day's last build, against the first
  assert(!svg.includes('Warcraft III'));
  const ids = new Set(JSON.parse(require('fs').readFileSync(path.join(__dirname, '..', 'tools', 'perf-release-workloads.json'), 'utf8')).workloads.map(w => w.id));
  assert.deepEqual(WORKLOADS.filter(id => !ids.has(id)), []);
}
console.log('PASS test-perf-release-report');
