'use strict';
// tl;dr: the pure half of the release perf suite. Turns the runner's raw rows
// into per-workload series with medians, noise bands, correctness verdicts and a
// candidate-vs-baseline delta; renders the "vs previous release" markdown, the
// history charts (inline SVG, no libraries) for the perf-history page and the
// story section. No I/O here, so test/test-perf-release-report.js covers it.
//
// Metric policy (docs/perf-suite.md):
//   primary  instructions:u retired inside the measured window. Regression = delta > max(1%, 2 x band).
//   cpu      task-clock ms inside the window (all threads). Moves with box
//            load; regression = delta > max(3%, 2 x band).
//   band     the larger max-min spread (as % of median) of either build's reps.
// A series is VOID when its own reps disagree (frame hash, API calls, guest
// blocks, micro checksum: the work was not fixed) or when the candidate's
// output differs from the baseline's (the builds did different work, so a delta
// compares nothing). Void rows keep their per-build values for history.

const INSN_MIN_PCT = 1;
const CPU_MIN_PCT = 3;
// Step-pinned rows: guest branches per window may differ by this much and the
// row still compares per step, marked EQUIVALENT rather than EXACT.
const PIN_BRANCH_EPS = 5;
// ...and the counted steps may differ by this much (run()-granular edges).
const PIN_STEP_EPS = 1;

// How many of the EXE's writable 4 KB pages differ between the builds' first
// reps at each window edge. Evidence only: identical guest execution still
// differs in a few emulator-chosen values (heap/DLL addresses, handles).
function pageDiff(samples, builds) {
  const [x, y] = builds.map(b => (samples[b] || []).find(s => !s.error && s.pages));
  if (!x || !y) return null;
  const out = {};
  for (const edge of ['open', 'close']) {
    const a = x.pages[edge], b = y.pages[edge];
    if (!a || !b) continue;
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    let diff = 0;
    for (const k of keys) if (a[k] !== b[k]) diff++;
    out[edge] = { differ: diff, pages: keys.size };
  }
  return out;
}

