'use strict';
// snapshot/session.js -- CLI snapshot orchestration (test/run.js).
//
//   tl;dr
//   --snapshot-save=B:PATH[,B2:PATH2]  save at the top of batch B
//        B+:PATH  slide to the first quiescent batch >= B
//        B+N:PATH  the same, but at most N batches past B; then stop the run
//                  with the last refusal reason
//   --snapshot-save-exit               stop after the last save
//   --snapshot-load=PATH               restore at the top of the loop, continue at N
//   --snapshot-retranslate             with a load: rebuild every translation
//        even when the TRANSLATION_ONLY flags match the save's
//   --snapshot-verify-at=M:OUT.json    at the top of batch M write
//        {memHash, crossing digest since the save/load batch, part digests}
//        and stop (tools/snapshot-verify.js compares two such reports)
//   --snapshot-info=PATH               print the chunk table and exit
//   --snapshot-census=FILE             per loop top: refusal (or -) and the
//        live host state the parts would save as data (registry.live)
//   --snapshot-control                 arm a session with no path, for the
//        --control/--control-stdin commands snapshot-save and snapshot-load
//        (docs/cli-run.md): session.requestSave(path) queues a save at the
//        next quiet loop top; session.restoreFrom(path) restores over boot
//
//   session.active                     any flag present (else zero cost: no
//                                      gexport, no wrappers, no registry use)
//   session.prepareBytes(bytes)        gexport twin when active
//   session.addInstance(exports, kind) every native instance, creation order
//   session.wrapImports(host)          crossing digest (verify only)
//   session.setWorkers(backend, { inheritedWasmGlobals })
//        guest-thread Workers (--threads, S8): one WRKR chunk (that Worker's
//        SNAP: instance globals + worker JS state) per Worker, descriptors in
//        META.workers; restore builds the Workers before memory and adopts
//        the SNAPs after it. inheritedWasmGlobals() is the setter table a
//        spawn under this run inherits (a retranslating load probes each
//        fresh Worker's policy with it)
//   await session.restoreAtStart()     -> start batch (0 without a load)
//   await session.atLoopTop(batch)     save / verify; returns 'stop' to end
//
// RESTORE OVER BOOT: a restored process boots exactly like the saving one up
// to the batch loop (PE load, DLL resolution, host factories), then the top
// of the loop overwrites memory, every instance's globals and every
// registered host part with batch N's, and the loop continues at N. There is
// no second "skip the PE loader" code path to keep in step with boot.
const fs = require('fs');
const crypto = require('crypto');
const { createSnapshotRegistry } = require('./registry');
const format = require('./format');
const wasm = require('./wasm-state');

function parseSaves(spec) {
  if (!spec) return [];
  return String(spec).split(',').filter(Boolean).map(item => {
    const m = /^(\d+)(?:(\+)(\d*))?:(.+)$/.exec(item);
    if (!m) throw new Error(`--snapshot-save: expected B[+[N]]:PATH, got ${item}`);
    // B+N: slide at most N batches past B (B+ alone: until the run ends).
    return { batch: +m[1], slide: m[2] === '+', maxSlide: m[3] ? +m[3] : Infinity, path: m[4], done: false, lastReason: null };
  });
}

