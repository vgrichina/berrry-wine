#!/usr/bin/env node
'use strict';

/* Corpus fixed-work performance suite, recipe protocol v1.
 *
 * node tools/perf-suite.js schema
 * node tools/perf-suite.js preparation-schema
 * node tools/perf-suite.js validate [--suite=scratch/perf-suite]
 * node tools/perf-suite.js run --records=DIR [--suite=DIR]
 * node tools/perf-suite.js run --runner=ADAPTER.cjs --d8=PATH --sm=PATH --output=DIR
 *
 * --records aggregates previously retained, validated engine receipts. Live
 * runs use the bundled perf-warp-runner.cjs adapter unless --runner overrides
 * it. Supply native engine binaries and reviewed snapshot/WARP capture evidence.
 *
 * Adapter: one JSON job on stdin, one JSON receipt on stdout, diagnostics on
 * stderr. Jobs are sequential, d8 then SpiderMonkey for each recipe. The job
 * includes absolute verified artifact paths, recipeSha256, engine executable
 * and its hash. WARP restores its embedded SNAP; the .wasnap is capture
 * provenance, not another replay input. CPU defaults to whole engine-process user+system
 * time, all threads, including compile, restore, tier-up and verification.
 * This matches upstream procUserMs/procSysMs, not its elapsed pureMs/windowMs.
 * Engine descendants are unsupported. The counter must target the engine,
 * not the Node adapter. A separate verified engine-child termination receipt
 * is mandatory. The bundled runner checks wasm-replay's retained child receipt;
 * perf-warp-adapter.cjs alone only parses output and cannot establish termination.
 * work.replayCalls means WARP runCalls (top-level timed run exports), not
 * counts.xcalls (all export crossings). Guest time and presented frames come
 * from reviewed capture evidence; neither is inferred from replay wall time.
 * No elapsed time, Date.now, performance.now, shell fps,
 * headless batch rate, or Node parent CPU is an acceptable CPU counter.
 *
 * Receipt fields are validated in validateRecord(). A capture evidence JSON
 * referenced by recipe.evidence must assert the same identities/work and a
 * personally reviewed gameplay checkpoint. Its artifact hashes bind retained
 * bytes; assertions still require review of the capture tooling and evidence.
 * Hashes alone cannot prove gameplay, counter provenance, or honest engines.
 * A passing suite is not a release/support promotion or a quiet-host comparison.
 *
 * Capture and snapshot verification are documented in docs/snapshot.md.
 * Snapshot refusal policy: only non-hermetic state may refuse (vlan room,
 * real-ticks, external control-client lease, externally held named event,
 * network wait/yield 8, wall-clock diagnostic observer). Any other refusal is
 * a bug, not permission to move the capture batch or invent a replay.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const ENGINES = ['d8', 'spidermonkey'];
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const hashSchema = { type: 'string', pattern: '^[a-f0-9]{64}$' };
const integer = minimum => ({ type: 'integer', minimum });
const string = { type: 'string', minLength: 1 };
function object(properties) {
  return { type: 'object', additionalProperties: false, required: Object.keys(properties), properties };
}
const artifactSchema = object({ path: string, sha256: hashSchema });
const workSchema = object({
  startBatch: integer(0), endBatch: integer(1), replayCalls: integer(1),
  guestMilliseconds: integer(8000), presentedFrames: integer(1),
  guestClock: { const: 'virtual' }, presentSource: { const: 'presentation-events' },
});

// Print the complete portable recipe.json schema with `schema`. Paths are
// relative to the app directory; artifacts cannot escape it, including symlinks.
const RECIPE_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'Wine-Assembly fixed-work perf-suite recipe v1',
  ...object({
    schemaVersion: { const: 1 }, kind: { const: 'game-measurement' },
    app: { type: 'string', pattern: '^[a-zA-Z0-9][a-zA-Z0-9_-]*$' },
    commit: { type: 'string', pattern: '^[a-f0-9]{40}$' },
    sourcePatch: { anyOf: [{ type: 'null' }, artifactSchema] },
    batch: object({ requested: integer(0), slide: integer(0), actual: integer(0) }),
    input: artifactSchema, snapshot: artifactSchema, wasm: artifactSchema,
    replay: artifactSchema, evidence: artifactSchema, work: workSchema,
  }),
};
// Optional consumer transport, separate from the unchanged decoded WARP ABI.
// replay.sha256 pins the retained physical file. Normally those are gzip
// bytes. Exact snapshot storage explicitly pins its recovered gzip identity
// separately; the mandatory manifest still authenticates the whole chain.
RECIPE_SCHEMA.properties.replayTransport = object({
  compression: { const: 'gzip' }, manifest: artifactSchema,
  maxSegmentBytes: integer(32), cpuScope: { anyOf: [{const:'transport-host-and-native-shell'},{const:'engine-process'}] },
});
RECIPE_SCHEMA.properties.replayTransport.properties.physicalStorage = object({
  kind: { const: 'exact-snapshot-gzip-members' },
  gzipSha256: { type: 'string', pattern: '^[a-f0-9]{64}$' },
});
RECIPE_SCHEMA.properties.windowPolicy={const:require('./perf-active-window.cjs').POLICY};
// An inventory note is deliberately a separate schema. The commit identifies
// inspected source, never a tested module. No null or fabricated capture hashes
// are needed. `validate` counts these separately; `run` refuses incomplete work.
const PREPARATION_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'Wine-Assembly perf-suite preparation (not a measurement)',
  ...object({ schemaVersion: { const: 1 }, kind: { const: 'game-preparation' },
    app: RECIPE_SCHEMA.properties.app, commit: RECIPE_SCHEMA.properties.commit,
    limitations: { type: 'array', minItems: 1, items: string },
  }),
};
// Optional current-tree preflight. Existing inventory notes stay valid; when
// supplied, these repository-relative pins require no per-task module copy.
PREPARATION_SCHEMA.properties.buildProvenance = object({ facts: artifactSchema, module: artifactSchema });

function check(ok, message) { if (!ok) throw new Error(message); }
function validateShape(value, schema, at = 'recipe') {
  if (schema.anyOf) {
    check(schema.anyOf.some(s => {
      try { validateShape(value, s, at); return true; } catch { return false; }
    }), `${at}: invalid alternative`);
    return;
  }
  if ('const' in schema) { check(value === schema.const, `${at}: expected ${schema.const}`); return; }
  if (schema.type === 'array') {
    check(Array.isArray(value) && value.length >= schema.minItems, `${at}: expected nonempty array`);
    value.forEach((item, index) => validateShape(item, schema.items, `${at}[${index}]`));
    return;
  }
  if (schema.type === 'null') { check(value === null, `${at}: expected null`); return; }
  if (schema.type === 'object') {
    check(value && typeof value === 'object' && !Array.isArray(value), `${at}: expected object`);
    for (const key of schema.required) check(Object.hasOwn(value, key), `${at}.${key}: missing`);
    for (const key of Object.keys(value)) {
      check(Object.hasOwn(schema.properties, key), `${at}.${key}: unknown field`);
      validateShape(value[key], schema.properties[key], `${at}.${key}`);
    }
  } else if (schema.type === 'integer') {
    check(Number.isSafeInteger(value) && value >= schema.minimum, `${at}: invalid integer`);
  } else if (schema.type === 'string') {
    check(typeof value === 'string' && value.length >= (schema.minLength || 0), `${at}: invalid string`);
    if (schema.pattern) check(new RegExp(schema.pattern).test(value), `${at}: invalid format`);
  }
}

function validateRecipe(recipe) {
  validateShape(recipe, RECIPE_SCHEMA);
  if (recipe.replayTransport) {
    check(recipe.replayTransport.maxSegmentBytes <= 536870912, 'gzip decoder cap exceeds 512 MiB');
    check(recipe.replayTransport.manifest.path === recipe.replay.path + '.transport.json',
      'gzip manifest must accompany replay');
  }
  const b = recipe.batch;
  check(Number.isSafeInteger(b.requested + b.slide) && b.actual >= b.requested &&
    b.actual <= b.requested + b.slide, 'snapshot batch outside bounded B+N slide');
  check(recipe.snapshot.path.endsWith('.wasnap'), 'snapshot must be a .wasnap');
  check(recipe.work.startBatch === b.actual && recipe.work.endBatch > b.actual,
    'work must start at the actual restored snapshot batch');
  require('./perf-active-window.cjs').validate(recipe.work,recipe.windowPolicy);
  return recipe;
}

function containedFile(base, relative) {
  check(typeof relative === 'string' && relative.length > 0 && !path.isAbsolute(relative) &&
    !relative.includes('\\') && !relative.split('/').includes('..'), 'unsafe artifact path');
  const root = fs.realpathSync(base);
  const file = fs.realpathSync(path.resolve(root, relative));
  check(file.startsWith(root + path.sep), `artifact escapes directory: ${relative}`);
  check(fs.statSync(file).isFile(), `not a file: ${relative}`);
  return file;
}
function readJSON(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function verifyArtifact(base, artifact) {
  validateShape(artifact, artifactSchema, 'artifact');
  const file = containedFile(base, artifact.path);
  check(fs.statSync(file).size > 0, `empty artifact: ${artifact.path}`);
  check(sha256(fs.readFileSync(file)) === artifact.sha256, `SHA-256 mismatch: ${artifact.path}`);
  return file;
}
function sameWork(a, b) {
  validateShape(a, workSchema, 'work');
  return Object.keys(workSchema.properties).every(key => a[key] === b[key]);
}

function replayTransport(directory, recipe) {
  if (!recipe.replayTransport) return null;
  validateRecipe(recipe);
  const t = recipe.replayTransport;
  const manifestFile = containedFile(directory, t.manifest.path);
  check(fs.statSync(manifestFile).size <= 4 * 1024 * 1024, 'gzip manifest exceeds 4 MiB');
  verifyArtifact(directory, t.manifest);
  const manifest = readJSON(manifestFile);
  const log = containedFile(directory, recipe.replay.path);
  const reader = require('./wasm-replay/gzip-reader.cjs').createGzipReader(log,
    { maxSegmentBytes: t.maxSegmentBytes });
  // Resolve every segment inside the recipe root before the decoder opens it.
  const store = require('./wasm-replay/snapshot-gzip-store.cjs');
  for (let i = 0; i < reader.segments; i++) {
    const file = containedFile(directory, recipe.replay.path + (i ? '.s' + i : ''));
    check(store.isStored(file) === !!t.physicalStorage,
      'exact gzip storage requires matching explicit physicalStorage for every segment');
  }
  check(!fs.existsSync(log + '.s' + reader.segments), 'unmanifested gzip segment');
  if (t.physicalStorage) {
    check(t.cpuScope === 'transport-host-and-native-shell',
      'exact gzip storage has no engine-process measurement integration');
    verifyArtifact(directory, recipe.replay);
    check(manifest.segments[0].gzipSha256 === t.physicalStorage.gzipSha256,
      'recovered gzip replay identity mismatch');
  } else check(manifest.segments[0].gzipSha256 === recipe.replay.sha256, 'gzip replay identity mismatch');
  reader.verifyAll();
  verifyArtifact(directory, t.manifest);
  return { ...t, manifest };
}

// Explicit opt-in; raw projectCapture/measurement admission remains unchanged.
function projectCompressedQualification(options) {
  // GDI admission is explicit (compressed-gdi-endpoint-request) and requires
  // the unchanged live originalObservation capability, not copied ledgers.
  // It remains qualification-only; transport CPU never becomes engine CPU.
  return require('./perf-compressed-projection.cjs').project(options);
}

function requireMeasurementIntegration(loaded) {
  if(loaded.recipe.replayTransport?.cpuScope==='engine-process')return require('./perf-compressed-measurement.cjs').load(loaded);
  check(!loaded.recipe.replayTransport,
    'compressed consumer only: perf-suite endpoint/global qualification and engine-only CPU integration unavailable; transport-host-and-native-shell is not engine-process CPU');
}

function loadRecipe(directory, { allowPreparations = false, repositoryRoot = ROOT } = {}) {
  if (!fs.existsSync(path.join(directory, 'recipe.json')) && fs.existsSync(path.join(directory, 'qualified-replay.json'))) {
    return require('./perf-crossbuild-qualify.cjs').loadProjection(directory);
  }
  const file = containedFile(directory, 'recipe.json');
  const bytes = fs.readFileSync(file);
  const recipe = JSON.parse(bytes);
  check(path.basename(path.resolve(directory)) === recipe.app, 'app must match suite directory');
  if (recipe.kind === 'game-preparation') {
    validateShape(recipe, PREPARATION_SCHEMA, 'preparation');
    check(allowPreparations, `${recipe.app}: preparation only; authentic snapshot/replay/CPU evidence unavailable`);
    if (recipe.buildProvenance) {
      const p = recipe.buildProvenance;
      const file = verifyArtifact(repositoryRoot, p.facts);
      const moduleFile = verifyArtifact(repositoryRoot, p.module);
      require('./watx-facts.js').verifyBuildProvenance({ root: repositoryRoot, file, moduleFile });
    }
    return { directory: path.resolve(directory), recipe, preparation: true, recipeSha256: sha256(bytes) };
  }
  validateRecipe(recipe);
  const transport = replayTransport(directory, recipe);
  const artifacts = {};
  for (const key of ['input', 'snapshot', 'wasm', 'replay', 'evidence']) {
    artifacts[key] = verifyArtifact(directory, recipe[key]);
  }
  if (recipe.sourcePatch !== null) artifacts.sourcePatch = verifyArtifact(directory, recipe.sourcePatch);
  const e = readJSON(artifacts.evidence);
  check(require('node:util').isDeepStrictEqual(e.replayTransport, recipe.replayTransport),
    'capture replay transport identity mismatch');
  check(e.schemaVersion === 1 && e.kind === 'game-capture' && e.synthetic === false &&
    e.route === 'gameplay' && e.verification === 'reviewed' && e.snapshotRestored === true &&
    e.replayVerified === true && e.hermetic === true, 'missing reviewed gameplay/restore/replay evidence');
  check(typeof e.captureCommand === 'string' && e.captureCommand.trim() &&
    typeof e.reviewedBy === 'string' && e.reviewedBy.trim(), 'capture command/reviewer missing');
  check(e.app === recipe.app && e.commit === recipe.commit, 'capture identity mismatch');
  for (const key of ['input', 'snapshot', 'wasm', 'replay']) {
    check(e[`${key}Sha256`] === recipe[key].sha256, `capture ${key} hash mismatch`);
  }
  check(e.sourcePatchSha256 === (recipe.sourcePatch && recipe.sourcePatch.sha256), 'capture patch mismatch');
  check(sameWork(e.work, recipe.work), 'capture fixed work mismatch');
  // Retain original capture logs, not just an assertion with missing evidence.
  check(Array.isArray(e.logs) && e.logs.length > 0, 'capture logs absent');
  for (const artifact of e.logs) verifyArtifact(directory, artifact);
  return { directory: path.resolve(directory), recipe, recipeSha256: sha256(bytes), artifacts,
    ...(transport ? { transport } : {}) };
}

// The window-* producer's compact audit omits the stack/tail/SNAP assertions.
// Reconstruct those only by walking the immutable WARP, never from defaults.
// This is a static reader: no module instantiation or guest/replay execution.
function projectWindowProducer({loaded, e, files, receipt, rawReceipt, expected, equal}) {
  const L=require('./wasm-replay/log-format.js'), S=require('./wasm-replay/wasm-sigs.js');
  const base=loaded.captureDirectory||loaded.directory, r=loaded.recipe;
  // New captures name the actual producer artifacts. Legacy captures keep
  // their original compact contract; this does not repair old missing calls.
  const producer = e.producer;
  const pinned = artifact => {
    check(e.logs.filter(a=>a.path===artifact.path && a.sha256===artifact.sha256).length===1,
      'unique original producer artifact pin required');
    return fs.readFileSync(verifyArtifact(base,artifact),'utf8');
  };
  if (producer !== undefined) validateShape(producer, object({
    schemaVersion: {const:1}, kind: {const:'warp-loop-boundaries'},
    stdout: artifactSchema, globals: artifactSchema,
    stderr: object({path:string,sha256:hashSchema,bytes:integer(0)}),
  }), 'producer');
  if (producer) {
    // Quiet successful stderr may be empty. It is an explicitly sized stream,
    // separate from the existing nonempty evidence-log artifact contract.
    const bytes=fs.readFileSync(containedFile(base,producer.stderr.path));
    check(bytes.length===producer.stderr.bytes && sha256(bytes)===producer.stderr.sha256,
      'producer stderr size/hash conflict');
    check(producer.stderr.path!==producer.stdout.path && producer.stderr.path!==producer.globals.path,
      'producer stderr stream identity conflict');
  }
  check(!loaded.qualification, 'window producer requires original module');
  const wasm=fs.readFileSync(verifyArtifact(base,r.wasm)), m=S.parse(wasm);
  const globals=m.globals.filter(g=>g.mutable);
  check(globals.length>0 && m.imports.every(g=>g.kind!=='global'), 'unsupported producer globals');
  check(globals.every(g=>m.exports.some(x=>x.kind==='global' && x.index===g.index && x.name==='__wrg'+g.index)),
    'producer mutable global export missing');
  const widths=t=>{check([0x7f,0x7e,0x7d,0x7c,0x7b].includes(t),'unknown producer global/value type');return S.words(t);};
  const words=file=>{
    const b=fs.readFileSync(file);check(b.length%4===0,'unaligned producer WARP');
    return new Uint32Array(b.buffer,b.byteOffset,b.length/4);
  };
  let w=words(files[0]), at=8, segment=0, snap=null, hash=null, pagesOpen=false, lastTag=null;
  const memoryBytes=w[2]*65536;
  const stack=[], marks=[], perInstance={}, counts={xcalls:0,icalls:0,mem:0,memBytes:0,insts:0};
  let runs=0;
  check(w[0]===L.MAGIC && w[1]===3 && w[4]===m.funcImports.length && w[5]===m.exports.length &&
    w[6]===wasm.length && w[7]===L.fnvBytes(wasm),'producer WARP/module fingerprint conflict');
  const take=()=>{check(at<w.length,'truncated producer WARP');return w[at++];};
  const skip=n=>{check(Number.isSafeInteger(n)&&n>=0&&at+n<=w.length,'truncated producer payload');at+=n;};
  for(;;) {
    const tag=take();
    if(tag===L.T_SEG) {
      check(take()===++segment && segment<files.length && at===w.length,'producer segment chain conflict');
      w=words(files[segment]);at=3;
      check(w[0]===L.SEG_MAGIC && w[1]===segment && w[2]===L.fnvBytes(wasm),'producer segment header conflict');continue;
    }
    check(!pagesOpen||tag===L.T_PAGES,'incomplete producer SNAP pages');
    if(tag===L.T_SNAP) {
      check(!snap && !marks.length && !counts.xcalls && !stack.length,'unique initial producer SNAP required');
      const ni=take(),ng=take();check(ni>0 && ng===globals.length,'producer SNAP global/instance count conflict');
      snap=[];counts.insts=ni;
      for(let i=0;i<ni;i++) {
        const row=[];
        for(const g of globals) {
          check(take()===g.index && take()===g.type,'unknown/missing producer SNAP global');
          const value=[];for(let j=0;j<widths(g.type);j++)value.push(take()|0);
          row.push({name:'__wrg'+g.index,words:value});
        }
        snap.push({instance:i,globals:row});
      }
      const np=take();pagesOpen=np===L.SNAP_PAGES_FOLLOW;if(!pagesOpen)skip(np*1025);
    } else if(tag===L.T_PAGES) {
      check(pagesOpen,'unexpected producer pages');const n=take();skip(n*1025);if(n===0)pagesOpen=false;
    } else if(tag===L.T_MEM) {
      counts.mem++;const n=take();for(let i=0;i<n;i++){take();const bytes=take();counts.memBytes+=bytes;skip(Math.ceil(bytes/4));}
    } else if(tag===L.T_XCALL||tag===L.T_ICALL) {
      const id=take(),inst=take(),f=tag===L.T_XCALL?m.exports[id]:m.funcImports[id];
      check(snap && inst<counts.insts && f?.kind==='func','invalid producer crossing');
      skip(f.params.reduce((n,t)=>n+widths(t),0));stack.push({tag,f,inst});
      const pi=perInstance[inst]||(perInstance[inst]={xcalls:0,icalls:0,runCalls:0,presentReads:[]});
      const key=tag===L.T_XCALL?'xcalls':'icalls';counts[key]++;pi[key]++;
      if(tag===L.T_XCALL && f.name==='run'){runs++;pi.runCalls++;}
    } else if([L.T_XRET,L.T_IRET,L.T_XTHROW,L.T_ITHROW].includes(tag)) {
      const call=stack.pop();check(call && call.tag===([L.T_XRET,L.T_XTHROW].includes(tag)?L.T_XCALL:L.T_ICALL),'producer open/unbalanced stack');
      check(tag!==L.T_XTHROW && tag!==L.T_ITHROW,'producer throwing crossing');
      if(call.tag===L.T_XCALL && call.f.name==='get_present_frame_ends')perInstance[call.inst].presentReads.push(w[at]);
      skip(call.f.results.reduce((n,t)=>n+widths(t),0));
    } else if(tag===L.T_INST) {
      // This schema's all-boundary receipts describe the same instance set.
      throw Error('window producer instance creation after SNAP unsupported');
    } else if(tag===L.T_MARK) {
      check(take()===L.MARK_BATCH && snap && !stack.length,'invalid producer batch boundary');marks.push(take());
    } else if(tag===L.T_HASH) {
      check(!hash && !stack.length,'unique final producer FULL hash required');hash=[take(),take()];
    } else if(tag===L.T_GHASH) {
      skip(take()*2);
      const ng=take(),seen=new Set();
      for(let i=0;i<ng;i++) {
        const index=take(),type=take();
        check(!seen.has(index) && globals.some(g=>g.index===index&&g.type===type),'unknown producer GHASH global');seen.add(index);
      }
      const nf=take();
      for(let i=0;i<nf;i++) {
        const f=m.exports[take()];check(f?.kind==='func' && f.params.length===0 &&
          f.results.length===1 && f.results[0]===0x7f,'unknown producer GHASH getter');
      }
      skip(2);
    } else if(tag===L.T_END) {
      check(snap && hash && !pagesOpen && !stack.length && at===w.length && segment===files.length-1 &&
        [L.T_HASH,L.T_GHASH].includes(lastTag),'complete producer END/EOF required');break;
    } else throw Error('unknown producer WARP tag '+tag);
    check(!hash || [L.T_HASH,L.T_GHASH].includes(tag),'producer work after FULL hash');lastTag=tag;
  }
  check(marks.length>=2 && marks.every((v,i)=>!i||v===marks[i-1]+1),'producer MARK sequence conflict');
  const audit=receipt('window-audit.json');
  check(audit.completeEnd===true,'complete producer END audit required');
  // Mixed compact/canonical audit fields are ambiguous even if one copy agrees.
  equal(Object.keys(audit).sort(),['completeEnd','segments','perInstance','counts','runCalls','firstMark','lastMark','marks','hash'].sort(),'unsupported window audit fields');
  const actual={counts,runCalls:runs,firstMark:marks[0],lastMark:marks.at(-1),marks:marks.length,hash,perInstance};
  for(const key of Object.keys(actual))equal(audit[key],actual[key],'raw producer audit '+key+' conflict');
  equal(audit.segments,e.segments.map((s,i)=>({path:path.basename(s.path),size:fs.statSync(files[i]).size,sha256:s.sha256})),'raw producer segment conflict');
  for(const key of ['counts','hash','runCalls','firstMark','lastMark'])equal(actual[key],expected[key],'raw producer '+key+' conflict');

  // Both the raw values and the original full comparison receipt must be
  // hash-pinned by capture.logs. An adjacent unpinned file or a count-only
  // PASS assertion cannot bind the boundary values to this capture.
  const raw=(producer ? pinned(producer.globals) : rawReceipt('window.warp.globals.jsonl'))
    .trim().split('\n').map(line=>JSON.parse(line));
  check(raw.length===2 && raw[0].batch===marks[0] && raw[1].batch===marks.at(-1),'producer raw global boundaries conflict');
  for(const boundary of raw) {
    if (producer) {
      equal(Object.keys(boundary).sort(),['schemaVersion','batch','memoryBytes','memoryHash','rows'].sort(),
        'unsupported original boundary fields');
      check(boundary.schemaVersion===1 && boundary.memoryBytes===memoryBytes && memoryBytes>0 &&
        Array.isArray(boundary.memoryHash) && boundary.memoryHash.length===2 &&
        boundary.memoryHash.every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff), 'invalid original boundary memory');
    }
    check(boundary.rows?.length===counts.insts,'producer raw instance set conflict');
    for(let i=0;i<counts.insts;i++) {
      const row=boundary.rows[i];check(row.instance===i && row.globals?.length===globals.length,'producer raw globals missing');
      for(const [j,g] of globals.entries()) {
        const v=row.globals[j];check(v.name==='__wrg'+g.index && Array.isArray(v.words) && v.words.length===widths(g.type) &&
          v.words.every(n=>Number.isInteger(n)&&n>=-0x80000000&&n<=0x7fffffff),'unknown/invalid producer raw global');
      }
    }
  }
  equal(raw[0].rows,snap,'producer raw globals/SNAP conflict');
  const proof=receipt('window-all-globals.json');
  equal(Object.keys(proof).sort(),['status','observed','globalOnlyNegativeControl'].sort(),'unsupported all-global proof fields');
  check(proof.status==='PASS' && proof.globalOnlyNegativeControl==='PASS; one changed global word is refused','strict all-global comparison receipt required');
  equal(proof.observed,raw.map(b=>({batch:b.batch,
    ...(producer ? {memoryBytes:b.memoryBytes,memoryHash:b.memoryHash} : {}),
    instances:counts.insts,globalsPerInstance:b.rows.map(row=>row.globals.length)})),'producer all-global proof conflict');
  if (producer) {
    check(raw[0].memoryBytes===raw[1].memoryBytes, 'producer boundary memory size conflict');
    equal(raw[1].memoryHash,expected.hash,'producer raw FULL memory conflict');
  }
  const counter=require('./perf-crossbuild-qualify.cjs').getterGlobal(wasm,'get_present_frame_ends');
  const gi=globals.findIndex(g=>g.index===counter);check(gi>=0,'producer counter global missing');
  const b=receipt('window-boundaries.json');
  equal(Object.keys(b).sort(),['boundaries','ledger','guestMilliseconds','presentations','logicalGameFrames','source'].sort(),'unsupported window boundary fields');
  check(b.boundaries?.length===2 && b.ledger?.length===counts.insts && b.logicalGameFrames===null &&
    typeof b.source==='string' && b.source.length>0,'complete producer boundary ledger required');
  equal(e.allInstancePresentationLedger,b.ledger,'capture presentation ledger conflict');
  const chunks=require('../lib/snapshot/format.js').readSnapshot(verifyArtifact(base,r.snapshot));
  const metas=chunks.filter(c=>c.tag==='META');check(metas.length===1,'unique producer snapshot META required');
  const meta=JSON.parse(metas[0].data);
  equal(meta.instances,b.ledger.map(({kind,tid})=>({kind,tid})),'producer snapshot instance identity conflict');
  const cli=(producer ? pinned(producer.stdout) : rawReceipt('record/stdout.log')).split('\n').filter(line=>line.startsWith('[replay-boundary] '))
    .map(line=>JSON.parse(line.slice('[replay-boundary] '.length)));
  equal(cli,b.boundaries,'producer original CLI boundary conflict');
  const all={start:[],end:[]}, live=new Set();let presentations=0;
  for(let i=0;i<counts.insts;i++) {
    const row=b.ledger[i], start=raw[0].rows[i].globals[gi].words[0]>>>0, end=raw[1].rows[i].globals[gi].words[0]>>>0;
    check(row.instance===i && row.kind===(i?'coop':'main') && Number.isSafeInteger(row.tid) && row.tid>=0 &&
      (i!==0||row.tid===0) && row.start===start && row.end===end && end>=start && row.presentations===end-start &&
      typeof row.source==='string' && row.source.length>0,'producer raw presentation ledger conflict');
    presentations+=end-start;
    for(const side of ['start','end'])all[side].push({instance:i,kind:row.kind,tid:row.tid,frameEnds:side==='start'?start:end});
    const reads=perInstance[i]?.presentReads||[];
    check(row.liveCounterRead===(reads.length>0),'producer live counter conflict');
    if(reads.length) {
      equal(reads,[start,end],'producer getter boundary conflict');const key=i?'T'+row.tid:'main';
      check(!live.has(key),'ambiguous producer live thread');live.add(key);
      for(let j=0;j<2;j++)check(b.boundaries[j].presentation?.rows?.[key]?.frameEnds===(j?end:start),'producer CLI counter conflict');
    }
  }
  for(const [i,boundary] of b.boundaries.entries()) {
    check(boundary.batch===raw[i].batch && Number.isSafeInteger(boundary.guestMilliseconds) && boundary.guestMilliseconds>=0 &&
      boundary.presentation?.guestMs===boundary.guestMilliseconds && boundary.presentation.logical===null,'producer CLI clock conflict');
    equal(Object.keys(boundary.presentation.rows).sort(),[...live].sort(),'producer CLI instance set conflict');
  }
  check(b.guestMilliseconds===r.work.guestMilliseconds && b.presentations===presentations,'producer clock/presentation ledger conflict');
  return {audit:{...actual,complete:true,error:null,openStack:[],tail:[{tag:L.T_END}],exports:{run:runs},snapshot:{instances:counts.insts},
    segments:audit.segments.map(s=>({path:s.path,sha256:s.sha256,bytes:s.size}))},
    boundaries:{boundaries:b.boundaries,actualGuestMilliseconds:b.guestMilliseconds,presentedFrames:presentations,allFiveSnapshotInstances:all}};
}

// Read-only projection of the published capture producers. This does not
// repair recipes or fill absent assertions: alternate-schema values must agree
// with hash-pinned original correctness, grammar audit and boundary receipts.
function projectCapture(loaded) {
  if(loaded.recipe.replayTransport?.cpuScope==='engine-process')return require('./perf-compressed-measurement.cjs').project(loaded);
  requireMeasurementIntegration(loaded);
  const {recipe:r, artifacts} = loaded, e = readJSON(artifacts.evidence);
  const base = loaded.captureDirectory || loaded.directory;
  const equal = (a,b,m) => check(require('node:util').isDeepStrictEqual(a,b), m);
  const rawLog = suffix => {
    const matches = e.logs.filter(a => a.path.endsWith('/'+suffix));
    check(matches.length === 1, 'unique pinned producer receipt required: '+suffix);
    return fs.readFileSync(verifyArtifact(base, matches[0]),'utf8');
  };
  const log=suffix=>JSON.parse(rawLog(suffix));
  const canonical = Object.hasOwn(e,'replayWindow') || Object.hasOwn(e,'replaySegments');
  if (canonical) {
    check(Object.hasOwn(e,'replayWindow') && Object.hasOwn(e,'replaySegments') && !Object.hasOwn(e,'segments'), 'conflicting producer schemas');
    // Some published canonical captures also retain redundant producer hash/count
    // assertions. Accept only the complete pair with exactly identical values.
    if (Object.hasOwn(e,'expectedFullMemoryHash') || Object.hasOwn(e,'expectedCounts')) {
      equal(e.expectedFullMemoryHash,e.replayWindow?.hash,'redundant producer hash conflict');
      equal(e.expectedCounts,e.replayWindow?.counts,'redundant producer counts conflict');
    }
  }
  const alternate = !canonical && ['expectedFullMemoryHash','expectedCounts','segments'].some(k => Object.hasOwn(e,k));
  if (Object.hasOwn(e,'producer')) check(alternate,'explicit producer requires original window schema');
  let expected=e.replayWindow, segments=e.replaySegments;
  if (alternate) {
    check(!Object.hasOwn(e,'replayWindow') && !Object.hasOwn(e,'replaySegments'), 'conflicting producer schemas');
    check(Array.isArray(e.segments) && e.segments.length>0, 'producer segments missing');
    // Producer segment paths are local to capture.json; recipe artifacts and
    // pinned log paths are local to the recipe/projection directory.
    const producerBase=path.dirname(artifacts.evidence);
    const producerFiles=e.segments.map(s=>{
      check(s && typeof s==='object' && !Array.isArray(s), 'invalid producer segment');
      check(Object.keys(s).every(k=>['path','sha256','size'].includes(k)), 'unknown producer segment field');
      const actual=verifyArtifact(producerBase,{path:s.path,sha256:s.sha256});
      if (Object.hasOwn(s,'size')) check(Number.isSafeInteger(s.size) && s.size>0 &&
        s.size===fs.statSync(actual).size, 'producer segment size mismatch');
      return actual;
    });
    const recipeReplay=verifyArtifact(base,r.replay);
    check(producerFiles[0]===recipeReplay && e.segments[0].sha256===r.replay.sha256,
      'producer first segment mismatch');
    expected={firstMark:r.work.startBatch,lastMark:r.work.endBatch,runCalls:r.work.replayCalls,
      hash:e.expectedFullMemoryHash,counts:e.expectedCounts};
    segments=e.segments.slice(1).map((s,i)=>{
      const relative=r.replay.path+'.s'+(i+1);
      check(containedFile(base,relative)===producerFiles[i+1], 'noncontiguous replay segment chain');
      return {path:relative,sha256:s.sha256};
    });
    const windowNames=['window-correctness.json','window-audit.json','window-boundaries.json','window-all-globals.json','window.warp.globals.jsonl'];
    const windowProducer=Object.hasOwn(e,'producer') || e.logs.some(a=>windowNames.some(n=>a.path.endsWith('/'+n)));
    if(windowProducer)check(!e.logs.some(a=>['correctness.json','audit.json','boundaries.json'].some(n=>a.path.endsWith('/'+n))),'conflicting producer receipt schemas');
    const projection=windowProducer?projectWindowProducer({loaded,e,files:producerFiles,receipt:log,rawReceipt:rawLog,expected,equal}):null;
    const correctness=log(windowProducer?'window-correctness.json':'correctness.json'), audit=projection?.audit||log('audit.json');
    check(correctness.ok===true && correctness.hashMode==='full' && correctness.hash?.ok===true &&
      correctness.flushed===false && Array.isArray(correctness.settings) && correctness.settings.length===0 &&
      correctness.looseMismatches && Object.keys(correctness.looseMismatches).length===0, 'strict producer correctness required');
    equal(correctness.hash.recorded,expected.hash,'producer recorded hash conflict');
    equal(correctness.hash.replayed,expected.hash,'producer replay hash conflict');
    check(audit.complete===true && audit.error===null && Array.isArray(audit.openStack) && audit.openStack.length===0 &&
      audit.tail?.at(-1)?.tag===10, 'complete producer END audit required');
    for (const key of ['hash','counts','firstMark','lastMark']) equal(audit[key],expected[key],'producer audit '+key+' conflict');
    for (const key of ['counts','firstMark','lastMark','runCalls']) equal(correctness[key],expected[key],'producer correctness '+key+' conflict');
    check(audit.exports?.run===expected.runCalls && audit.snapshot?.instances===expected.counts?.insts &&
      audit.marks===expected.lastMark-expected.firstMark+1 && correctness.marks===audit.marks,'producer audit work conflict');
    check(audit.segments?.length===e.segments.length,'producer audit segment count conflict');
    for (const [i,s] of e.segments.entries()) {
      const actual=producerFiles[i], receipt=audit.segments[i];
      check(path.basename(receipt.path)===path.basename(s.path) && receipt.sha256===s.sha256 &&
        receipt.bytes===fs.statSync(actual).size,'producer audit segment identity conflict');
    }
    const b=projection?.boundaries||log('boundaries.json'), [start,end]=b.boundaries||[];
    check(b.boundaries?.length===2 && start.batch===expected.firstMark && end.batch===expected.lastMark &&
      end.guestMilliseconds-start.guestMilliseconds===r.work.guestMilliseconds && b.actualGuestMilliseconds===r.work.guestMilliseconds,
    'producer actual guest clock conflict');
    const all=b.allFiveSnapshotInstances;
    check(all?.start?.length===expected.counts.insts && all?.end?.length===expected.counts.insts,'producer instance denominator missing');
    let presents=0;
    for (let i=0;i<all.start.length;i++) {
      const a=all.start[i], z=all.end[i];
      check(a.instance===i && z.instance===i && a.kind===z.kind && a.tid===z.tid &&
        Number.isSafeInteger(a.frameEnds) && a.frameEnds>=0 && Number.isSafeInteger(z.frameEnds) && z.frameEnds>=a.frameEnds,
      'producer instance counter conflict');
      presents+=z.frameEnds-a.frameEnds;
    }
    check(presents===r.work.presentedFrames && b.presentedFrames===presents,'producer presentation count conflict');
  }
  check(expected && Array.isArray(expected.hash) && expected.hash.length===2 &&
    expected.hash.every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff), r.app+': missing full replay hash');
  check(expected.counts && ['xcalls','icalls','mem','memBytes','insts'].every(k=>Number.isSafeInteger(expected.counts[k])&&expected.counts[k]>=0), 'complete crossing counts required');
  check(expected.firstMark===r.work.startBatch && expected.lastMark===r.work.endBatch && expected.runCalls===r.work.replayCalls,'producer work mismatch');
  check(Array.isArray(segments),'explicit replay segment list required');
  for (const [i,s] of segments.entries()) check(s.path===r.replay.path+'.s'+(i+1),'noncontiguous replay segment chain');
  let presentationDenominator={source:alternate?'per-instance DirectX present_pace / get_present_frame_ends':r.work.presentSource,
    presentations:r.work.presentedFrames,logicalGameFrames:null};
  if (Object.hasOwn(e,'presentationDenominator')) {
    const d=e.presentationDenominator, [start,end]=e.boundaries||[];
    check(d?.source==='gdi-only-changed-display-publications-v1' && d.logicalFrames===null && d.logicalGameFrames===null &&
      d.mixed===0 && d.gdiDisplayChanges===r.work.presentedFrames,'unsupported/conflicting presentation denominator');
    check(e.boundaries?.length===2 && start.batch===expected.firstMark && end.batch===expected.lastMark &&
      end.guestMilliseconds-start.guestMilliseconds===r.work.guestMilliseconds,'GDI actual boundary conflict');
    const dx={};
    equal(Object.keys(start.presentation.rows),Object.keys(end.presentation.rows),'GDI instance set conflict');
    for (const [id,row] of Object.entries(start.presentation.rows)) {
      check(row.frameEnds===0 && end.presentation.rows[id].frameEnds===0,'GDI mixed DirectX counters');dx[id]=0;
    }
    equal(d.dxByThread,dx,'GDI DirectX denominator conflict');
    const audited=require('../lib/gdi-display-audit.js').audit(log('display-ledger.json'),start.presentation.gdiDisplay,end.presentation.gdiDisplay);
    check(audited.gdiDisplayChanges===d.gdiDisplayChanges && audited.publications===d.publications && audited.mixed===0,'GDI ledger denominator conflict');
    presentationDenominator={...d,presentations:d.gdiDisplayChanges};
  }
  return {expected,segments,presentationDenominator};
}

function loadSuite(directory, options = {}) {
  check(fs.existsSync(directory), `suite unavailable: ${directory}; no authentic captures collected`);
  const entries = fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  check(entries.length > 0, 'suite empty; no authentic captures collected');
  const suite = entries.map(entry => {
    check(entry.isDirectory() && !entry.isSymbolicLink(), `unexpected suite entry: ${entry.name}`);
    return loadRecipe(path.join(directory, entry.name), options);
  });
  check(new Set(suite.map(x => x.recipe.app)).size === suite.length, 'duplicate suite app');
  return suite;
}

function cpuMetric(value = 'user+system') {
  check(['user', 'user+system'].includes(value), 'cpuMetric must be user or user+system');
  return value;
}
// Receipts always retain both counters; selection affects derived metrics only.
function selectedCpuMicroseconds(cpu, metric) {
  return cpuMetric(metric) === 'user' ? cpu.userMicroseconds : cpu.userMicroseconds + cpu.systemMicroseconds;
}

function validateRecord(record, loaded, engine, { synthetic = false, cpuMetric: metric } = {}) {
  requireMeasurementIntegration(loaded);
  metric = cpuMetric(metric);
  const r = loaded.recipe;
  const candidate=loaded.testedBuild;
  check(require('node:util').isDeepStrictEqual(record.testedBuild,candidate),'tested build identity mismatch (candidate records require explicit admission)');
  if(candidate) require('./canonical-cpu-gate.cjs').verifyCandidate(candidate);
  check(!loaded.preparation && r.kind === 'game-measurement', 'preparation is not a game measurement');
  check(ENGINES.includes(engine), 'unsupported engine');
  check(record.schemaVersion === 1 && record.kind === (synthetic ? 'synthetic-test' : 'game-measurement') &&
    record.synthetic === synthetic, 'synthetic/invalid record cannot be a game measurement');
  check(record.app === r.app && record.commit === (candidate?.commit || r.commit) &&
    record.recipeSha256 === loaded.recipeSha256, 'record recipe identity mismatch');
  for (const key of ['wasm', 'replay', 'snapshot', 'input']) {
    check(record[`${key}Sha256`] === (key==='wasm' && candidate ? candidate.moduleSha256 : r[key].sha256), `record ${key} hash mismatch`);
  }
  check(record.sourcePatchSha256 === (r.sourcePatch && r.sourcePatch.sha256), 'record patch mismatch');
  check(record.engine && record.engine.name === engine, 'engine mismatch');
  for (const key of ['version', 'tier', 'architecture', 'host']) {
    check(typeof record.engine[key] === 'string' && record.engine[key].trim() &&
      record.engine[key] !== 'unknown', `engine ${key} missing`);
  }
  validateShape(record.engine.executableSha256, hashSchema, 'engine hash');
  validateShape(record.runnerSha256, hashSchema, 'runner hash');
  check(record.status === 'complete' && record.exitCode === 0 && record.signal === null &&
    record.replayVerified === true && record.snapshotRestored === true, 'incomplete replay');
  check(record.engineTermination?.status === 'verified' &&
    record.engineTermination.exitCode === 0 && record.engineTermination.signal === null &&
    record.engineTermination.source === 'wait4-child-receipt',
  'verified engine-child termination receipt required; outer replay CLI exit is insufficient');
  check(sameWork(record.work, r.work), 'engine fixed work mismatch');
  const capture = synthetic ? null : readJSON(loaded.artifacts.evidence);
  if (capture && (Object.hasOwn(capture,'presentationDenominator') || Object.hasOwn(capture,'expectedFullMemoryHash'))) {
    // Retained --records and comparison callers do not go through the capture
    // producer. Validate its original clock/counter endpoints and GDI ledger
    // here too; copying assertions can pair a partial/empty diagnostic window
    // with the recipe's positive full-window denominator.
    const denominator = projectCapture(loaded).presentationDenominator;
    check(require('node:util').isDeepStrictEqual(record.presentationDenominator,denominator),'record presentation provenance mismatch');
  }
  const cpu = record.cpu;
  check(cpu && cpu.source === 'process-user-system' && cpu.scope === 'whole-process' &&
    cpu.allThreads === true && cpu.descendants === 'none', 'CPU provenance must be whole-process user+system, all threads, no descendants (includes compile/restore/tier-up/verification)');
  check(cpu.counterApi === 'wait4(child).ru_utime+ru_stime' &&
    cpu.target === 'engine-process', 'CPU counter API/engine target missing or unsupported');
  for (const key of ['userMicroseconds', 'systemMicroseconds']) {
    check(Number.isSafeInteger(cpu[key]) && cpu[key] >= 0, `invalid CPU ${key}`);
  }
  const total = cpu.userMicroseconds + cpu.systemMicroseconds;
  check(Number.isSafeInteger(total) && total > 0, 'CPU total must be positive');
  const selected = selectedCpuMicroseconds(cpu, metric);
  check(selected > 0, 'selected CPU must be positive');
  check(cpu.userMicroseconds>0,'USER CPU must be positive');
  if(r.replayTransport)require('./perf-compressed-measurement.cjs').validateSample(record,loaded);
  return { cpuScope: cpu.scope, cpuMetric: metric, cpuMilliseconds: selected / 1000,
    userCpuMilliseconds: cpu.userMicroseconds / 1000, systemCpuMilliseconds: cpu.systemMicroseconds / 1000,
    guestMilliseconds: r.work.guestMilliseconds,
    presentedFrames: r.work.presentedFrames };
}

function coverage(apps, requiredApps, synthetic = false) {
  if (requiredApps === undefined) return { requiredApps: null, targetGames: null, missingApps: null, targetMet: false };
  check(Array.isArray(requiredApps) && requiredApps.length > 0 &&
    requiredApps.every(app => typeof app === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(app)) &&
    new Set(requiredApps).size === requiredApps.length, 'unique nonempty required app identities required');
  const missingApps = requiredApps.filter(app => !apps.includes(app));
  return { requiredApps: [...requiredApps], targetGames: requiredApps.length, missingApps,
    targetMet: !synthetic && missingApps.length === 0 };
}

function aggregate(suite, records, options = {}) {
  const metric = cpuMetric(options.cpuMetric);
  check(Array.isArray(suite) && suite.length > 0, 'cannot aggregate an empty suite');
  check(Array.isArray(records) && records.length === suite.length * ENGINES.length,
    'expected exactly one receipt per app and engine');
  const used = new Set();
  const rows = [];
  const environments = new Map();
  let host;
  for (const loaded of suite) for (const engine of ENGINES) {
    const matches = records.filter(record => record.app === loaded.recipe.app && record.engine?.name === engine);
    check(matches.length === 1, `missing/duplicate receipt: ${loaded.recipe.app}/${engine}`);
    const record = matches[0];
    check(!used.has(record), 'duplicate receipt');
    used.add(record);
    const metrics = validateRecord(record, loaded, engine, options);
    const location = JSON.stringify([record.engine.host, record.engine.architecture]);
    check(host === undefined || host === location, 'mixed host/architecture across engines');
    host = location;
    const environment = JSON.stringify(record.engine);
    check(!environments.has(engine) || environments.get(engine) === environment,
      `mixed ${engine} host/version/tier/executable in suite`);
    environments.set(engine, environment);
    rows.push({ app: loaded.recipe.app, engine, ...metrics,
      cpuMsPerGuestSecond: metrics.cpuMilliseconds * 1000 / metrics.guestMilliseconds,
      cpuMsPerPresentedFrame: metrics.cpuMilliseconds / metrics.presentedFrames });
  }
  check(used.size === records.length, 'unexpected receipts');
  const totals = ENGINES.map(engine => {
    const group = rows.filter(row => row.engine === engine);
    const cpuMilliseconds = group.reduce((n, row) => n + row.cpuMilliseconds, 0);
    const guestMilliseconds = group.reduce((n, row) => n + row.guestMilliseconds, 0);
    const presentedFrames = group.reduce((n, row) => n + row.presentedFrames, 0);
    return { engine, cpuScope: 'whole-process', cpuMetric: metric, cpuMilliseconds,
      userCpuMilliseconds: group.reduce((n, row) => n + row.userCpuMilliseconds, 0),
      systemCpuMilliseconds: group.reduce((n, row) => n + row.systemCpuMilliseconds, 0), guestMilliseconds, presentedFrames,
      cpuMsPerGuestSecond: cpuMilliseconds * 1000 / guestMilliseconds,
      cpuMsPerPresentedFrame: cpuMilliseconds / presentedFrames };
  });
  return { kind: options.synthetic ? 'synthetic-test-only' : 'retained-game-measurements', cpuMetric: metric,
    games: suite.length, ...coverage(suite.map(x => x.recipe.app), options.requiredApps, options.synthetic), rows, totals };
}

function readRecords(directory, suite) {
  const expected = suite.flatMap(x => ENGINES.map(engine => `${x.recipe.app}.${engine}.json`)).sort();
  const actual = fs.readdirSync(directory).filter(name => name.endsWith('.json')).sort();
  check(JSON.stringify(actual) === JSON.stringify(expected), 'receipt directory has missing or unexpected JSON records');
  return expected.map(name => {
    const record = readJSON(containedFile(directory, name));
    check(name === `${record.app}.${record.engine?.name}.json`, 'receipt filename identity mismatch');
    check(Array.isArray(record.logs) && record.logs.length > 0, 'engine logs absent');
    for (const artifact of record.logs) verifyArtifact(directory, artifact);
    return record;
  });
}

// The adapter process is finite, output-bounded, and never uses a shell. No
// retries after a failure/timeout. An adapter must own/reap its engine children;
// on POSIX the process group is killed on timeout/output overflow as well.
function invokeAdapter(runner, job, { timeoutMs = 60000, maxBytes = 4 * 1024 * 1024 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [runner], { detached: process.platform !== 'win32',
      stdio: ['pipe', 'pipe', 'pipe'] });
    const chunks = { stdout: [], stderr: [] };
    let bytes = 0, failure;
    function stop(error) {
      failure ||= error;
      try {
        if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, 'SIGKILL');
        else child.kill('SIGKILL');
      } catch (e) { if (e.code !== 'ESRCH') failure = e; }
    }
    const timer = setTimeout(() => stop(new Error('adapter timed out; scope closed')), timeoutMs);
    child.on('error', error => { failure ||= error; });
    for (const stream of ['stdout', 'stderr']) child[stream].on('data', chunk => {
      bytes += chunk.length;
      if (bytes > maxBytes) stop(new Error('adapter output limit; scope closed'));
      else chunks[stream].push(chunk);
    });
    child.stdin.on('error', error => { failure ||= error; });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      const output = Object.fromEntries(Object.entries(chunks).map(([k, v]) => [k, Buffer.concat(v).toString('utf8')]));
      if (failure || code !== 0 || signal) {
        const error = failure || new Error(`adapter failed: exit=${code} signal=${signal}`);
        error.output = output;
        reject(error);
      } else resolve(output);
    });
    child.stdin.end(JSON.stringify(job));
  });
}

async function orchestrate(suite, options) {
  options = { ...options, runner: options.runner || path.join(__dirname, 'perf-warp-runner.cjs') };
  check(options.runner && options.d8 && options.sm && options.output,
    'live replay unavailable without an explicit WARP adapter, --runner, --d8, --sm and --output; use --records for retained evidence');
  check(/\.(cjs|js)$/.test(options.runner), 'runner must be a Node JavaScript adapter');
  const runner = fs.realpathSync(options.runner);
  const runnerSha256 = sha256(fs.readFileSync(runner));
  const engines = {};
  for (const name of ENGINES) {
    const executable = fs.realpathSync(name === 'd8' ? options.d8 : options.sm);
    check(fs.statSync(executable).isFile(), 'engine executable must be a file');
    engines[name] = { executable, executableSha256: sha256(fs.readFileSync(executable)) };
  }
  // Do not overwrite or mix an earlier run's evidence.
  fs.mkdirSync(options.output);
  const records = [];
  for (const loaded of suite) for (const engine of ENGINES) {
    const stem = `${loaded.recipe.app}.${engine}`;
    const saveLogs = output => Object.entries(output).map(([stream, content]) => {
      const name = `${stem}.${stream}.log`;
      // Even an empty stderr is retained; the receipt references stdout only.
      fs.writeFileSync(path.join(options.output, name), content, { flag: 'wx' });
      return { path: name, sha256: sha256(content) };
    });
    let output;
    try {
      output = await invokeAdapter(runner, { schemaVersion: 1, operation: 'fixed-work-replay',
        ...loaded, engine: { name: engine, ...engines[engine] }, runnerSha256 },
      loaded.recipe.replayTransport?.cpuScope==='engine-process'?{timeoutMs:960000,maxBytes:8*1024*1024}:undefined);
    } catch (error) {
      if (error.output) saveLogs(error.output);
      throw error;
    }
    const logs = saveLogs(output).filter(log => log.path.endsWith('.stdout.log'));
    const record = JSON.parse(output.stdout);
    check(record.runnerSha256 === runnerSha256 &&
      record.engine?.executableSha256 === engines[engine].executableSha256, 'adapter/engine executable hash mismatch');
    validateRecord(record, loaded, engine, options);
    // Detect changed inputs/runner/engines before accepting the next job.
    check(sha256(fs.readFileSync(runner)) === runnerSha256 &&
      sha256(fs.readFileSync(engines[engine].executable)) === engines[engine].executableSha256,
    'adapter/engine changed during replay');
    check(loadRecipe(loaded.directory).recipeSha256 === loaded.recipeSha256, 'recipe changed during replay');
    record.logs = logs;
    fs.writeFileSync(path.join(options.output, `${stem}.json`), JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
    records.push(record);
  }
  return aggregate(suite, records, options);
}

function parseArgs(argv) {
  const [command = 'help', ...args] = argv;
  check(['help', 'schema', 'preparation-schema', 'validate', 'run'].includes(command), 'unknown command');
  const options = {};
  for (const arg of args) {
    if (arg.startsWith('--cpu-metric=')) {
      check(!Object.hasOwn(options, 'cpuMetric'), 'duplicate cpu metric');
      options.cpuMetric = cpuMetric(arg.slice('--cpu-metric='.length));
      continue;
    }
    const match = /^--(suite|records|runner|d8|sm|output|required-apps)=(.+)$/.exec(arg);
    check(match && !Object.hasOwn(options, match[1]), `invalid/duplicate option: ${arg}`);
    if (match[1] === 'required-apps') {
      check(!Object.hasOwn(options, 'requiredApps'), 'duplicate required apps');
      options.requiredApps = match[2].split(',');
      coverage([], options.requiredApps);
    } else options[match[1]] = path.resolve(match[2]);
  }
  check(!(options.records && (options.runner || options.d8 || options.sm || options.output)),
    '--records cannot be combined with live-run options');
  check(command === 'run' || Object.keys(options).every(key => ['suite', 'requiredApps'].includes(key) && command === 'validate'),
    'options not applicable to command');
  return { command, options };
}
async function main(argv = process.argv.slice(2)) {
  // `perf-suite.js --box=... --baseline=... --candidate=...` is the release perf
  // suite (tools/perf-release-suite.js, docs/perf-suite.md); the subcommands
  // below are the replay/recipe protocol.
  if (argv[0] && argv[0].startsWith('--')) return require('./perf-release-suite.js').main();
  const { command, options } = parseArgs(argv);
  if (command === 'schema') { console.log(JSON.stringify(RECIPE_SCHEMA, null, 2)); return; }
  if (command === 'preparation-schema') { console.log(JSON.stringify(PREPARATION_SCHEMA, null, 2)); return; }
  if (command === 'help') {
    console.log('perf-suite schema | preparation-schema | validate [--suite=DIR] | run --records=DIR [--suite=DIR]\n' +
      'Live: run --runner=ADAPTER.cjs --d8=PATH --sm=PATH --output=NEW_DIR [--suite=DIR]\n' +
      'Bundled runner: perf-warp-runner.cjs; supply native engine binaries and reviewed captures.\n' +
      'Coverage: --required-apps=APP1,APP2,...; unspecified coverage cannot pass a corpus gate.\n' +
      'CPU: run --cpu-metric=user|user+system (default user+system); both counters retained.\n' +
      'See the source header for recipe, capture evidence and adapter contracts.');
    return;
  }
  const suite = loadSuite(options.suite || path.join(ROOT, 'scratch', 'perf-suite'),
    { allowPreparations: command === 'validate' });
  if (command === 'validate') {
    const measurements = suite.filter(item => !item.preparation).length;
    console.log(JSON.stringify({ validatedRecipes: measurements, preparations: suite.length - measurements,
      ...coverage(suite.filter(item => !item.preparation).map(item => item.recipe.app), options.requiredApps),
      targetMet: false })); // Validated recipes alone are not measured engine receipts.
    return;
  }
  const report = options.records ? aggregate(suite, readRecords(options.records, suite), options) : await orchestrate(suite, options);
  console.log(JSON.stringify(report, null, 2));
}
module.exports = { RECIPE_SCHEMA, PREPARATION_SCHEMA, ENGINES, sha256, cpuMetric, selectedCpuMicroseconds, validateRecipe, loadRecipe, projectCapture, loadSuite,
  replayTransport, projectCompressedQualification, requireMeasurementIntegration, validateRecord, aggregate, coverage, readRecords, parseArgs, main };
if (require.main === module) main().catch(error => { console.error(`perf-suite: ${error.message}`); process.exitCode = 1; });