const median = xs => {
  const v = xs.filter(x => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const spreadPct = xs => {
  const v = xs.filter(x => Number.isFinite(x));
  const m = median(v);
  return v.length > 1 && m ? ((Math.max(...v) - Math.min(...v)) / m) * 100 : 0;
};
const allEqual = xs => xs.every(x => x === xs[0]);

// Flatten one runner row into { seriesId -> { metrics, identity } } entries.
function rowSamples(row, workload) {
  const out = [];
  if (row.error) {
    out.push({ id: row.workload, group: row.group || workload?.group, error: row.error });
    return out;
  }
  if (row.group === 'micro' && row.shapes) {
    for (const s of row.shapes) {
      const id = `micro/${s.shape}`;
      if (s.error || s.unsupported) { out.push({ id, group: 'micro', error: s.error || s.unsupported }); continue; }
      out.push({ id, group: 'micro', unit: 'native insn per x86 insn', primary: 'nativeInsnPerInsn',
        metrics: { nativeInsnPerInsn: s.nativeInsnPerInsn ?? null, cyclesPerInsn: s.cyclesPerInsn ?? null,
          dispatchesPerInsn: s.dispatchesPerInsn, blocksPerInsn: s.blocksPerInsn, cpuNsPerInsn: s.nsPerInsn },
        identity: { checksum: s.checksum, check: s.check } });
    }
    return out;
  }
  if (workload?.kind === 'tool' && row.result) {
    const r = row.result;
    if (r.cpuSamples) {
      for (const [arm, samples] of Object.entries(r.cpuSamples)) {
        out.push({ id: `micro/raster-${arm}`, group: 'micro', unit: 'CPU ms per 640x480 frame', primary: 'cpuMs',
          metrics: { cpuMs: median(samples) }, identity: { output: r.outputs?.[arm]?.pixels || null } });
      }
    } else if (Array.isArray(r)) {
      for (const s of r) {
        const slug = String(s.shape).toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        out.push({ id: `micro/gdi-${slug}`, group: 'micro', unit: 'ms per blit', primary: 'cpuMs',
          metrics: { cpuMs: s.medianMs }, identity: {} });
      }
    }
    return out;
  }
  const p = row.perf || {};
  const cpuMs = p['task-clock'] ?? (row.winUserMs !== undefined ? row.winUserMs + row.winSysMs : null);
  if (workload?.pin && row.pin) {
    // Step-pinned (docs/perf-comparable-design.md): the work unit is one game
    // step; edges are run()-granular, so divide by the steps actually counted.
    const steps = row.pin.framesCounted;
    const per = v => (v !== null && v !== undefined && steps ? v / steps : null);
    const insn = p.instructions ?? null;
    out.push({ id: row.workload, group: row.group || workload?.group, cls: workload.class,
      primary: insn !== null ? 'instructionsPerStep' : 'cpuMsPerStep',
      unit: `per game step, steps ${workload.pin.start}..${workload.pin.start + workload.pin.frames}`,
      metrics: { instructionsPerStep: per(insn), cpuMsPerStep: per(cpuMs), instructions: insn, cpuMs,
        branchesPerStep: per(row.pin.blocks), apiCallsPerStep: per(row.pin.apiCalls ?? null), nativePerGuestBranch: insn !== null && row.pin.blocks ? insn / row.pin.blocks : null },
      identity: { pinSteps: steps, pinOpen: row.pin.openFrames, guestBranches: row.pin.blocks ?? null },
      pages: { open: row.pin.openPages || null, close: row.pin.closePages || null } });
    return out;
  }
  const metrics = { instructions: p.instructions ?? null, cpuMs, cycles: p.cycles ?? null,
    branchMisses: p['branch-misses'] ?? null, blocks: row.blocks ?? null, apiCalls: row.apiCalls ?? null };
  if (workload?.perApiCall && row.apiCalls) {
    metrics.instructionsPerApiCall = metrics.instructions !== null ? metrics.instructions / row.apiCalls : null;
  }
  out.push({ id: row.workload, group: row.group || workload?.group, primary: metrics.instructions !== null ? 'instructions' : 'cpuMs',
    unit: workload?.window ? `batches ${workload.window[0]}..${workload.window[1]}` : `whole process to batch ${workload?.maxBatches}`,
    metrics, identity: { frameSha: row.frameSha || null, apiCalls: row.apiCalls ?? null, blocks: row.blocks ?? null } });
  return out;
}

function analyze({ rows, workloads, builds = ['baseline', 'candidate'] }) {
  const W = Object.fromEntries(workloads.map(w => [w.id, w]));
  const by = new Map();
  for (const row of rows) {
    for (const s of rowSamples(row, W[row.workload])) {
      if (!by.has(s.id)) by.set(s.id, { id: s.id, group: s.group, cls: s.cls, workload: row.workload, unit: s.unit, primary: s.primary, samples: {} });
      const e = by.get(s.id);
      if (s.unit) e.unit = s.unit;
      if (s.primary) e.primary = s.primary;
      (e.samples[row.build] ||= []).push(s);
    }
  }
  const series = [];
  for (const e of by.values()) {
    const out = { id: e.id, group: e.group, workload: e.workload, what: W[e.workload]?.what || '', unit: e.unit,
      primary: e.primary, builds: {}, void: [], verdict: null };
    for (const b of builds) {
      const ss = e.samples[b] || [];
      const errs = ss.filter(s => s.error);
      const ok = ss.filter(s => !s.error);
      const metrics = {};
      for (const k of Object.keys(ok[0]?.metrics || {})) {
        const vals = ok.map(s => s.metrics[k]);
        metrics[k] = { values: vals, median: median(vals), bandPct: spreadPct(vals) };
      }
      const identity = {};
      for (const k of Object.keys(ok[0]?.identity || {})) {
        const vals = ok.map(s => s.identity[k]);
        identity[k] = allEqual(vals) ? vals[0] : vals;
        if (!allEqual(vals) && k !== 'check') out.void.push(`${b}: ${k} differs between reps (${vals.join(' / ')})`);
      }
      if (identity.check && identity.check !== 'ok') out.void.push(`${b}: check failed: ${[].concat(identity.check).join(' / ')}`);
      if (errs.length) out.void.push(`${b}: ${errs.length} rep(s) failed: ${errs[0].error}`);
      if (!ss.length) out.void.push(`${b}: not measured`);
      out.builds[b] = { reps: ss.length, okReps: ok.length, metrics, identity };
    }
    const [B, C] = builds.map(b => out.builds[b]);
    if (e.cls) out.class = e.cls;
    if (B && C && B.okReps && C.okReps) {
      // Step-pinned rows: the same steps must have been counted; the guest
      // branches executed over them (architectural under --branch-clock) decide
      // EXACT (equal: the same x86 execution) vs EQUIVALENT (within
      // PIN_BRANCH_EPS: the same game steps, slightly different guest work, e.g.
      // a spin the newer build parks). Beyond that the steps did different work.
      // Edges are run()-granular, so the counted steps may overshoot K by a
      // few; compare branches PER STEP unless the step counts are equal.
      const xb = B.identity.guestBranches, yb = C.identity.guestBranches;
      const xs = B.identity.pinSteps, ys = C.identity.pinSteps;
      if (xb !== undefined && yb !== undefined && !Array.isArray(xb) && !Array.isArray(yb) && xb && yb && xs && ys
        && !Array.isArray(xs) && !Array.isArray(ys)) {
        const stepsPct = Math.abs(ys - xs) / xs * 100;
        if (stepsPct > PIN_STEP_EPS) out.void.push(`work changed: steps counted baseline ${xs} vs candidate ${ys}`);
        const ratio = (yb / ys) / (xb / xs);
        out.branchDeltaPct = (ratio - 1) * 100;
        out.work = xb === yb && xs === ys ? 'exact' : Math.abs(out.branchDeltaPct) <= PIN_BRANCH_EPS ? 'equivalent' : 'different';
        if (out.work === 'different') out.void.push(`work changed: guest branches per step baseline ${(xb / xs).toFixed(0)} vs candidate ${(yb / ys).toFixed(0)} (${out.branchDeltaPct.toFixed(1)}%)`);
        const pg = pageDiff(e.samples, builds);
        if (pg) out.dataPages = pg;
      }
      for (const k of ['frameSha', 'apiCalls', 'checksum', 'output']) {
        const x = B.identity[k], y = C.identity[k];
        if (x !== undefined && x !== null && y !== undefined && y !== null && JSON.stringify(x) !== JSON.stringify(y)) {
          out.void.push(`output changed: ${k} baseline ${x} vs candidate ${y}`);
        }
      }
      const cmp = {};
      for (const k of Object.keys(B.metrics)) {
        const bm = B.metrics[k].median, cm = C.metrics[k]?.median;
        if (bm === null || cm === null || cm === undefined || !bm) continue;
        const band = Math.max(B.metrics[k].bandPct, C.metrics[k].bandPct);
        const deltaPct = ((cm - bm) / bm) * 100;
        const floor = k === 'cpuMs' || k === 'cpuNsPerInsn' ? CPU_MIN_PCT : INSN_MIN_PCT;
        // noisePct: a workload known to vary more than its reps may show.
        const threshold = Math.max(floor, 2 * band, W[e.workload]?.noisePct || 0);
        cmp[k] = { deltaPct, bandPct: band, thresholdPct: threshold,
          change: deltaPct > threshold ? 'regressed' : deltaPct < -threshold ? 'improved' : 'same' };
      }
      out.compare = cmp;
      const p = cmp[out.primary];
      out.verdict = out.void.length ? 'void' : p ? p.change : 'void';
      if (!p && !out.void.length) out.void.push('no primary metric');
    } else out.verdict = 'void';
    series.push(out);
  }
  const order = { game: 0, startup: 1, micro: 2 };
  series.sort((a, b) => (order[a.group] ?? 9) - (order[b.group] ?? 9) || a.id.localeCompare(b.id));
  return series;
}

// ----------------------------------------------------------------- markdown --
const fmtVal = (k, v) => {
  if (v === null || v === undefined) return '-';
  if (k === 'instructions' || k === 'cycles') return `${(v / 1e9).toFixed(3)} G`;
  if (k === 'cpuMs') return `${v >= 100 ? v.toFixed(0) : v.toFixed(2)} ms`;
  if (k === 'instructionsPerApiCall') return v.toFixed(0);
  if (k === 'instructionsPerStep') return `${(v / 1e6).toFixed(2)} M`;
  return v >= 100 ? v.toFixed(0) : v.toFixed(2);
};
const fmtDelta = c => (c ? `${c.deltaPct >= 0 ? '+' : ''}${c.deltaPct.toFixed(2)}%` : '-');

function summaryMarkdown(result) {
  const { builds, series, box } = result;
  const b = builds.baseline, c = builds.candidate;
  const L = [];
  L.push(`### Performance vs previous release: ${c.label} vs ${b.label}`);
  L.push('');
  L.push(`Box: ${box.cpuModel} (${box.vcpu} vCPU), Node ${box.node}, V8 ${box.v8}. ` +
    `Baseline \`${b.commit.slice(0, 9)}\`, candidate \`${c.commit.slice(0, 9)}\`. ` +
    `${result.reps} reps per build, suite wall time ${(result.wallSeconds / 60).toFixed(1)} min.`);
  L.push('');
  L.push('Compare runs with equivalent work and output. **Instructions** counts native user-space instructions retired. A drop alone cannot establish a speedup because instruction costs vary. **CPU** measures processor time across threads. The suite flags changes beyond twice the noise band with a minimum threshold of 1% for instructions and 3% for CPU time. ' +
    'Micro rows are native instructions per guest x86 instruction. "void" means the work was not identical (reps disagreed, or the candidate produced different output), so no delta is claimed.');
  L.push('');
  L.push('| workload | primary | baseline | candidate | delta | band | CPU delta | verdict |');
  L.push('|---|---|---:|---:|---:|---:|---:|---|');
  for (const s of series) {
    const p = s.primary;
    const bv = s.builds.baseline?.metrics?.[p]?.median, cv = s.builds.candidate?.metrics?.[p]?.median;
    const cmp = s.compare?.[p];
    const cpu = s.compare?.cpuMsPerStep || s.compare?.cpuMs || s.compare?.cpuNsPerInsn;
    let verdict = s.verdict === 'regressed' ? '**regressed**' : s.verdict === 'void' ? `void (${s.void[0] || ''})` : s.verdict;
    if (s.work && s.verdict !== 'void') verdict += s.work === 'exact' ? ' (exact work)'
      : ` (equivalent work: guest branches ${s.branchDeltaPct >= 0 ? '+' : ''}${s.branchDeltaPct.toFixed(1)}%)`;
    L.push(`| ${s.id} | ${p || '-'} | ${fmtVal(p, bv)} | ${fmtVal(p, cv)} | ${fmtDelta(cmp)} | ${cmp ? `${cmp.bandPct.toFixed(2)}%` : '-'} | ${fmtDelta(cpu)} | ${verdict.replace(/\|/g, '/')} |`);
  }
  L.push('');
  L.push(`Wasm: ${b.label} ${(b.wasmBytes / 1024).toFixed(0)} KB (build ${b.buildSeconds ?? '?'} s) -> ${c.label} ${(c.wasmBytes / 1024).toFixed(0)} KB (build ${c.buildSeconds ?? '?'} s).`);
  return L.join('\n') + '\n';
}

// ---------------------------------------------------------------- workloads --
// A step-pinned twin ("from": base id) runs its base workload's route.
function resolveWorkloads(raw) {
  return raw.map(w => {
    if (!w.from) return w;
    const base = raw.find(x => x.id === w.from);
    if (!base) throw new Error(`workload ${w.id}: "from" names unknown workload ${w.from}`);
    return { args: [], input: [], ...base, window: null, extra: false, ...w };
  });
}

// The guest clock is part of what a game workload measures. Without an explicit
// one, test/run.js picks its default, and that default changed on 2026-11-10
// (5d02d4d2e: batch -> service clock): the same StarCraft build then did
// different work per game step (+79% native instructions), so rows on either
// side of that date measured two workloads under one name. Every gameplay and
// intro workload therefore names its clock. --tick-ms-per-batch=N is the form
// every release understands (pre-11-10 builds ignore --clock=).
const CLOCK_ARG = /^--(tick-ms-per-batch|clock)=\S/;
const workloadClock = w => (w.args || []).find(a => CLOCK_ARG.test(a)) || null;
function validateWorkloads(raw) {
  const bad = resolveWorkloads(raw).filter(w => (w.class === 'gameplay' || w.class === 'intro') && !workloadClock(w))
    .map(w => w.id);
  if (bad.length) throw new Error(`perf workloads with no explicit guest clock (add --tick-ms-per-batch=N or --clock=..., ` +
    `docs/perf-suite.md "Clock"): ${bad.join(', ')}`);
  return true;
}

// What a series measures: route, window and flags. A point measured under a
// different definition is a different workload, not an earlier value.
const workloadFingerprint = w => JSON.stringify({ args: w.args || [], input: w.input || [], window: w.window || null, pin: w.pin || null });

// ------------------------------------------------------------------ history --
// runs: parsed results files. Returns one point list per series id, one point
// per build commit (latest run wins), ordered by commit date. Points from runs
// whose definition of the workload differs from the newest run's are dropped.
function history(runs, { boxCpu } = {}) {
  const pts = new Map();
  const sorted = runs.slice().sort((a, b) => String(a.finishedAt).localeCompare(String(b.finishedAt)));
  const defOf = (run, id) => { const w = (run.workloads || []).find(x => x.id === id); return w ? workloadFingerprint(w) : null; };
  const current = new Map();
  for (const run of sorted) {
    if (boxCpu && run.box?.cpuModel !== boxCpu) continue;
    for (const w of run.workloads || []) current.set(w.id, workloadFingerprint(w));
  }
  for (const run of sorted) {
    if (boxCpu && run.box?.cpuModel !== boxCpu) continue;
    for (const s of run.series || []) {
      const def = defOf(run, s.workload);
      if (def && current.has(s.workload) && def !== current.get(s.workload)) continue;
      for (const [role, build] of Object.entries(run.builds || {})) {
        const m = s.builds?.[role];
        if (!m || !m.okReps) continue;
        const selfVoid = (s.void || []).some(v => v.startsWith(`${role}:`));
        if (selfVoid) continue;
        if (!pts.has(s.id)) pts.set(s.id, { id: s.id, group: s.group, ...(s.class ? { class: s.class } : {}), what: s.what, unit: s.unit, primary: s.primary, points: new Map() });
        const e = pts.get(s.id);
        const val = m.metrics?.[s.primary]?.median;
        if (val === null || val === undefined) continue;
        // The candidate of a run whose output differed from its baseline did
        // not do identical work: the step into it is not a pure speed change.
        // Step-pinned rows: guest branches per step outside the band likewise.
        const changed = role === 'candidate' && (s.void || []).some(v => v.startsWith('output changed') || v.startsWith('work changed'));
        const prev = e.points.get(build.commit);
        e.points.set(build.commit, { commit: build.commit, label: build.label, date: build.commitDate, value: val,
          cpuMs: m.metrics?.cpuMs?.median ?? m.metrics?.cpuNsPerInsn?.median ?? null, runId: run.runId,
          ...(Number.isFinite(m.metrics?.cpuMsPerStep?.median) ? { cpuMsPerStep: m.metrics.cpuMsPerStep.median } : {}),
          workChanged: changed || (role === 'baseline' && !!prev?.workChanged),
          // Step-pinned rows: 'exact' or 'equivalent' work against the run's other build.
          ...(s.work ? { work: s.work, class: s.class } : {}) });
      }
    }
  }
  return [...pts.values()].map(e => ({ ...e, points: [...e.points.values()].sort((a, b) => String(a.date).localeCompare(String(b.date))) }));
}

// ---------------------------------------------------------------------- svg --
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function scaleLabel(primary) {
  if (primary === 'instructions') return { div: 1e9, unit: 'G instructions' };
  if (primary === 'instructionsPerStep') return { div: 1e6, unit: 'M instructions per game step' };
  if (primary === 'cpuMsPerStep') return { div: 1, unit: 'CPU ms per game step' };
  if (primary === 'ratio') return { div: 1, unit: 'vs first' };
  if (primary === 'cpuMs') return { div: 1, unit: 'CPU ms' };
  return { div: 1, unit: 'native insn / x86 insn' };
}

// A small line chart, sized by viewBox so it scales to any column width.
function svgChart(h, { width = 320, height = 170 } = {}) {
  const pts = h.points;
  const { div, unit } = scaleLabel(h.primary);
  const vals = pts.map(p => p.value / div);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = (hi - lo) * 0.15 || Math.abs(hi) * 0.05 || 1;
  const y0 = Math.max(0, lo - pad), y1 = hi + pad;
  const L = 46, R = 10, T = 22, B = 34;
  const X = i => L + (pts.length === 1 ? (width - L - R) / 2 : (i * (width - L - R)) / (pts.length - 1));
  const Y = v => T + (1 - (v - y0) / (y1 - y0)) * (height - T - B);
  const fmt = v => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));
  const name = ({ jazz2_steps: 'Jazz Jackrabbit 2', moorhuhn_steps: 'Moorhuhn', starcraft_steps: 'StarCraft' })[h.id] || h.id;
  const readings = pts.map((p, i) => p.label + ' ' + fmt(vals[i]) + (p.workChanged ? ' (work or output changed)' : ''));
  const parts = [];
  parts.push(`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(`${name}: ${unit} per release. ${readings.join(", ")}`)}" style="width:100%;height:auto;display:block">`);
  parts.push(`<text x="${L}" y="13" font-size="11" fill="#333">${esc(name)} <tspan fill="#595959">(${esc(unit)})</tspan></text>`);
  for (const v of [y0, (y0 + y1) / 2, y1]) {
    parts.push(`<line x1="${L}" x2="${width - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="#d8d2c4" stroke-width="1"/>`);
    parts.push(`<text x="${L - 4}" y="${(Y(v) + 3).toFixed(1)}" font-size="9" fill="#595959" text-anchor="end">${fmt(v)}</text>`);
  }
  for (let i = 1; i < pts.length; i++) {
    const dash = pts[i].workChanged ? ' stroke-dasharray="3 3"' : '';
    parts.push(`<line x1="${X(i - 1).toFixed(1)}" y1="${Y(vals[i - 1]).toFixed(1)}" x2="${X(i).toFixed(1)}" y2="${Y(vals[i]).toFixed(1)}" stroke="#008080" stroke-width="2"${dash}/>`);
  }
  pts.forEach((p, i) => {
    const note = p.workChanged ? ' (work or output changed)' : '';
    const fill = p.workChanged ? 'fill="#fff" stroke="#008080" stroke-width="1.5"' : 'fill="#008080"';
    parts.push(`<circle cx="${X(i).toFixed(1)}" cy="${Y(vals[i]).toFixed(1)}" r="3" ${fill}><title>${esc(`${p.label} (${p.commit.slice(0, 9)}): ${fmt(vals[i])} ${unit}${note}`)}</title></circle>`);
    const anchor = pts.length === 1 ? 'middle' : i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle';
    if (pts.length <= 6 && h.primary.endsWith('PerStep')) {
      parts.push(`<text x="${X(i).toFixed(1)}" y="${(Y(vals[i]) - 6).toFixed(1)}" font-size="10" text-anchor="${anchor}" fill="#085755" stroke="white" stroke-width="3" paint-order="stroke">${fmt(vals[i])}</text>`);
    }
    // Short labels ("11-25", "main 2a2222d"); every other one drops a line when crowded.
    const lab = String(p.label).replace(/^20\d\d-/, '').replace(/^main@(\w{7})\w*/, 'main $1');
    const yl = height - 24 + (pts.length > 3 && i % 2 ? 10 : 0);
    parts.push(`<text x="${X(i).toFixed(1)}" y="${yl}" font-size="9" fill="#555" text-anchor="${anchor}">${esc(lab)}</text>`);
  });
  parts.push(`<text x="${L}" y="${height - 3}" font-size="9" fill="#636363">x: release / commit, oldest left</text>`);
  parts.push('</svg>');
  return parts.join('');
}