function createSnapshotSession({ getArg, hasFlag, log = console.log, fingerprint = {}, translation = [], meta = {} }) {
  const saves = parseSaves(getArg('snapshot-save', null));
  const loadPath = getArg('snapshot-load', null);
  const referenceBase = getArg('snapshot-save-reference-base', null);
  const deltaBase = getArg('snapshot-save-delta-base', null);
  const pageDelta = hasFlag('snapshot-save-delta-pages');
  if (pageDelta && !deltaBase) throw Error('snapshot: page delta requires default delta base');
  const deltaBaseAt = parseSaves(getArg('snapshot-save-delta-base-at', null));
  if (deltaBaseAt.length && (!deltaBase || deltaBaseAt.some(v => v.slide ||
    deltaBaseAt.findIndex(x => x.batch === v.batch) !== deltaBaseAt.indexOf(v))))
    throw Error('snapshot: delta base-at requires default delta base and unique exact batches');
  if (referenceBase && deltaBase) throw Error('snapshot: choose reference or delta storage');
  const storageKind = deltaBase ? 'delta' : 'reference';
  const reference = referenceBase || deltaBase ? {
    ...(deltaBase ? { kind: pageDelta ? 'page-delta' : 'delta' } : {}), base: referenceBase || deltaBase,
    maxOutputBytes: +getArg(`snapshot-save-${storageKind}-max-bytes`, 'NaN'),
    minimumFreeBytes: +getArg(`snapshot-save-${storageKind}-min-free-bytes`, 'NaN'),
  } : null;
  const infoPath = getArg('snapshot-info', null);
  const verifySpec = getArg('snapshot-verify-at', null);
  const verify = verifySpec ? (() => {
    const m = /^(\d+):(.+)$/.exec(verifySpec);
    if (!m) throw new Error('--snapshot-verify-at: expected M:OUT.json');
    return { batch: +m[1], out: m[2] };
  })() : null;
  // --snapshot-census=FILE: one line per loop top, `batch<TAB>refusal|-<TAB>live
  // notes` -- where a given host state is live, so a test can save exactly there.
  const censusPath = getArg('snapshot-census', null);
  const census = censusPath ? [] : null;
  if (census) process.on('exit', () => fs.writeFileSync(censusPath, census.join('\n') + '\n'));
  const controlled = hasFlag('snapshot-control');
  // A tree child (lib/snapshot/process-tree.js) is a session with no flag of
  // its own: its parent saves, loads and verifies it.
  const treeChild = !!getArg('snapshot-tree-child', null);
  const active = !!(saves.length || loadPath || verify || census || controlled || treeChild);
  const tree = require('./process-tree').createProcessTree({ active, getArg, log });
  // A may load an earlier seed before earning the checkpoint C will load.
  // Count from that first successful pre-END save, not from the seed. Tree
  // participants must make the same choice before restoring their seeds.
  const deferVerifyArm = tree.deferVerifyArm || !!(verify && saves.some(s => s.batch < verify.batch));
  const registry = createSnapshotRegistry();
  const natives = []; // { exports, kind, tid }
  let globalsList = null, moduleSha = null, memory = null;
  let crossing = [0x811c9dc5 | 0, 0]; let crossings = 0; let armed = tree.bornArmed; let armedAt = armed ? 0 : -1;
  let loaded = null; // chunks of the loaded file
  let workers = null; // GuestThreadHost (S8)
  let workerWasmGlobals = null; // () => this run's spawn-inherited setter table
  // A process send in a session runs through the backend's saved send table
  // (data at any save point), not a live promise.
  const setWorkers = (backend, { inheritedWasmGlobals = null } = {}) => {
    workers = backend;
    workerWasmGlobals = inheritedWasmGlobals;
    if (backend && typeof backend.enableSnapshotSends === 'function') backend.enableSnapshotSends();
  };
  const saveWorkers = async () => {
    if (!workers || !workers.threadLinks || (!workers.threadLinks.size && !workers._localLink))
      return { reason: null, nextSlot: workers ? workers._nextSlot : 1, workers: [] };
    return workers.snapshotSave();
  };
  const localBusy = l => !!l && !!(l.rootSend || l.processSends ||
    (l.frames && l.frames.length) || (l.sendDrivers && l.sendDrivers.length));
  const workersDigest = w => {
    const h = crypto.createHash('sha256');
    for (const x of w.workers) h.update(JSON.stringify([x.desc.slot, x.desc.tid, x.snap.globals,
      x.snap.js.guestThreadDlls, x.snap.js.guestThreadDetached]));
    return h.digest('hex').slice(0, 16);
  };
  const treeRoot = getArg('snapshot-tree-root', null);
  const config = { fingerprint, translation, meta: treeRoot && meta.exe ? Object.assign({}, meta, { exe: String(meta.exe).split(treeRoot).join('<tree-root>') }) : meta };

  if (infoPath) {
    const chunks = format.readSnapshot(infoPath);
    for (const c of chunks) log(`[snapshot-info] ${c.tag} ${c.id || ''} raw=${c.data.length} stored=${c.stored}`);
    const m = chunks.find(c => c.tag === 'META');
    if (m) log('[snapshot-info] META ' + m.data.toString('utf8'));
    process.exit(0);
  }

  let compiled = null;
  const prepareBytes = bytes => {
    if (!active) return bytes;
    moduleSha = crypto.createHash('sha256').update(bytes).digest('hex');
    globalsList = wasm.mutableGlobals(bytes);
    return (compiled = wasm.prepareModuleBytes(bytes));
  };
  const bindMemory = m => { memory = m; };
  const addInstance = (exportsObj, kind, tid = 0) => {
    if (active) natives.push({ exports: exportsObj, kind, tid });
  };
  // Crossing digest: every import call (name index, instance, args, result).
  const F = 0x01000193;
  const mix = v => {
    crossing[0] = Math.imul(crossing[0] ^ (v | 0), F);
    crossing[1] = (crossing[1] + Math.imul(v | 0, (crossings << 1) | 1)) | 0;
  };
  const f64 = new Float64Array(1), f64u = new Int32Array(f64.buffer);
  const mixVal = v => {
    if (typeof v === 'number') {
      if (Number.isInteger(v) && Math.abs(v) <= 0xffffffff) mix(v);
      else { f64[0] = v; mix(f64u[0]); mix(f64u[1]); }
    } else if (typeof v === 'bigint') { mix(Number(v & 0xffffffffn)); mix(Number((v >> 32n) & 0xffffffffn)); }
    else if (v === undefined) mix(0x7fff0001);
    else mix(0x7fff0002);
  };
  const importIds = new Map();
  // Only guest-caused crossings count: those with a guest `run` export on the
  // stack. The host also calls exports on its own schedule (the compositor
  // reads window origins, input maps points, the desktop publishes rows), and
  // those import calls are host presentation, not guest execution; a restored
  // run repaints on a different schedule. "run on the stack" is each
  // instance's run-depth global, which only the snapshot twin has (injected
  // around the run export by wasm-state.addRunDepth), O(1) per crossing: a captured JS
  // stack per import call cost ~0.4 ms and stalled Moorhuhn 3's audio-rate
  // imports for hours. One JS thread runs one instance at a time, so any
  // non-zero depth means this import call is under a guest run.
  let depthFns = [], depthFor = -1;
  const guestCaused = () => {
    if (depthFor !== natives.length) {
      depthFns = natives.map(n => n.exports[wasm.RUN_DEPTH]).filter(g => g instanceof WebAssembly.Global);
      if (natives.length && !depthFns.length) throw new Error('snapshot VERIFY: module is not the run-depth twin');
      depthFor = natives.length;
    }
    for (const g of depthFns) if (g.value) return true;
    return false;
  };
  // --snapshot-crossing-log=FILE: the crossings themselves, to find the first
  // divergent one when two digests differ.
  const crossLogFile = getArg('snapshot-crossing-log', null);
  const crossLog = crossLogFile ? [] : null;
  if (crossLog) process.on('exit', () => fs.writeFileSync(crossLogFile, crossLog.join('\n') + '\n'));
  const wrapImports = (host, instanceTag = 0) => {
    if (!verify && !tree.verifyMode) return host;
    for (const [name, fn] of Object.entries(host)) {
      // log_i32 is a print channel (lib/host-imports.js prints only under
      // DBG_INV): --uop-census and the cache-overflow note speak through it,
      // so how much it is called depends on translation, not on the guest.
      if (typeof fn !== 'function' || name === 'log_i32') continue;
      if (!importIds.has(name)) importIds.set(name, importIds.size + 1);
      const id = importIds.get(name) * 64 + (instanceTag & 63);
      // Stable ids need a stable order: names are hashed, not numbered by
      // first wrap, so a restored process that wraps in another order agrees.
      let h = 0x811c9dc5 | 0;
      for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), F);
      const key = h ^ (instanceTag & 63);
      void id;
      host[name] = function (...args) {
        if (!armed || !guestCaused()) return fn.apply(this, args);
        crossings++; mix(key);
        for (const a of args) mixVal(a);
        const r = fn.apply(this, args);
        if (crossLog && crossLog.length < 400000) crossLog.push(`${instanceTag} ${name}(${args.join(',')}) -> ${typeof r === 'object' ? '[obj]' : r}`);
        if (r && typeof r.then === 'function') { mix(0x7fff0003); return r; }
        mixVal(r);
        return r;
      };
    }
    return host;
  };

  const globals = () => wasm.saveGlobals(natives.map(n => n.exports), globalsList);
  const metaJson = (batch, w, tr) => ({
    format: format.FORMAT_VERSION, batch, moduleSha, gexport: 1,
    schema: registry.schemaHash(), parts: registry.ids(),
    instances: natives.map(n => ({ kind: n.kind, tid: n.tid })),
    // The main adapter's send state (a process-send root wait, table rows)
    // rides here too when it holds any.
    workers: w && (w.workers.length || localBusy(w.local)) ? { nextSlot: w.nextSlot, workers: w.workers.map(x => x.desc), local: w.local || null } : undefined,
    tree: tr && tr.children.length ? tr.children.map(c => c.desc) : undefined,
    fingerprint: config.fingerprint, translation: config.translation, meta: config.meta,
    // A tree child's file is a chunk of its parent's, which a round trip
    // compares byte for byte: no wall time in it.
    savedAt: tree.isChild ? undefined : new Date().toISOString(), node: process.version,
  });

  // Lazily-kept images in memory (the x87 80-bit image under opt/x87-lazy)
  // are written back before memory is read, by every instance that has them.
  const syncImages = () => { for (const n of natives) if (n.exports.fpu_sync_images) n.exports.fpu_sync_images(); };
  const save = async (batch, file, w, tr) => {
    const t0 = performance.now();
    const liveNow = registry.live({ batch });
    syncImages();
    const mem = wasm.saveMemory(memory);
    const glob = globals();
    const parts = registry.save({ batch });
    const chunks = [
      { tag: 'META', id: '', data: Buffer.from(JSON.stringify(metaJson(batch, w, tr))) },
      { tag: 'MEMM', id: '', data: mem.data, compress: true },
      { tag: 'GLOB', id: '', data: Buffer.from(JSON.stringify(glob)), compress: true },
      ...parts.map(p => ({ tag: 'HOST', id: p.id,
        data: Buffer.concat([Buffer.from(JSON.stringify({ v: p.version })), Buffer.from([0]),
          format.encodeHost(p.json, p.blobs)]), compress: true })),
      ...(w ? w.workers : []).map(x => ({ tag: 'WRKR', id: String(x.desc.slot),
        data: Buffer.from(JSON.stringify(x.snap)), compress: true })),
      // Child processes: each one's own WASNAP, and the files it boots from.
      ...(tr ? tr.children : []).map(c => ({ tag: 'TREE', id: c.desc.tag, data: c.bytes })),
      ...(tr ? tr.children : []).filter(c => c.files).map(c => ({ tag: 'TFIL', id: c.desc.tag,
        data: require('./process-tree').encodeFiles(c.files), compress: true })),
      { tag: 'DIGS', id: '', data: Buffer.from(JSON.stringify(registry.digests({ batch }))) },
    ];
    await format.writeSnapshot(file, chunks, reference && deltaBaseAt.length
      ? { ...reference, base: deltaBaseAt.find(v => v.batch === batch)?.path || reference.base } : reference);
    const size = fs.statSync(file).size;
    log(`[snapshot] saved batch ${batch} -> ${file} (${mem.pages} pages, ${natives.length} instances, ` +
      `${parts.length} parts${tr && tr.children.length ? `, ${tr.children.length} child process(es)` : ''}, ` +
      `${(size / 1048576).toFixed(1)} MB, ${Math.round(performance.now() - t0)} ms)`);
    if (liveNow.length) log(`[snapshot] saved live: ${liveNow.join('; ')}`);
  };

  const splitHost = data => {
    const z = data.indexOf(0);
    const head = JSON.parse(data.toString('utf8', 0, z));
    return Object.assign({ version: head.v }, format.decodeHost(data.subarray(z + 1)));
  };

  // Diagnostic only: a schema mismatch still refuses before preflight/admit.
  // Trust a saved version only from one complete, decodable HOST record with
  // an integer version header. Missing/ambiguous/malformed records are UNKNOWN.
  const schemaDescription = (chunks, meta) => {
    const now = registry.ids().map(id => `${id}:${registry.get(id).version}`);
    const saved = meta.parts.map(id => {
      let version = 'UNKNOWN';
      const matches = chunks.filter(c => c.tag === 'HOST' && c.id === id);
      if (matches.length === 1) {
        try {
          const data = matches[0].data, z = data.indexOf(0);
          if (z > 0) {
            const head = JSON.parse(data.toString('utf8', 0, z));
            if (head && !Array.isArray(head) && Number.isInteger(head.v))
              version = splitHost(data).version;
          }
        } catch (_) { /* Keep the schema refusal and an honest UNKNOWN. */ }
      }
      return `${id}:${version}`;
    });
    return `parts now ${now.join(',')}; saved ${saved.join(',')}`;
  };

  const readLoad = path => {
    const chunks = format.readSnapshot(path);
    // Cardinality belongs to the session schema, not the generic container
    // reader (which also carries DATA and future extension chunks).
    for (const tag of ['META', 'MEMM', 'GLOB', 'DIGS']) {
      const count = chunks.filter(c => c.tag === tag).length;
      if (count !== 1) throw new Error(`snapshot: expected exactly one ${tag} chunk, got ${count}`);
    }
    const meta = JSON.parse(chunks.find(c => c.tag === 'META').data.toString('utf8'));
    if (meta.moduleSha !== moduleSha)
      throw new Error(`snapshot: module sha256 ${moduleSha} != saved ${meta.moduleSha} (a different build)`);
    // Historical saves also included output filenames and the receipt nonce.
    // Restore with fresh host bindings without overwriting an earlier run's
    // evidence. Normalize both sides without editing the saved capsule.
    const fpNow = JSON.stringify(withoutHostBindings(config.fingerprint));
    const fpSaved = JSON.stringify(withoutHostBindings(meta.fingerprint));
    if (fpNow !== fpSaved)
      throw new Error(`snapshot: run-config fingerprint differs\n  saved ${fpSaved}\n  now   ${fpNow}`);
    // Translation-only flags (TRANSLATION_ONLY) may differ: the load then
    // rebuilds every translation under this run's flags (retranslate below).
    const xlSaved = JSON.stringify(meta.translation || []), xlNow = JSON.stringify(config.translation);
    const retranslate = xlSaved !== xlNow || hasFlag('snapshot-retranslate');
    return { chunks, meta, retranslate, xlSaved, xlNow };
  };
  // Validate identities and required parts before hooks can instantiate native
  // instances/Workers or restore can overwrite memory, globals, hosts or trees.
  // This is a structural preflight, not validation of arbitrary part JSON or
  // rollback for failures inside restore callbacks or child-process boot.
  const preflight = (chunks, meta) => {
    const knownTags = new Set(['META', 'MEMM', 'GLOB', 'DIGS', 'HOST', 'WRKR', 'TREE', 'TFIL']);
    for (const c of chunks)
      if (!knownTags.has(c.tag)) throw new Error(`snapshot: unknown session chunk ${c.tag}/${c.id}`);
    const indexed = tag => {
      const byId = new Map();
      for (const c of chunks) if (c.tag === tag) {
        if (byId.has(c.id)) throw new Error(`snapshot: duplicate ${tag}/${c.id}`);
        byId.set(c.id, c);
      }
      return byId;
    };
    const hostChunks = indexed('HOST');
    for (const id of hostChunks.keys())
      if (!registry.get(id)) throw new Error(`snapshot: unknown HOST/${id}`);
    const host = registry.ids().map(id => {
      const c = hostChunks.get(id);
      if (!c) throw new Error(`snapshot: missing HOST/${id}`);
      const part = Object.assign({ id }, splitHost(c.data));
      if (part.version !== registry.get(id).version)
        throw new Error(`snapshot: part ${id} version ${part.version} != ${registry.get(id).version}`);
      return part;
    });
    const digs = JSON.parse(chunks.find(c => c.tag === 'DIGS').data.toString('utf8'));
    for (const id of Object.keys(digs || {}))
      if (!registry.get(id)) throw new Error(`snapshot: unknown digest for part ${id}`);
    for (const id of registry.ids())
      if (!digs || !Object.prototype.hasOwnProperty.call(digs, id))
        throw new Error(`snapshot: missing digest for part ${id}`);
    // WRKR ids are String(descriptor.slot); TREE/TFIL ids are descriptor.tag.
    // TFIL is optional (pipe children carry no private boot files). A local
    // send table can require META.workers with an empty workers array.
    const identities = (descs, key, label) => {
      const ids = new Set();
      for (const d of descs) {
        const id = key(d);
        if (ids.has(id)) throw new Error(`snapshot: duplicate ${label} ${id}`);
        ids.add(id);
      }
      return ids;
    };
    const workerIds = identities(meta.workers ? meta.workers.workers : [], d => {
      // Adoption converts chunk ids back to numbers; require the numeric slot
      // identity written by snapshotSave so aliases cannot adopt another link.
      if (!Number.isSafeInteger(d.slot) || d.slot < 1)
        throw new Error(`snapshot: invalid Worker slot ${d.slot}`);
      return String(d.slot);
    }, 'Worker slot');
    const treeIds = identities(meta.tree || [], d => d.tag, 'tree tag');
    for (const [tag, ids, required] of [['WRKR', workerIds, true], ['TREE', treeIds, true], ['TFIL', treeIds, false]]) {
      const byId = indexed(tag);
      for (const id of byId.keys())
        if (!ids.has(id)) throw new Error(`snapshot: unexpected ${tag}/${id}`);
      if (required) for (const id of ids)
        if (!byId.has(id)) throw new Error(`snapshot: missing ${tag}/${id}`);
    }
    return { host, digs };
  };
  // Instances are created by the caller (restoreInstances hook) before
  // memory is written, so their instantiation side effects are overwritten.
  const restoreAtStart = async (hooks = {}) => {
    if (saves.length || loadPath || verify || controlled || treeChild) registry.boot();
    if (!loadPath) return 0;
    return restoreFrom(loadPath, hooks);
  };
  const restoreFrom = async (path, hooks = {}) => {
    const t0 = performance.now();
    const { chunks, meta, retranslate, xlSaved, xlNow } = readLoad(path);
    if (registry.schemaHash() !== meta.schema)
      throw new Error(`snapshot: host schema differs (${schemaDescription(chunks, meta)})`);
    const { host, digs } = preflight(chunks, meta);
    registry.admit(host, { batch: meta.batch });
    const transactional = registry.needsTransaction(host);
    const beforeCount = natives.length, beforeLoaded = loaded;
    const beforeArmed = armed, beforeArmedAt = armedAt;
    const undoHost = transactional ? registry.checkpoint({ batch: meta.batch }) : null;
    const beforeMemory = transactional ? wasm.saveMemory(memory).data : null;
    const beforeGlobals = transactional ? wasm.saveGlobals(natives.map(n => n.exports), globalsList) : null;
    let transaction = null, undoInstances = null, undoWorkers = null;
    try {
    if (transactional) transaction = await registry.prepareRestore(host, { batch: meta.batch, meta, host });
    if (hooks.beforeMemory) undoInstances = await hooks.beforeMemory(meta);
    if (natives.length !== meta.instances.length)
      throw new Error(`snapshot: ${natives.length} instances after restore hooks, ${meta.instances.length} saved`);
    // A retranslating load gives each guest-thread Worker this run's policy
    // too: the one a spawn under this run would give it (module boot values
    // plus the inherited setter table, read from the main instance before
    // the restore), probed in the fresh Worker and written back after adopt.
    let workerPolicy = null;
    if (meta.workers) {
      if (!workers) throw new Error('snapshot: saved with guest-thread Workers; this run has no Worker backend (--threads)');
      if (transactional) undoWorkers = workers.snapshotRestoreCheckpoint();
      if (retranslate && !workerWasmGlobals)
        throw new Error('snapshot: translation flags differ and this Worker backend has no inherited setter table to probe');
      workerPolicy = await workers.snapshotCreate(meta.workers,
        retranslate ? { xlatProbe: workerWasmGlobals() } : {});
    }
    // This run's translation policy (boot + its own flags), per instance,
    // read before the restore overwrites it with the saved run's.
    let policy = null;
    if (retranslate) {
      if (!natives.every(n => typeof n.exports.xlat_policy_get === 'function'))
        throw new Error('snapshot: translation flags differ but this build has no xlat_policy_get/xlat_reset');
      policy = natives.map(n => Array.from({ length: n.exports.xlat_policy_count() }, (_, k) => n.exports.xlat_policy_get(k)));
    }
    const pages = wasm.restoreMemory(memory, chunks.find(c => c.tag === 'MEMM').data);
    wasm.restoreGlobals(natives.map(n => n.exports), globalsList,
      JSON.parse(chunks.find(c => c.tag === 'GLOB').data.toString('utf8')));
    if (policy) {
      natives.forEach((n, i) => {
        policy[i].forEach((v, k) => n.exports.xlat_policy_set(k, v));
        n.exports.xlat_reset();
      });
      log(`[snapshot] retranslate: saved ${xlSaved}, now ${xlNow}: µop programs, verdicts, hot table and decode caches rebuilt under this run's flags` +
        (workerPolicy && workerPolicy.size ? ` (main + ${workerPolicy.size} guest-thread Worker(s))` : ''));
    }
    if (meta.workers) await workers.snapshotAdopt(chunks.filter(c => c.tag === 'WRKR')
      .map(c => [+c.id, JSON.parse(c.data.toString('utf8'))]), retranslate ? { xlat: workerPolicy } : {});
    await registry.restore(host, { batch: meta.batch });
    // Child processes re-fork now and restore over their own boot (before
    // the digests: part `process-tree` counts them).
    tree.restore(meta.tree, chunks);
    // Every part must come back in the same canonical form it was saved in.
    const now = registry.digests({ batch: meta.batch });
    const bad = Object.keys(digs).filter(k => digs[k] !== now[k]);
    if (bad.length) {
      const where = bad.map(id => {
        const saved = host.find(h => h.id === id);
        const again = registry.get(id).save({ batch: meta.batch });
        return `${id} at ${firstDiff(saved && saved.json, again && again.json, '$')}`;
      });
      throw new Error(`snapshot: restored part digests differ: ${where.join('; ')}`);
    }
    if (transaction) await transaction.commit();
    loaded = meta;
    log(`[snapshot] loaded ${path}: batch ${meta.batch}, ${pages} pages, ${natives.length} instances, ` +
      `${host.length} parts${meta.tree ? `, ${meta.tree.length} child process(es)` : ''}, ${Math.round(performance.now() - t0)} ms`);
    if ((verify || tree.verifyMode) && !deferVerifyArm) { armed = true; armedAt = meta.batch; }
    if (transaction) await transaction.finish();
    return meta.batch;
    } catch (error) {
      if (!transactional) throw error;
      const errors = [error];
      if (undoWorkers) try { await undoWorkers(); } catch (undo) { errors.push(undo); }
      if (transaction) try { await transaction.rollback(); } catch (undo) { errors.push(undo); }
      if (typeof undoInstances === 'function') try { await undoInstances(); } catch (undo) { errors.push(undo); }
      natives.splice(beforeCount);
      try {
        wasm.restoreMemory(memory, beforeMemory);
        wasm.restoreGlobals(natives.map(n => n.exports), globalsList, beforeGlobals);
        await undoHost();
      } catch (undo) { errors.push(undo); }
      loaded = beforeLoaded;
      armed = beforeArmed; armedAt = beforeArmedAt;
      if (errors.length > 1) throw new AggregateError(errors, 'snapshot restore and rollback failed');
      throw error;
    }
  };

  const buildReport = async batch => {
    await registry.settle({ batch });
    const w = await saveWorkers();
    if (w.reason) throw new Error(`[snapshot] refused at batch ${batch}: threads: ${w.reason} (VERIFY compare point)`);
    syncImages();
    // The compare point need not be quiet, only encodable; when it is not,
    // the quiesce reason (e.g. a DirectDraw frame layer) is the refusal.
    let digests;
    try { digests = registry.digests({ batch }); } catch (e) {
      const reason = registry.quiesce({ batch });
      if (!reason) throw e;
      throw new Error(`[snapshot] refused at batch ${batch}: ${reason} (VERIFY compare point)`);
    }
    const report = {
      batch, from: armedAt, memHash: wasm.memoryHash(memory).map(x => x.toString(16)),
      guestHash: guestHash(memory),
      crossings, crossingDigest: [crossing[0] >>> 0, crossing[1] >>> 0].map(x => x.toString(16)),
      parts: digests, instances: natives.length,
      globals: wasm.saveGlobals(natives.map(n => n.exports), globalsList),
    };
    if (w.workers.length) report.parts.workers = workersDigest(w);
    // Each instance's translation policy (07d xlat_policy_get): what a
    // retranslating load must leave equal to a fresh boot under its flags.
    if (natives.every(n => typeof n.exports.xlat_policy_get === 'function'))
      report.xlatPolicy = { instances: natives.map(n => Array.from({ length: n.exports.xlat_policy_count() },
        (_, k) => n.exports.xlat_policy_get(k))), workers: w.workers.map(x => [x.desc.slot, x.xlat]) };
    const parts = {};
    for (const p of registry.save({ batch })) parts[p.id] = { json: p.json, blobs: p.blobs.map(b => b.length) };
    // What part `workers` digests, so a mismatch names its global.
    if (w.workers.length) parts.workers = { json: w.workers.map(x => ({ slot: x.desc.slot, tid: x.desc.tid,
      globals: x.snap.globals, dlls: x.snap.js.guestThreadDlls, detached: x.snap.js.guestThreadDetached })), blobs: [] };
    // Child processes: their whole reports, digested as part `tree`.
    if (tree.hasChildren()) {
      const children = await tree.verifyReports();
      report.parts.tree = crypto.createHash('sha256').update(JSON.stringify(children)).digest('hex').slice(0, 16);
      parts.tree = { json: children, blobs: [] };
    }
    return { report, parts };
  };
  const writeVerify = async batch => {
    const { report, parts } = await buildReport(batch);
    const compressed = verify.out.endsWith('.gz');
    const write = (file, text) => fs.writeFileSync(file, compressed ? require('node:zlib').gzipSync(Buffer.from(text)) : text);
    write(verify.out, JSON.stringify(report, null, 1));
    write(verify.out.replace(/\.json(?:\.gz)?$/, '') + '.parts.json' + (compressed ? '.gz' : ''), JSON.stringify(parts));
    log(`[snapshot-verify] batch ${batch}: mem ${report.memHash.join(':')} crossings ${crossings} ` +
      `digest ${report.crossingDigest.join(':')} -> ${verify.out}`);
  };

  let refusedLogged = new Set();
  // Returns 'stop' when the run should end before executing this batch.
  // A save at this loop top: null, or why the process (tree) is not quiet.
  const trySave = async (batch, file) => {
    await registry.settle({ batch });
    const reason = registry.quiesce({ batch });
    if (reason) return reason;
    const w = await saveWorkers();
    if (w.reason) return require('./refusals').assertAllowed('a guest-thread Worker', `threads: ${w.reason}`);
    const tr = tree.hasChildren() ? await tree.save() : null;
    if (tr && tr.reason) return `tree: ${tr.reason}`;
    await save(batch, file, w, tr);
    return null;
  };
  const arm = async batch => {
    if (!armed) { armed = true; armedAt = batch; }
    await tree.arm();
  };
  const atLoopTop = async batch => {
    try { return await atLoopTopSettled(batch); }
    finally { await registry.release({ batch }); }
  };
  const atLoopTopSettled = async batch => {
    // A tree child parks here until its parent says step, serving the
    // parent's save/verify/arm requests meanwhile.
    if (tree.isChild) await tree.childTop({
      save: file => trySave(batch, file),
      verify: async () => (await buildReport(batch)).report,
      arm: () => arm(batch),
    });
    if (census) {
      // As at a save point: settle first, then the first refusal (a Worker's
      // own, asked with probe, after the host parts').
      await registry.settle({ batch });
      const live = registry.live({ batch });
      let reason = registry.quiesce({ batch });
      if (!reason && workers && workers.threadLinks && workers.threadLinks.size) {
        const w = await workers.snapshotSave({ probe: true });
        if (w.reason) reason = require('./refusals').assertAllowed('a guest-thread Worker', `threads: ${w.reason}`);
      }
      census.push(`${batch}\t${reason || '-'}\t${live.join('; ')}`);
    }
    for (const s of saves) {
      if (s.done || batch < s.batch) continue;
      if (batch > s.batch && !s.slide) continue;
      if (batch > s.batch + s.maxSlide) {
        throw new Error(`[snapshot] no quiet batch in ${s.batch}..${s.batch + s.maxSlide} for ${s.path}; last refusal: ${s.lastReason}`);
      }
      const reason = await trySave(batch, s.path);
      if (reason) {
        if (!s.slide) throw new Error(`[snapshot] refused at batch ${batch}: ${reason}`);
        s.lastReason = reason;
        if (!refusedLogged.has(reason)) { refusedLogged.add(reason); log(`[snapshot] batch ${batch} not quiet (${reason}); sliding`); }
        continue;
      }
      s.done = true; s.savedAt = batch;
      if (verify && !armed) await arm(batch);
    }
    // A verifier can request an exact endpoint save at its compare boundary.
    // Honor that save before stopping, so full MEMM/GLOB can be compared.
    if (verify && batch === verify.batch) { await writeVerify(batch); return 'stop'; }
    if (hasFlag('snapshot-save-exit') && saves.length && saves.every(s => s.done)) return 'stop';
    // Child processes run this batch now, one at a time (lockstep).
    await tree.step();
    return null;
  };
  // Saves whose batch was never reached (or never quiet) are a failure.
  // A --control snapshot-save: the next loop top that is quiet (it slides
  // past refusals, which it logs once each, like B+). Returns the request;
  // its done/batch/error fields are what snapshot-status reports.
  const requestSave = path => {
    if (!controlled) throw new Error('snapshot-save needs a run started with --snapshot-control');
    if (typeof path !== 'string' || !path) throw new Error('snapshot-save needs a path');
    const s = { batch: 0, slide: true, maxSlide: Infinity, path, done: false, lastReason: null, control: true };
    saves.push(s);
    return s;
  };
  const finish = () => {
    tree.release();
    const missed = saves.filter(s => !s.done);
    if (missed.length) {
      log(`[snapshot] FAILED: no save at ${missed.map(s => s.control ? `control:${s.path}` : s.batch + (s.slide ? '+' : '')).join(', ')}`);
      process.exitCode = 3;
    }
  };

  return { active, registry, prepareBytes, compiledBytes: () => compiled, bindMemory, addInstance, wrapImports, setWorkers,
    restoreAtStart, restoreFrom, requestSave, controlled, saves, atLoopTop, finish, natives, loading: !!loadPath, tree,
    // Arguments for a forked child process (it joins the tree, lockstep).
    // A session's --tick-ms-per-batch goes down the tree: a lockstep child on
    // the CPU service clock retires no blocks while it waits, so its finite
    // waits on a local event never came due. On the batch clock every
    // stepped batch is the same guest time in every process of the tree.
    treeChildArgs: () => [...tree.childArgs({ verifying: !!verify || tree.verifyMode, armed, deferVerifyArm: deferVerifyArm && !armed }),
      ...(getArg('tick-ms-per-batch', null) !== null ? [`--tick-ms-per-batch=${getArg('tick-ms-per-batch', null)}`] : [])],
    loadedMeta: () => loaded, verifying: !!verify,
    peekLoadMeta: () => loadPath ? JSON.parse(format.readSnapshot(loadPath, { verify: false })
      .find(c => c.tag === 'META').data.toString('utf8')) : null };
}

