'use strict';
// Offline adapter for closed partial native batches. Unknown source identities
// stay local to their module/engine; they never join source-bound corpus scores.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const P = require('./wasm-replay-profile.cjs');
const H = require('./corpus-hotpaths.cjs');
const C = require('./corpus-completed.cjs');
const check = (v, s) => assert.ok(v, s);
const integer = n => Number.isSafeInteger(n) && n >= 0;
const digest = s => /^[a-f0-9]{64}$/.test(s || '');
// Facts are retained compiler output, pinned by the descriptor. Their artifact
// seal identifies the original stripped binary, not the current checkout.
function bindSource(map, bytes, base, facts) {
  const original = P.moduleMap(base);
  check(facts.schema === 'watx-facts' && facts.version === 1 && facts.canonical === true &&
    facts.entry === 'src/main.watx' && facts.regionShake === null && digest(facts.compiler) &&
    facts.build?.version === 1 && digest(facts.build.sha256) &&
    Object.keys(facts.inputs || {}).length > 0 && Object.values(facts.inputs).every(digest), 'source facts provenance');
  check(facts.artifact?.sha256 === original.moduleSha256 && facts.artifact.bytes === base.length, 'source base artifact');
  check(map.moduleSha256 === H.sha(bytes), 'source target module');
  assert.deepEqual(map.imports, original.imports, 'source import/index transformation');
  const imports = facts.module.imports.filter(f => f.kind === 'func');
  check(imports.length === original.imports.length, 'source facts import count');
  for (let i = 0; i < imports.length; i++) {
    check(imports[i].index === i && imports[i].module === original.imports[i].module &&
      imports[i].name === original.imports[i].name, 'source facts import identity');
  }
  const defined = original.functions.filter(f => !f.imported), names = new Set();
  check(facts.module.functions.length === defined.length, 'source facts body count');
  for (let i = 0; i < defined.length; i++) {
    const f = defined[i], declaration = facts.module.functions[i], target = map.functions[f.index];
    check(declaration.index === f.index && typeof declaration.name === 'string' &&
      declaration.name.length > 0 && !names.has(declaration.name), 'source facts function index/name');
    names.add(declaration.name);
    check(target && !target.imported && base.subarray(f.begin, f.end).equals(bytes.subarray(target.begin, target.end)),
      'source original body/index mismatch');
  }
  // Commit only after every original body passed. Appended wrappers stay unknown.
  for (const f of facts.module.functions) map.functions[f.index].sourceName = f.name;
  return { baseSha256: original.moduleSha256, moduleSha256: map.moduleSha256,
    identicalOriginalBodies: defined.length, importedFunctions: original.imports.length,
    appendedFunctions: map.functions.length - original.functions.length,
    compilerSha256: facts.compiler, buildSha256: facts.build.sha256, sourceInputs: Object.keys(facts.inputs).length };
}
function endpoints(proof, replay, boundaries) {
  check(proof.endpoints?.length === 2 && boundaries?.length === 2, 'two complete endpoints required');
  for (let i = 0; i < 2; i++) {
    const e = proof.endpoints[i], b = boundaries[i];
    check(e.memory?.bytes > 0 && e.memory.hash?.length === 2 && e.memory.hash.every(integer) &&
      e.globals?.length === proof.instances && e.globals.every(g => g.length > 0 && g.every(v =>
        integer(v.index) && integer(v.type) && v.words?.length > 0 && v.words.every(w =>
          Number.isInteger(w) && w >= -2147483648 && w <= 4294967295))), 'incomplete memory/global endpoint');
    check(['xcalls', 'icalls', 'mem', 'memBytes', 'insts'].every(k => integer(e.counts?.[k])) &&
      e.counts.insts === proof.instances, 'incomplete endpoint counts');
    assert.deepEqual(b.observer, e, 'full endpoint observer mismatch');
    assert.deepEqual(b.counts, e.counts, 'boundary crossing counts mismatch');
    check(b.value === (i ? proof.end : proof.start) && b.action === (i ? 'disable' : 'enable'), 'endpoint window mismatch');
    check(BigInt(b.beforeMonotonicNs) <= BigInt(b.afterMonotonicNs), 'endpoint acknowledgement order');
  }
  check(BigInt(boundaries[0].afterMonotonicNs) < BigInt(boundaries[1].beforeMonotonicNs), 'empty acknowledged interval');
  check(replay.ok === true && replay.hash?.ok === true && replay.hashMode === 'full' && replay.flushed === false, 'non-strict supplemental replay');
  assert.deepEqual(replay.settings, []); assert.deepEqual(replay.looseMismatches, {});
  for (const k of ['counts', 'runCalls', 'marks', 'firstMark', 'lastMark']) {
    check(proof.expected[k] !== undefined, 'incomplete expected replay ' + k);
    assert.deepEqual(replay[k], proof.expected[k], 'supplemental replay ' + k);
  }
  assert.deepEqual(proof.expected.counts, proof.endpoints[1].counts, 'complete END counts required');
  assert.deepEqual(replay.hash.recorded, proof.endpoints[1].memory.hash);
  assert.deepEqual(replay.hash.replayed, proof.endpoints[1].memory.hash);
}
function load(file) {
  const refs = [{ path: file, sha256: H.fileHash(file) }];
  const read = (ref, json = true) => {
    check(ref && digest(ref.sha256) && H.fileHash(ref.path) === ref.sha256, 'supplement input identity');
    refs.push(ref); return json ? JSON.parse(fs.readFileSync(ref.path)) : fs.readFileSync(ref.path);
  };
  const spec = JSON.parse(fs.readFileSync(file));
  check(spec.schemaVersion === 1 && spec.kind === 'partial-native-corpus-inputs', 'invalid supplemental descriptor');
  const proofs = read(spec.proofs);
  check(digest(spec.archive.sha256) && integer(spec.archive.bytes) && spec.archive.bytes > 0, 'archive pin required');
  const ar = C.archive(spec.archive.path, { archiveSha256: spec.archive.sha256, archiveBytes: spec.archive.bytes });
  refs.push({ path: spec.archive.path, sha256: spec.archive.sha256 });
  const batch = ar.json('batch.json'), trials = [], seen = new Set();
  check(Array.isArray(spec.games) && spec.games.length > 0, 'supplemental games required');
  check(batch.reports.length === spec.games.length * 2, 'supplemental engine coverage');
  for (const game of spec.games) {
    check(!seen.has(game.app), 'duplicate supplemental game'); seen.add(game.app);
    const proof = proofs[game.app], bytes = read(game.module, false), map = P.moduleMap(bytes);
    check(proof && map.moduleSha256 === proof.moduleSha256 && game.module.sha256 === proof.moduleSha256, 'supplement module identity');
    // Stripped modules cannot acquire source names from native labels or indices.
    for (const f of map.functions) delete f.sourceName;
    let sourceBinding = null;
    if (game.source) {
      check(/^[a-f0-9]{40}$/.test(game.source.sourceCommit || ''), 'source commit required');
      read(game.source.sourcePatch, false);
      sourceBinding = { ...bindSource(map, bytes, read(game.source.base, false), read(game.source.facts)),
        factsSha256: game.source.facts.sha256,
        sourceCommit: game.source.sourceCommit, sourcePatchSha256: game.source.sourcePatch.sha256 };
    }
    for (const engine of ['v8', 'sm']) {
      const reports = batch.reports.filter(r => r.app === game.app && r.engine === engine);
      check(reports.length === 1, 'missing/duplicate supplemental engine');
      const row = reports[0], id = row.label;
      check(id === game.app + '-' + engine, 'supplement label identity');
      const get = name => ar.json(id + '/' + name);
      const lines = ar.get(id + '/stdout').toString().split('\n').filter(l => l.startsWith('WARP-RESULT '));
      check(lines.length === 1, 'one replay verdict required');
      const replay = JSON.parse(lines[0].slice(12)), boundaries = get('boundaries.json');
      endpoints(proof, replay, boundaries);
      const custody = get('custody.json'), version = get('engine-version.json'), termination = get('termination.json');
      check(version.status === 0 && version.signal === null && version.error === null &&
        version.stdout.trim() === game.engines[engine].engineVersion, 'supplement engine version');
      check(termination.status === 0 && termination.signal === null && !termination.failure, 'failed supplemental process');
      check(custody.length === 4 && typeof custody[0].startToken === 'string' && custody[0].startToken.length > 0 &&
        custody.every(c => integer(c.pid) && c.pid > 0 && c.pid === custody[0].pid &&
        c.startToken === custody[0].startToken && c.executableSha256 === game.engines[engine].executableSha256 &&
        digest(c.executableSha256) && c.descendants?.length === 0), 'supplement engine custody');
      const trial = { app: game.app, engine, moduleSha256: proof.moduleSha256, logSha256: proof.logSha256,
        enginePin: game.engines[engine], endpointStatus: 'PASS', status: 'UNKNOWN', samples: null, period: null,
        rows: [], sourceBinding, sourceCpu: null, handlerCpu: null, apiCpu: null, loopCpu: null, nativeDisassembly: null,
        reason: row.error?.message || 'native attribution unavailable' };
      if (row.complete === true) {
        const r = get('receipt.json');
        check(r.config.engine === engine && r.config.mode === 'sampled' && r.completeEnd === true &&
          r.moduleSha256 === proof.moduleSha256 && r.logSha256 === proof.logSha256 &&
          r.executableSha256 === game.engines[engine].executableSha256 && r.engineVersion === version.stdout.trim() &&
          r.enginePid === custody[0].pid, 'supplement receipt identity');
        assert.deepEqual(r.config.endpoints, proof.endpoints); assert.deepEqual(r.config.segmentSha256, proof.segmentSha256);
        assert.deepEqual(r.config.expected, proof.expected); assert.deepEqual(r.boundaries, boundaries);
        assert.deepEqual(r.replay, replay); assert.deepEqual(r.custody, custody);
        check(r.config.start === proof.start && r.config.end === proof.end && r.config.instances === proof.instances, 'supplement receipt window');
        check(r.config.moduleSha256 === proof.moduleSha256 && r.config.logSha256 === proof.logSha256 &&
          r.config.executableSha256 === r.executableSha256 && r.config.engineVersion === r.engineVersion, 'supplement configured identity');
        const flags = r.config.flags.filter(f => !f.startsWith('--snapshot_blob='));
        assert.deepEqual(flags, game.engines[engine].flags, 'supplement tier flags');
        check(engine === 'sm' ? flags.includes('--wasm-compiler=ion') :
          flags.includes('--no-liftoff') && flags.includes('--no-wasm-lazy-compilation'), 'optimized tier required');
        const adapter = { ...ar, json: name => name === id + '-native.json' ?
          { binding: get('native-binding.json'), ranges: get('native-ranges.json') } : ar.json(name) };
        const ranges = C.stableRanges(adapter, id, map, r);
        const decoded = C.decode(ar.chunks(id + '/samples.txt'), map, r, ranges);
        check(decoded.samples === row.summary.samples && decoded.period === row.summary.period, 'supplement summary mismatch');
        Object.assign(trial, decoded, { status: 'ACCEPTED_NATIVE_SOURCE_UNKNOWN', reason: 'Source names and internal handler/API/loop attribution UNKNOWN' });
        if (sourceBinding) Object.assign(trial, { status: 'ACCEPTED_NATIVE_SOURCE_BOUND',
          reason: 'Exact retained compiler facts/base bodies; native inlining and source-exclusive/inclusive CPU UNKNOWN' });
        // Only report selected disassembly actually bound to one stable range.
        if (ar.files.has(id + '/disassembly.json')) {
          const d = get('disassembly.json');
          check(d.engine === engine && d.moduleSha256 === r.moduleSha256 && d.executableSha256 === r.executableSha256 &&
            d.tier === 'optimized' && d.sameProcess === true && d.selected.length > 0, 'disassembly identity');
          for (const s of d.selected) {
            check(s.pid === r.enginePid && s.moduleSha256 === r.moduleSha256 &&
              s.executableSha256 === r.executableSha256 && s.tier === 'optimized', 'selected disassembly identity');
            check(ranges.some(n => n.codeSha256 === s.codeSha256 && n.functionIndex === s.functionIndex &&
              n.begin === BigInt(s.begin) && n.end === BigInt(s.end)), 'disassembly native range');
            check(H.sha(ar.get(id + '/' + s.file)) === s.codeSha256 && H.sha(ar.get(id + '/' + s.assembly)) === s.assemblySha256, 'disassembly bytes');
          }
          trial.nativeDisassembly = d.selected.map(s => s.functionIndex);
        }
      } else {
        check(row.complete === false && row.error?.message, 'incomplete native status required');
        // Raw failed perf data/labels are deliberately never decoded or ranked.
      }
      trials.push(trial);
    }
  }
  return { kind: 'partial-native-corpus', refs, trials };
}
function render(d) {
  const safe = s => String(s).replace(/[|\r\n]/g, ' ');
  const out = ['## Supplemental retained partial native batches', '',
    'These distinct historical engines/routes are reported separately from the completed corpus mixture. No supplemental period is pooled into its scores. Handler/API/loop CPU weights and count profiles are UNKNOWN; absent native attribution is UNKNOWN, never zero. Source-exclusive/inclusive CPU is UNKNOWN. No shared optimization is established.', '',
    'The command rechecks hash-pinned modules/proofs and closed archive members, full BEGIN/complete-END memory/global/count observers, strict replay, engine custody, both endpoint JIT maps, and selected disassembly bytes. Original capsule qualification and proof origin remain inherited evidence. Hashes establish byte identity, not independent authenticity. No new profiling or engine execution occurs.', '',
    '| Game | Engine/version | Executable SHA-256 / flags | Module | Native status | Samples / whole period ns | Native disassembly | Reason |',
    '|---|---|---|---|---|---|---|---|'];
  for (const t of d.trials) {
    out.push('| ' + [t.app, t.engine + ' / ' + t.enginePin.engineVersion,
      t.enginePin.executableSha256 + ' / ' + t.enginePin.flags.join(' '), t.moduleSha256, t.status,
      t.samples === null ? 'UNKNOWN / UNKNOWN' : t.samples + ' / ' + t.period,
      t.nativeDisassembly === null ? 'UNKNOWN' : 'Selected functions ' + t.nativeDisassembly.join(', '), t.reason].map(safe).join(' | ') + ' |');
  }
  const bindings = d.trials.filter(t => t.sourceBinding && t.engine === 'v8');
  if (bindings.length) {
    out.push('', 'Source bindings use hash-pinned retained compiler facts whose artifact seal matches the original base module. All original bodies retain their exact indices and bytes, and the complete function import layout is unchanged. Appended wrappers remain source unknown. Compiler/source origin is inherited retained evidence; this command does not compile historical source or independently authenticate the facts.', '',
      '| Game | Original base SHA-256 | Facts SHA-256 | Identical original bodies / imports / appended | Source Git / patch SHA-256 |',
      '|---|---|---|---|---|');
    for (const t of bindings) {
      const b = t.sourceBinding;
      out.push('| ' + [t.app, b.baseSha256, b.factsSha256,
        b.identicalOriginalBodies + ' / ' + b.importedFunctions + ' / ' + b.appendedFunctions,
        b.sourceCommit + ' / ' + b.sourcePatchSha256].map(safe).join(' | ') + ' |');
    }
  }
  out.push('', 'Available native-owner leaves ranked within each game/engine (all residual/UNKNOWN periods remain in the denominator). Unknown names never become handler/API/loop candidates:', '',
    '| Game / engine | Native owner | Leaf period / whole ns | Sampled share | Concrete investigation |', '|---|---|---|---|---|');
  for (const t of d.trials) for (const r of t.rows.filter(r => r.category === 'wasm').slice(0, 5)) {
    out.push('| ' + [t.app + ' / ' + t.engine, r.name, r.period + ' / ' + t.period,
      (100 * r.period / t.period).toFixed(3) + '%', r.sourceBound ?
        'Inspect ' + r.name + ' in this affected game; physical native owner may contain inlined callees. No shared optimization inferred.' :
        'Recover exact source/body identity before selecting a handler, API or loop change; no shared optimization inferred.'].map(safe).join(' | ') + ' |');
  }
  return out.join('\n') + '\n';
}
function main(args) {
  const options = {};
  for (const arg of args) {
    const m = /^--(inputs|out|json)=(.+)$/.exec(arg);
    check(m && !options[m[1]], 'expected unique --inputs/--out/--json'); options[m[1]] = m[2];
  }
  check(options.inputs && options.out && options.json, 'partial requires --inputs, --out and --json');
  check(new Set(Object.values(options).map(f => path.resolve(f))).size === 3, 'overlapping outputs');
  const d = load(options.inputs), inputs = new Set(d.refs.map(r => fs.realpathSync(r.path)));
  for (const f of [options.out, options.json]) check(!inputs.has(path.resolve(f)) &&
    (!fs.existsSync(f) || !inputs.has(fs.realpathSync(f))), 'output overlaps supplemental input');
  const quote = a => "'" + a.replace(/'/g, "'\\''") + "'";
  const command = 'node tools/corpus-hotpaths.cjs completed partial ' + args.map(quote).join(' ');
  fs.writeFileSync(options.json, JSON.stringify(d, null, 2) + '\n');
  fs.writeFileSync(options.out, '# Partial corpus native census\n\nRegenerate with retained inputs:\n\n```sh\n' + command + '\n```\n\n' + render(d));
  console.log(JSON.stringify({ trials: d.trials.length, acceptedNativeProfiles: d.trials.filter(t => t.samples !== null).length,
    sourceCandidates: new Set(d.trials.flatMap(t => t.rows.filter(r => r.sourceBound).map(r => t.moduleSha256 + ':' + r.functionIndex))).size,
    missingNativeProfiles: d.trials.filter(t => t.samples === null).length }));
}
module.exports = { bindSource, endpoints, load, render, main };