// Geometric mean of the micro shapes, each normalised to its own first point,
// so one chart can say "the interpreter's hot loops got cheaper" honestly.
function microGeomean(hist) {
  const micro = hist.filter(h => h.group === 'micro' && h.primary === 'nativeInsnPerInsn' && h.points.length);
  if (!micro.length) return null;
  const commits = new Map();
  for (const h of micro) for (const p of h.points) if (!commits.has(p.commit)) commits.set(p.commit, p);
  const points = [];
  for (const [commit, p] of commits) {
    let logSum = 0, n = 0;
    for (const h of micro) {
      const first = h.points[0], here = h.points.find(q => q.commit === commit);
      if (first && here && first.value > 0) { logSum += Math.log(here.value / first.value); n++; }
    }
    if (n === micro.length) points.push({ ...p, value: Math.exp(logSum / n) });
  }
  points.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return { id: `micro geomean, ${micro.length} loops`, group: 'micro', primary: 'ratio', base: points[0]?.label || 'first', points };
}

function chartGrid(hists) {
  const pairs = [], singles = [];
  for (const h of hists) {
    if (!h?.points.length) continue;
    if (h.primary === 'instructionsPerStep' && h.points.every(p => Number.isFinite(p.cpuMsPerStep))) {
      const cpu = { ...h, primary: 'cpuMsPerStep', points: h.points.map(p => ({ ...p, value: p.cpuMsPerStep })) };
      pairs.push(grid([h, cpu]));
    } else singles.push(h);
  }
  return pairs.join('') + (singles.length ? grid(singles) : '');
}

