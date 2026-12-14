#!/usr/bin/env node
'use strict';

// build/watx-facts.json — what the WATX compile already knew, as data.
//
// The compiler's pass 1 resolves every declaration in the closure: the region
// map as allocated, every (layout ...)/(layout-union ...)/(view ...)/(enum ...)
// lowered to offsets, the export/import/function/global index spaces and the
// data segments. Several build gates used to re-derive the same answers by
// re-parsing and re-expanding the whole 25 MB tree in their own process (4-6 s
// of CPU each). tools/build-compile-wat.js now asks the compiler for these
// facts (`compile(..., { facts: true })`, a generic WATX option) and writes
// them here; a gate reads them back with loadFreshFacts().
//
// FRESHNESS IS PROVED, NOT ASSUMED. The document records the SHA-256 of every
// src/*.wat(x) byte the compile read and of the compiler sources that read
// them. loadFreshFacts() re-hashes both and returns null on any difference —
// a missing file, an edited fragment, a new fragment, a compiler edit, a shaken
// (non-canonical) build. A caller that gets null computes the answer itself the
// way it always did, so a gate is never less correct for having the file and
// never depends on build order for correctness, only for speed.
//
// Schema: docs/watx-facts.md. `WINE_WATX_FACTS=0` forces every reader onto its
// own fallback (the A/B control for "the facts path changes nothing").
//
// CLI:
//   node tools/watx-facts.js            # fresh? and a one-line summary
//   node tools/watx-facts.js --json     # print the document if fresh
//   node tools/watx-facts.js --verify-build [--facts=FILE] [--module=FILE]

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DEFAULT_PATH = path.join(ROOT, 'build', 'watx-facts.json');
const SCHEMA = 'watx-facts';
const VERSION = 1;
const COMPILER_FILES = ['compiler-parser.js', 'compiler-stages.js', 'compiler-codegen.js', 'compiler.js'];
// The byte-producing build path, including the code selecting compile/stamp
// configuration. Keep separate from the historical declaration-cache compiler
// fingerprint: legacy facts may still serve that cache, never strict preflight.
// The compat overlay is included conservatively: the driver prepares both
// artifacts together. Output paths, names/reuse opt-ins and build gates do not
// otherwise change the canonical tail-call bytes.
const BUILD_FILES = Object.freeze([
  'tools/build-compile-wat.js',
  'tools/watx-closure.js',
  'tools/protected-writer-entries.js',
  'tools/watx.js',
  'tools/region-layout-hash.js',
  'lib/dispatch-trampoline.js',
  'tools/watx-facts.js',
]);

const sha256 = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');

function buildFingerprint(root = ROOT) {
  const h = crypto.createHash('sha256').update('wine-build-provenance-v1\0');
  for (const file of BUILD_FILES) {
    h.update(file + '\0');
    h.update(sha256(fs.readFileSync(path.join(root, file))) + '\0');
  }
  return { version: 1, sha256: h.digest('hex') };
}

function compilerFingerprint(root = ROOT) {
  const h = crypto.createHash('sha256');
  for (const f of COMPILER_FILES) {
    h.update(f + '\0');
    h.update(fs.readFileSync(path.join(root, 'tools', 'watx-src', f)));
    h.update('\0');
  }
  return h.digest('hex');
}

function sourceHashes(dir = SRC) {
  const out = {};
  for (const f of fs.readdirSync(dir).sort()) {
    if (!/\.(wat|watx)$/.test(f)) continue;
    out[f] = sha256(fs.readFileSync(path.join(dir, f)));
  }
  return out;
}

// The document tools/build-compile-wat.js writes: the compiler's facts plus the
// build-side provenance needed to prove them current.
function buildFactsDocument(compilerFacts, closure, shake) {
  const inputs = {};
  for (const name of Object.keys(closure.inputs || {}).sort()) inputs[name] = closure.inputs[name];
  return {
    schema: SCHEMA,
    version: VERSION,
    generator: 'tools/build-compile-wat.js',
    entry: closure.entry || null,
    canonical: !shake,
    regionShake: shake ? shake.value : null,
    compiler: compilerFingerprint(),
    build: buildFingerprint(),
    inputs,
    module: compilerFacts,
  };
}