// Every flag changes guest-visible execution unless it is listed here as
// diagnostic/run-length only. A blacklist on purpose: an unknown new flag
// is part of the fingerprint, so a mismatch refuses instead of drifting.
// --threads-serial picks one schedule out of those a parallel --threads run
// may take; the saved state is the same, so a parallel (free-run) save may be
// continued serially (test/test-cli-snapshot-freerun.js) and vice versa.
const NON_EXECUTION = /^--(gdi-display-audit$|gml-diff$|threads-serial$|snapshot-|frozen|trace|quiet|png|max-batches|max-seconds|input(?:-file)?=|replay-|count|value-probe|break|watch|dump|no-build|wasm=|stuck-after|verbose|log|cpu-window|cpu-prof|handler-hist|hist-json(?:=|-blocks=)|hot-block-dump=|profile|no-close|screenshot|video|latency|census|crossing-census|gpu-stream-dump|api-stats|stats)/;
// Flags that only change how guest code is translated (the µop tier's
// policy and its census), never guest state: out of the fingerprint, kept in
// META.translation. A load whose list differs from the save's (or any load
// with --snapshot-retranslate) writes this run's policy globals back over the
// restored ones and drops every translation (07d xlat_policy_*, xlat_reset).
// Every flag here must set only globals in that list; anything else (e.g.
// --aggressive-stack, which elides stack stores) stays in the fingerprint.
const TRANSLATION_ONLY = new RegExp('^--(?:' + [
  'uop', 'no-uop', 'uop-census', 'uop-win-census', 'uop-x87-census', 'uop-reguard-lazy', 'uop-reguard-span',
  'uop-heads', 'uop-xrange', 'uop-r2-window', 'no-uop-volatile', 'uop-evict', 'uop-poor-work', 'uop-icg-mega',
  'no-uop-mcopy', 'uop-retry-ladder', 'no-uop-retry-ladder', 'uop-trace-heads', 'no-uop-trace-heads',
  'no-uop-trace-cut', 'uop-muldiv', 'uop-muldiv-mask', 'no-uop-muldiv', 'no-uop-intx', 'uop-icall', 'uop-iat',
  'uop-sse', 'no-uop-sse', 'uop-sse-native', 'no-uop-sse-native', 'no-uop-sse-packed', 'uop-opt', 'uop-mmx', 'no-uop-mmx',
  'uop-x87', 'no-uop-x87', 'no-uop-x87-native', 'uop-leave', 'no-uop-leave', 'uop-rep', 'no-uop-rep',
  'no-uop-nobump', 'uop-desk-bump', 'no-uop-hot-sticky', 'uop-hot-age', 'block-exec-walk-k',
  'uop-icall-retry', 'no-uop-icall-retry', 'uop-icg-respec', 'uop-evict-strikes', 'uop-opt2', 'uop-qsort', 'no-uop-qsort',
].join('|') + ')(?:=.*)?$');
// The memory only translation lives in: µop programs, compiler scratch and
// hot table (its halving epoch in $BX_RG_BASE with the block executor's
// region-walk memo), decoded threaded code and its page index/directory. Two runs
// that translated the same guest differently (other TRANSLATION_ONLY flags,
// or a retranslating load) differ here and nowhere else in memory.
// The same for an instance's mutable globals (WAT names): the decoder's
// scratch and threaded-code cursor, the decode cache and page index, chain
// and block-exec state, the µop tier, and their counters. A guest-thread
// Worker's SNAP holds every global (part `workers`); under a retranslating
// load these differ from a fresh boot and nothing else does. The policy
// globals among them are compared on their own (VERIFY xlatPolicy).
// test/test-snapshot-translation-flags.js names them via build/watx-facts.json.
const TRANSLATION_GLOBALS = /^\$(?:d_|page_|cur_page_|cache_|chain_|bx_|uop_|uc_|uwc_|UOP_|ip$|mr_val$|thread_alloc$|thread_flush_pending$)/;
const TRANSLATION_REGIONS = ['UOP_HOT', 'UOP_ARENA', 'UOP_THREAD_ARENAS', 'UOP_ARENA_BIG', 'UOP_CSCRATCH',
  'UOP_C2SCRATCH', 'BX_RG_BASE', 'PAGE_INDEX_ARENA', 'PAGE_DIR_BASE', 'OP_INDEX_REGION', 'THREAD_CACHE_BASE'];