function grid(hists) {
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:14px;margin:12px 0">` +
    hists.map(h => `<figure style="margin:0;background:#fff;border:1px solid #d8d2c4;border-radius:6px;padding:6px">${svgChart(h)}</figure>`).join('') +
    '</div>';
}

// The block tools/perf-release-suite.js --publish writes between the
// <!-- perf-history:start/end --> markers in PROJECT_STORY.md. Block HTML
// passes through marked, so the story page carries the charts statically.
// A game with a step-pinned `_steps` twin is charted by the twin only: its
// batch-window row measured different guest work on different builds
// (docs/perf-comparable-design.md). Pinned charts come first.
function storyGames(hist) {
  const ids = new Set(hist.map(h => h.id));
  const games = hist.filter(h => h.group === 'game' && !ids.has(`${h.id}_steps`));
  return [...games.filter(h => h.primary === 'instructionsPerStep'), ...games.filter(h => h.primary !== 'instructionsPerStep')];
}

function storyBlock(data) {
  const hist = data.series;
  const games = storyGames(hist);
  const startup = hist.filter(h => h.group === 'startup');
  const geo = microGeomean(hist);
  const releases = new Set(hist.flatMap(h => h.points.map(p => p.commit))).size;
  return [
    '<!-- perf-history:start (generated by tools/perf-release-suite.js --publish from the perf-history branch; edit the generator, not this block) -->',
    '',
    '**How much CPU time does one game step take?** We replay the same input and count ticks of the game’s own clock. CPU milliseconds per step add up processor time across threads. A drop means less CPU time for comparable work. Frame rate also depends on rendering and waits.',
    '',
    'The companion chart counts native instructions retired in user space. Instructions vary in cost, so a build can execute fewer of them and still use more CPU time. Background activity such as compilation can also change the count.',
    '',
    `**Read left to right** across ${releases} builds. A hollow dot and dashed line mean the work or output changed. Skip that comparison when judging speed.`,
    '',
    chartGrid(games.filter(h => h.primary.endsWith('PerStep'))),
    '',
    '<details><summary>More benchmarks · fixed windows, startup and x86 loops</summary>',
    '',
    'The remaining games run for a fixed number of emulator batches. They can reach different frames. Startup includes Node, WebAssembly compilation and boot.',
    '',
    chartGrid([...games.filter(h => !h.primary.endsWith('PerStep')), ...startup, geo]),
    '',
    `The loop chart shows the geometric mean of native instructions per emulated x86 instruction, relative to the first build (${esc(geo?.base || 'none yet')} = 1.0).`,
    '',
    '</details>',
    '',
    `Measured on ${esc(data.box || 'unknown box')} · Updated ${esc(String(data.generatedAt).slice(0, 10))} · [Method](docs/perf-suite.md) · [Comparing game steps](docs/perf-comparable-design.md) · [Raw data](https://github.com/vgrichina/berrry-wine/tree/perf-history)`,
    '',
    '<!-- perf-history:end -->',
  ].join('\n');
}