function writeFactsText(text, file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text + '\n');
  fs.renameSync(tmp, file);
}

function writeFacts(doc, file = DEFAULT_PATH) {
  writeFactsText(JSON.stringify(doc), file);
}

// The facts document as JSON text NOW, with `artifact` (the final module's
// fingerprint, known only after the last compile) appended at write time.
// tools/build-compile-wat.js holds this text, not the document, through the
// compat compile: the parsed object graph costs ~2x its 3.5 MB of JSON in live
// heap at the compiler's peak. The bytes written are exactly
// JSON.stringify({ ...doc, artifact }) — `artifact` is the last key either way.
function serializeFactsPending(doc) {
  if ('artifact' in doc) throw Error('serializeFactsPending: document already has an artifact');
  const text = JSON.stringify(doc);
  return Object.freeze({
    write(artifact, file = DEFAULT_PATH) {
      writeFactsText(`${text.slice(0, -1)},"artifact":${JSON.stringify(artifact)}}`, file);
    },
  });
}

// The facts, if and only if they describe the tree and compiler on disk now.
// Returns { facts, reason } — facts null with a reason when not usable.
function loadFacts(options = {}) {
  if (process.env.WINE_WATX_FACTS === '0') return { facts: null, reason: 'disabled by WINE_WATX_FACTS=0' };
  const root = path.resolve(options.root || ROOT);
  const file = path.resolve(root, options.file || 'build/watx-facts.json');
  let doc;
  try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {
    return { facts: null, reason: `${path.relative(ROOT, file)} unreadable (${e.code || e.message})` };
  }
  if (!doc || doc.schema !== SCHEMA || doc.version !== VERSION) return { facts: null, reason: 'schema/version mismatch' };
  if (doc.canonical !== true) return { facts: null, reason: 'facts are from a shaken (non-canonical) build or canonical is not boolean true' };
  // Version 1 permits additive fields; older declaration-cache fixtures omit
  // regionShake. Preserve that absence, but a present value must agree with
  // buildFactsDocument's canonical output (null), even without a build pin.
  if (Object.hasOwn(doc, 'regionShake') && doc.regionShake !== null)
    return { facts: null, reason: 'canonical facts have contradictory regionShake metadata' };
  if (doc.entry !== 'src/main.watx') return { facts: null, reason: `facts are for entry ${doc.entry}` };
  let now;
  try {
    if (doc.compiler !== compilerFingerprint(root)) return { facts: null, reason: 'compiler sources changed since the facts were written' };
    // Absent ONLY is the explicit legacy declaration-cache policy. A present
    // but stale/invalid build identity must never be treated as legacy.
    if (Object.hasOwn(doc, 'build')) {
      if (!doc.build || doc.build.version !== 1 || !/^[a-f0-9]{64}$/.test(doc.build.sha256))
        return { facts: null, reason: 'build transformation/configuration fingerprint invalid; rebuild with tools/build.sh' };
      if (doc.build.sha256 !== buildFingerprint(root).sha256)
        return { facts: null, reason: 'build transformation/configuration sources changed since the facts were written' };
    }
    const src = options.srcDir ? path.resolve(root, options.srcDir) : path.join(root, 'src');
    if (!doc.inputs || !Object.keys(doc.inputs).length) return { facts: null, reason: 'compiler inputs missing from facts' };
    now = Object.fromEntries(fs.readdirSync(src).filter(f => /\.(wat|watx)$/.test(f)).map(f => [f, null]));
    // Input keys are VFS basenames, NOT repository-relative paths. Never
    // resolve them against cwd (or against the facts file's directory).
    for (const [name, hash] of Object.entries(doc.inputs)) {
      if (path.basename(name) !== name || !/^[^\\/]+\.(wat|watx)$/.test(name) || !/^[a-f0-9]{64}$/.test(hash))
        return { facts: null, reason: `invalid compiler input: ${name}` };
      const actual = sha256(fs.readFileSync(path.join(src, name)));
      if (actual !== hash)
        return { facts: null, reason: `compiler input changed: src/${name}` };
      now[name] = actual;
    }
  } catch (e) {
    return { facts: null, reason: `compiler input/provenance unreadable (${e.code || e.message}): ${e.path || ''}` };
  }
  const a = Object.keys(now), b = Object.keys(doc.inputs || {});
  if (a.length !== b.length || a.some(k => doc.inputs[k] !== now[k])) {
    return { facts: null, reason: 'src/ changed since the facts were written' };
  }
  return { facts: doc, reason: null };
}