// sha256 (16 hex) of memory with TRANSLATION_REGIONS skipped: the verify
// report's guestHash, equal for two runs that differ only in translation.
function guestHash(memory) {
  const { REGIONS } = require('../region-map.generated');
  const cut = TRANSLATION_REGIONS.map(n => {
    if (!REGIONS[n]) throw new Error(`snapshot: no region ${n} in lib/region-map.generated.js`);
    return [REGIONS[n].base, REGIONS[n].end];
  }).sort((a, b) => a[0] - b[0]);
  const all = new Uint8Array(memory.buffer), h = crypto.createHash('sha256');
  let at = 0;
  for (const [lo, hi] of cut) {
    if (lo > at) h.update(all.subarray(at, Math.min(lo, all.length)));
    at = Math.max(at, hi);
  }
  if (at < all.length) h.update(all.subarray(at));
  return h.digest('hex').slice(0, 16);
}
// Match only the supported host transport flags, not future execution flags
// that happen to start with "control". Preserve non-array custom fingerprints.
const CONTROL_TRANSPORT = /^--(?:control(?:=\d+)?|control-host=.+|control-stdin)$/;
// Only the actual host output path/receipt options are bindings. Keep the
// audio byte cap, VFS extraction filters, repaint cadence and unknown look-alikes
// in the fingerprint. save-vfs selects only the host export directory at exit;
// it does not supply guest files (unlike vfs-mount/vfs-tree).
const OUTPUT_BINDING = /^--(?:audio-out|native-exit-receipt|native-invocation-token|save-vfs)=.+$/;
function withoutHostBindings(fingerprint) {
  return Array.isArray(fingerprint)
    ? fingerprint.filter(a => !CONTROL_TRANSPORT.test(a) && !OUTPUT_BINDING.test(a)) : fingerprint;
}
// First path where two encoded part graphs differ (restore diagnostics).
function firstDiff(a, b, path) {
  if (a === b) return null;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null)
    return `${path}: ${String(JSON.stringify(a)).slice(0, 160)} != ${String(JSON.stringify(b)).slice(0, 160)}`;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = firstDiff(a[k], b[k], `${path}.${k}`);
    if (d) return d;
  }
  return null;
}