function historyPage(data, runsIndex) {
  const hist = data.series;
  const groups = ['game', 'startup', 'micro'];
  const sections = groups.map(g => {
    const hs = hist.filter(h => h.group === g);
    return hs.length ? `<h2>${g}</h2>${chartGrid(hs)}` : '';
  }).join('\n');
  const rows = runsIndex.map(r => `<tr><td>${esc(r.finishedAt)}</td><td>${esc(r.baseline)}</td><td>${esc(r.candidate)}</td>` +
    `<td>${r.regressed}</td><td>${r.improved}</td><td>${r.void}</td><td><a href="${esc(r.file)}">json</a> · <a href="${esc(r.summary)}">summary</a></td></tr>`).join('\n');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Berrry Wine performance history</title>
<style>body{background:#f5f2ea;color:#1a1a1a;font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;margin:0}
.wrap{max-width:1100px;margin:0 auto;padding:20px 16px 60px}table{border-collapse:collapse;font-size:13px}td,th{border-bottom:1px solid #d8d2c4;padding:4px 8px;text-align:left}</style></head>
<body><div class="wrap"><h1>Berrry Wine performance history</h1>
<p>Generated ${esc(data.generatedAt)} by <code>tools/perf-release-suite.js --publish</code>. Box: ${esc(data.box || 'unknown')}.</p>
<p>Compare equivalent work. Fewer native instructions can still take more CPU time. Paired game charts show both measurements per game step. Skip hollow dots with dashed lines when judging speed because the work or output changed.</p>
<p>Other games use a fixed batch window. Startup includes the whole process. Micro charts show instructions per emulated x86 instruction or CPU milliseconds.
Method: <a href="https://github.com/vgrichina/berrry-wine/blob/main/docs/perf-suite.md">docs/perf-suite.md</a>.</p>
${sections}
<h2>Runs</h2><table><tr><th>finished</th><th>baseline</th><th>candidate</th><th>regressed</th><th>improved</th><th>void</th><th></th></tr>
${rows}</table></div></body></html>
`;
}

module.exports = { analyze, summaryMarkdown, history, resolveWorkloads, validateWorkloads, workloadClock, workloadFingerprint, svgChart, microGeomean, storyGames, storyBlock, historyPage, median, spreadPct, rowSamples };