function loadFreshFacts(options) { return loadFacts(options).facts; }

function moduleFingerprint(bytes) { return { bytes: bytes.length, sha256: sha256(bytes) }; }

// Strict preflight for a current gameplay preparation. Unlike the build-gate
// cache reader, missing provenance is an error, never a request to fall back.
// Both relative paths are rooted at the repository, independent of caller cwd.
function verifyBuildProvenance(options = {}) {
  const { facts, reason } = loadFacts(options);
  if (!facts) throw new Error(`build provenance: ${reason}`);
  if (!Object.hasOwn(facts, 'build'))
    throw new Error('build provenance: build transformation/configuration fingerprint missing; rebuild with tools/build.sh');
  const expected = facts.artifact;
  if (!expected || !Number.isSafeInteger(expected.bytes) || expected.bytes <= 0 || !/^[a-f0-9]{64}$/.test(expected.sha256))
    throw new Error('build provenance: module fingerprint missing/invalid; rebuild with tools/build.sh');
  const root = path.resolve(options.root || ROOT);
  const moduleFile = path.resolve(root, options.moduleFile || 'build/wine-assembly.wasm');
  let actual;
  try { actual = moduleFingerprint(fs.readFileSync(moduleFile)); }
  catch (e) { throw new Error(`build provenance: module unreadable (${e.code || e.message}): ${moduleFile}`); }
  if (actual.bytes !== expected.bytes || actual.sha256 !== expected.sha256)
    throw new Error(`build provenance: module fingerprint mismatch: ${moduleFile}`);
  return { facts, moduleFile, ...actual, inputCount: Object.keys(facts.inputs).length };
}

// Lowered declarations in the exact shape lowerIR returns them (Maps rebuilt),
// so a consumer that used to call lowerIR({layoutsOnly:true}) can switch to the
// facts without touching the code that walks the records.
function loweredDeclarations(doc) {
  const m = doc.module;
  const out = [];
  for (const rec of m.declarations) {
    if (rec.type === 'layout-lowered') {
      out.push(Object.assign({}, rec, { fieldByName: new Map(rec.fields.map(f => [f.name, f])) }));
    } else if (rec.type === 'enum-lowered') {
      out.push(Object.assign({}, rec, { members: new Map(Object.entries(rec.members)) }));
    } else {
      out.push(rec);
    }
  }
  return out;
}

module.exports = {
  DEFAULT_PATH, SCHEMA, VERSION,
  buildFactsDocument, writeFacts, serializeFactsPending, loadFacts, loadFreshFacts, loweredDeclarations, compilerFingerprint, sourceHashes,
  moduleFingerprint, verifyBuildProvenance, BUILD_FILES, buildFingerprint,
};

if (require.main === module) {
  if (process.argv.includes('--verify-build')) {
    const arg = name => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
    try {
      const verified = verifyBuildProvenance({ file: arg('facts'), moduleFile: arg('module') });
      console.log(`watx-facts: build verified — ${verified.inputCount} inputs, ${verified.bytes} bytes, SHA-256 ${verified.sha256}`);
    } catch (e) { console.error(e.message); process.exitCode = 1; }
  } else {
    const { facts, reason } = loadFacts();
    if (process.argv.includes('--json')) {
      if (!facts) { console.error(`watx-facts: not fresh: ${reason}`); process.exit(1); }
      process.stdout.write(JSON.stringify(facts, null, 2) + '\n');
    } else if (!facts) {
      console.log(`watx-facts: not fresh: ${reason}`);
      process.exit(1);
    } else {
      const m = facts.module;
      console.log(`watx-facts: fresh — ${Object.keys(facts.inputs).length} inputs, ` +
        `${m.declarations.filter(d => d.type === 'layout-lowered').length} layouts, ` +
        `${m.regions ? m.regions.regions.length : 0} regions, ${m.functions.length} functions, ` +
        `${m.exports.length} exports, ${m.globals.length} globals, ${m.data.length} data segments`);
    }
  }
}