function runFingerprint(argv) {
  return withoutHostBindings(require('./process-tree').normalizeTreeRoot(argv))
    .filter(a => a.startsWith('--') && !NON_EXECUTION.test(a) && !TRANSLATION_ONLY.test(a)).sort();
}
// The translation-only flags of argv, sorted: META.translation.
function translationArgs(argv) {
  return argv.filter(a => TRANSLATION_ONLY.test(a)).sort();
}

// ThreadManager's instantiateCooperative, made to register each cooperative
// thread instance (in creation order) and digest its import crossings.
// Facades copy exported Global objects, so a facade's exports reach them.
function cooperative(session, inner) {
  if (!session.active) return inner;
  const make = inner || ((module, imports) => new WebAssembly.Instance(module, imports));
  return (module, imports) => {
    const tid = imports && Number.isInteger(imports.__tid) ? imports.__tid : -1;
    if (imports && imports.host) session.wrapImports(imports.host, tid + 1);
    const inst = make(module, imports);
    session.addInstance(inst.exports, 'coop', tid);
    return inst;
  };
}

module.exports = { firstDiff, createSnapshotSession, parseSaves, runFingerprint, translationArgs, TRANSLATION_ONLY, TRANSLATION_REGIONS,
  TRANSLATION_GLOBALS, cooperative };
