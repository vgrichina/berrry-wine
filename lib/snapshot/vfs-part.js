(function() {
'use strict';
// snapshot/vfs-part.js -- the `vfs` snapshot part (docs/snapshot.md).
//
//   tl;dr
//   A restored run boots the same app, so its VFS at the loop top already
//   holds every file the saving run had at ITS loop top. The part records
//   that boot baseline (path -> entry object, data reference) in both runs
//   and saves only the difference:
//     clean file  same entry object + same data reference as at boot
//                 (every VFS write replaces entry.data, so a write is a new
//                 reference) -> metadata only (attrs, times, name)
//                 plus the effective boot byte identity for eager files
//     dirty file  created, rewritten, truncated -> bytes as a blob
//     gone file   in the baseline, not in the map -> listed for deletion
//   plus open handles, find handles, counters, read faults, file ids, and
//   the host continuations as data: a parked lazy read (the IO_WAIT request,
//   re-filled by the restored host), a resumable read's progress, fill
//   attempts, lazy chunk-cache residency (re-read from the provider) and
//   directory change watches (re-registered with the host's callbacks),
//   and file mappings: section handles, views and parked MapViewOfFile
//   operations. settle() first finishes every lazy mapping fill and every
//   chunk fetch in flight (the guest is stopped; these are the same fetches
//   the IO_WAIT service would await), so what is saved is their result.
//   A read parked or resumed on a closed handle is saved naming the tombstone.
//   Throws (never silent): a dirty file still backed by a lazy provider.
const codec = (typeof require === 'function' ? require('./codec') : globalThis.SnapshotCodec);


// Entry fields that are bytes or backing, never metadata.
const ENTRY_BACKING = new Set(['data', '_capacityData', '_provider', '_size', '_offset', '_length',
  '_cacheProviderRead']);
const isDataAccessor = entry => {
  const d = Object.getOwnPropertyDescriptor(entry, 'data');
  return !!(d && d.get);
};
// The data reference without materializing a lazy entry. A provider entry
// keeps its `data` accessor after the provider is released (read or
// written); from then on the accessor holds the bytes and reads no provider.
const lazy = entry => isDataAccessor(entry) && !!entry._provider;
const dataRef = entry => lazy(entry) ? entry._provider : entry.data;
const byteIdentity = data => ({ kind: 'eager', size: data.byteLength,
  sha256: require('crypto').createHash('sha256').update(data).digest('hex') });

function registerVfsPart(registry, vfs, { identify = byteIdentity } = {}) {
  let baseline = null;   // Map normalized path -> { entry, data, identity }

  const ioStates = () => [vfs, ...vfs._threadIo.values()];
  const meta = entry => {
    const o = {};
    for (const k of Object.keys(entry)) {
      if (ENTRY_BACKING.has(k) || typeof entry[k] === 'function') continue;
      o[k] = entry[k];
    }
    return o;
  };

  // --- host continuations saved as data (docs/snapshot.md) -------------
  // A parked lazy read is a REQUEST: the restored host's next IO_WAIT
  // service fills it again from the same provider. Records name the file by
  // its open handle; the restored record is the one vfs.handles revives.
  // A closed handle's record stays in vfs.handles as a tombstone, so it is
  // named too; a retry on it fails as it would have (no identity matches).
  const handleOf = rec => {
    if (!rec) return null;
    for (const [h, r] of vfs.handles) if (r === rec) return h >>> 0;
    return null;
  };
  const mapsnap = () => vfs._mappingSnapshot || null;
  const ioPairs = () => [[1, vfs], ...vfs._threadIo];
  const pendingRec = io => {
    const p = io.pendingRead;
    if (p && !p.fileRecord) return null;   // a mapping fill: saved with the mappings
    return p ? { handle: handleOf(p.fileRecord), path: p.path, pos: p.pos, attempts: p.attempts,
      offset: p.offset, length: p.length } : null;
  };
  // A ReadFile that parked part-way keeps its progress for the identical retry.
  const progressRec = io => {
    const g = io._readProgress;
    return g ? { handle: handleOf(g.fileRecord), bufGA: g.bufGA, nToRead: g.nToRead, startPos: g.startPos,
      moved: g.moved, bytesRead: g.bytesRead } : null;
  };
  // Fill attempts per open file (the read-fault latch after three). A record
  // for another entry or provider is the same as none (readFile ignores it).
  const retriesRec = io => {
    const out = [];
    if (!io._readRetries) return out;
    for (const [h, r] of vfs.handles) {
      const x = io._readRetries.get(r), e = vfs.fileEntry(r);
      if (x && e && x.entry === e && x.provider === e._provider) out.push([h >>> 0, { pos: x.pos, length: x.length, attempts: x.attempts }]);
    }
    return out;
  };
  // Lazy providers (--lazy-ranges): which chunks are resident decides
  // whether a read parks, and a park is a batch boundary the guest feels, so
  // residency is state. A snapshot session turns background prefetch off
  // (test/run.js), so residency follows the guest's reads alone.
  const isChunkCache = c => !!c && c._chunks instanceof Map && c._pinned instanceof Map && Number.isInteger(c.chunkSize);
  const caches = () => {
    const out = new Map(); // cache -> first path naming it
    for (const [p, e] of vfs.files) if (isChunkCache(e._provider) && !out.has(e._provider)) out.set(e._provider, p);
    return out;
  };
  const cacheRecs = () => [...caches()].map(([c, p]) => ({ p, chunks: [...c._chunks.keys()], pinned: [...c._pinned.keys()],
    lastEnd: c._lastEnd, sequential: c._sequential, fetched: [...c._fetched], used: [...c._used], stats: Object.assign({}, c.stats) }));
  const watchRecs = () => [...vfs.changeNotifications].map(([h, w]) => [h >>> 0,
    { directory: w.directory, watchSubtree: w.watchSubtree, filter: w.filter, armed: w.armed, pending: w.pending }]);
  // A whole-file materialize park (an RTF open, a profile/INI read): settle
  // finished its fill, so the operation is its result -- error or none.
  const materializeRec = io => {
    const r = io._rtfOpen, i = io._iniRead;
    return {
      rtf: r ? { path: r.path, access: r.access, flagsAttrs: r.flagsAttrs, ready: !!r.ready, error: r.error,
        length: r.pending ? r.pending.length : 0, parked: !!r.pending && io.pendingRead === r.pending } : null,
      ini: i ? { fileName: i.fileName, isWide: i.isWide, path: i.path, error: i.error ? String(i.error.message || i.error) : null,
        length: i.pending ? i.pending.length : 0, parked: !!i.pending && io.pendingRead === i.pending } : null,
    };
  };
  const continuations = () => ({
    io: ioPairs().map(([tid, io]) => [tid, pendingRec(io), progressRec(io), retriesRec(io), materializeRec(io)]),
    caches: cacheRecs(), watches: watchRecs(),
  });

  const pick = () => {
    const entryPath = new Map();
    for (const [p, e] of vfs.files) entryPath.set(e, p);
    const files = [];
    for (const [p, e] of vfs.files) {
      const b = baseline && baseline.get(p);
      const clean = !!b && b.entry === e && b.data === dataRef(e);
      const rec = { p, meta: meta(e), id: vfs._fileIdentity.ids.get(e) || 0 };
      if (clean) rec.clean = b.identity;
      if (!clean) {
        if (lazy(e)) throw new Error(`snapshot vfs: ${p} changed but is still provider-backed`);
        const d = e.data;
        // The logical bytes: a view into a growth buffer would save the
        // capacity, which depends on write history.
        rec.data = d.byteOffset || d.byteLength !== d.buffer.byteLength ? d.slice() : d;
      }
      files.push(rec);
    }
    const gone = baseline ? [...baseline.keys()].filter(p => !vfs.files.has(p)) : [];
    return {
      files, gone, entryPath,
      dirs: vfs.dirs, cwd: vfs.cwd,
      handles: vfs.handles, findHandles: vfs.findHandles,
      counters: [vfs._nextHandle, vfs._nextLegacyHandle, vfs._nextFindHandle, vfs._tempCounter,
        vfs._fileIdentity.next, !!vfs._diskHandlesRetired],
      readFaults: vfs.readFaults, readFault: vfs.readFault || 0,
      threadIo: [...vfs._threadIo].map(([tid, s]) => [tid, { readFault: s.readFault, readFaults: s.readFaults, active: s.active }]),
      readOnlyDrives: vfs.readOnlyDrives,
      cont: continuations(),
      mappings: mapsnap() ? mapsnap().state() : null,
    };
  };
  // Inside handles/find records an entry is written as the path naming it.
  const copts = picked => ({
    skip: (k, v) => typeof v === 'function' || k === '_capacityData' || k === '_readRetries' || k === 'entryPath',
    replace: (v, path) => {
      if (path.startsWith('$.files')) return undefined;
      const p = picked && picked.entryPath.get(v);
      return p !== undefined ? { file: p } : undefined;
    },
    revive: t => vfs.files.get(t.file),
  });

  registry.register({
    id: 'vfs', version: 2, owner: 'lib/filesystem.js', after: ['clock'],
    claims: ['VirtualFS'],
    boot: () => {
      baseline = new Map();
      // Capture effective boot bytes, after overlay hydration. Never touch a
      // provider's data accessor: provider-source identity remains a caller
      // precondition, not a byte-identity claim by this part.
      for (const [p, e] of vfs.files) baseline.set(p, { entry: e, data: dataRef(e),
        identity: lazy(e) ? { kind: 'provider' } : identify(e.data) });
    },
    admit: ({ json, blobs }) => {
      if (!baseline) throw new Error('snapshot vfs: no boot baseline (registry.boot() not called)');
      const saved = codec.decode(json, blobs, { revive: () => null });
      for (const f of saved.files) {
        if (f.p !== vfs._normPath(f.p)) throw new Error(`snapshot vfs: non-normalized file ${f.p}`);
        if ('data' in f) continue; // Saved dirty bytes replace the boot entry.
        if (!f.clean || !['eager', 'provider'].includes(f.clean.kind))
          throw new Error(`snapshot vfs: clean file ${f.p} has no baseline identity`);
        const e = vfs.files.get(f.p);
        if (!e) throw new Error(`snapshot vfs: clean file ${f.p} missing after boot (different app files?)`);
        if (f.clean.kind === 'provider') continue; // No reads or source guarantee.
        if (lazy(e)) throw new Error(`snapshot vfs: clean eager file ${f.p} is provider-backed after boot`);
        const now = identify(e.data);
        if (now.size !== f.clean.size || now.sha256 !== f.clean.sha256)
          throw new Error(`snapshot vfs: clean file ${f.p} boot bytes differ`);
      }
      // Extra boot files would otherwise survive restore and alter guest
      // lookup/enumeration. Dirty saved paths and explicit deletions are fine.
      const paths = Object.fromEntries([...saved.files.map(f => [f.p, true]), ...saved.gone.map(p => [p, true])]);
      for (const p of vfs.files.keys())
        if (!Object.prototype.hasOwnProperty.call(paths, p))
          throw new Error(`snapshot vfs: extra boot file ${p}`);
    },
    // A parked read, a resumable read, a directory watch and the file
    // mappings are saved (see continuations above); mapping fills and chunk
    // fetches are finished here first, so only their results are state.
    settle: async () => {
      if (mapsnap()) await mapsnap().settle();
      for (const io of ioStates()) {
        for (const op of [io._rtfOpen, io._iniRead]) {
          if (op && op.pending && !op.ready) await Promise.resolve().then(() => op.pending.provider.fill()).catch(() => {});
        }
      }
      for (;;) {
        const inflight = [...caches().keys()].flatMap(c => [...c._inflight.values()]);
        if (!inflight.length) break;
        await Promise.allSettled(inflight);
      }
    },
    // After settle() none of these can hold: an invariant break, thrown.
    quiesce: () => {
      const { invariant } = (typeof require === 'function' ? require('./refusals') : globalThis.SnapshotRefusals);
      if (mapsnap() && mapsnap().unsettled()) invariant('a lazy file mapping fill did not settle');
      for (const c of caches().keys()) if (c._inflight.size) invariant('a lazy chunk fetch did not settle');
      return null;
    },
    live: () => {
      const notes = [];
      for (const [tid, s] of ioPairs()) {
        if (s.pendingRead) notes.push(`T${tid} lazy read parked ${s.pendingRead.path}@${s.pendingRead.pos}+${s.pendingRead.length}`);
        if (s._readProgress) notes.push(`T${tid} resumable read ${s._readProgress.bytesRead}/${s._readProgress.nToRead}`);
      }
      const ms = mapsnap() && mapsnap().state();
      if (ms && ms.pending.length) notes.push(`${ms.pending.length} parked MapViewOfFile`);
      if (vfs.changeNotifications.size) notes.push(`${vfs.changeNotifications.size} directory change notification(s)`);
      return notes.length ? notes.join(', ') : null;
    },
    save: () => {
      if (!baseline) throw new Error('snapshot vfs: no boot baseline (registry.boot() not called)');
      const picked = pick();
      return codec.encode(picked, copts(picked));
    },
    digest: () => {
      const picked = pick();
      return codec.digest(picked, copts(picked));
    },
    restore: ({ json, blobs }) => {
      // Handles name files by path. A file with saved bytes gets a new entry
      // object, so a first decode lists those paths and the real decode
      // revives handles to fresh objects that the file loop fills in place;
      // a clean file is the boot entry itself.
      const probe = codec.decode(json, blobs, Object.assign(copts(null), { revive: () => null }));
      const fresh = new Map(probe.files.filter(x => 'data' in x).map(x => [x.p, {}]));
      const v = codec.decode(json, blobs, Object.assign(copts(null),
        { revive: t => fresh.get(t.file) || vfs.files.get(t.file) }));
      for (const p of v.gone) vfs.files.delete(p);
      const ids = new WeakMap();
      const keep = new Set(v.files.map(f => f.p));
      for (const p of [...vfs.files.keys()]) if (!keep.has(p) && !(baseline && baseline.has(p))) vfs.files.delete(p);
      for (const f of v.files) {
        let e = vfs.files.get(f.p);
        if ('data' in f) {
          e = Object.assign(fresh.get(f.p), f.meta, { data: f.data });
          vfs.files.set(f.p, e);
        } else {
          if (!e) throw new Error(`snapshot vfs: clean file ${f.p} missing after boot (different app files?)`);
          for (const k of Object.keys(e)) if (!ENTRY_BACKING.has(k) && typeof e[k] !== 'function' && !(k in f.meta)) delete e[k];
          Object.assign(e, f.meta);
        }
        if (f.id) ids.set(e, f.id);
      }
      // File enumeration is saved state, including clean boot entries. Their
      // asynchronous mount completion order may differ in the fresh browser.
      const orderedFiles=v.files.map(f=>[f.p,vfs.files.get(f.p)]);
      vfs.files.clear();for(const [p,e] of orderedFiles)vfs.files.set(p,e);
      vfs._fileIdentity.ids = ids;
      codec.assignInPlace(vfs.dirs, v.dirs);
      vfs.cwd = v.cwd;
      codec.assignInPlace(vfs.handles, v.handles);
      codec.assignInPlace(vfs.findHandles, v.findHandles);
      [vfs._nextHandle, vfs._nextLegacyHandle, vfs._nextFindHandle, vfs._tempCounter,
        vfs._fileIdentity.next, vfs._diskHandlesRetired] = v.counters;
      codec.assignInPlace(vfs.readFaults, v.readFaults);
      vfs.readFault = v.readFault;
      vfs.pendingRead = null; vfs._readProgress = null;
      vfs._readRetries = new WeakMap();
      vfs._threadIo.clear();
      for (const [tid, s] of v.threadIo) vfs._threadIo.set(tid, Object.assign(
        { pendingRead: null, _readRetries: new WeakMap() }, s));
      codec.assignInPlace(vfs.readOnlyDrives, v.readOnlyDrives);
      // The baseline stays this run's own boot: a restored dirty file is a
      // new entry object, so a save from here carries its bytes again.
      return restoreContinuations(v.cont).then(() => {
        if (v.mappings) {
          if (!mapsnap()) throw new Error('snapshot vfs: file mappings saved, but this host has no mapping table');
          mapsnap().restore(v.mappings);
        }
        // Admission and all continuation/mapping restores must succeed before
        // the overlay is asked to publish the restored dirty files/deletions.
        // Clean boot files remain inputs, with no publication obligation.
        if (typeof vfs.snapshotRestoredFiles === 'function') {
          vfs.snapshotRestoredFiles(v.files.filter(f => 'data' in f).map(f => f.p), v.gone);
        }
      });
    },
  });

  async function restoreContinuations(cont) {
    const record = h => {
      const r = vfs.handles.get(h >>> 0);
      if (!r) throw new Error(`snapshot vfs: saved read names handle 0x${(h >>> 0).toString(16)}, not open after restore`);
      return r;
    };
    for (const [tid, pending, progress, retries, mat] of cont.io) {
      const io = vfs.getIoState(tid);
      io._rtfOpen = null; io._iniRead = null;
      if (mat && mat.rtf) {
        const x = mat.rtf, entry = vfs.files.get(x.path);
        const op = { path: x.path, entry, provider: entry && entry._provider, access: x.access, flagsAttrs: x.flagsAttrs,
          ready: x.ready, error: x.error, promise: Promise.resolve() };
        op.pending = { ioState: io, provider: { gameData: false, fill: () => op.promise }, path: x.path, offset: 0, length: x.length };
        io._rtfOpen = op;
        if (x.parked) io.pendingRead = op.pending;
      }
      if (mat && mat.ini) {
        const x = mat.ini, entry = vfs.files.get(x.path);
        const op = { fileName: x.fileName, isWide: x.isWide, path: x.path, entry, provider: entry && entry._provider,
          error: x.error === null ? null : new Error(x.error) };
        op.pending = { ioState: io, path: x.path, offset: 0, length: x.length, provider: { gameData: false,
          fill: () => op.error ? Promise.reject(op.error) : Promise.resolve() } };
        io._iniRead = op;
        if (x.parked) io.pendingRead = op.pending;
      }
      io._readRetries = new WeakMap();
      for (const [h, x] of retries) {
        const r = record(h), e = vfs.fileEntry(r);
        io._readRetries.set(r, { entry: e, provider: e._provider, pos: x.pos, length: x.length, attempts: x.attempts });
      }
      if (pending) {
        const r = pending.handle === null ? { closed: true } : record(pending.handle);
        const e = r.closed ? (vfs.fileEntry(r) || vfs.files.get(vfs._resolvePath(pending.path))) : vfs.fileEntry(r);
        if (!e || !e._provider) throw new Error(`snapshot vfs: parked read of ${pending.path} has no provider after restore`);
        io.pendingRead = { ioState: io, fileRecord: r, entry: e, provider: e._provider, revision: e._provider.revision,
          path: pending.path, handle: pending.handle >>> 0, pos: pending.pos, attempts: pending.attempts,
          offset: pending.offset, length: pending.length };
      }
      if (progress) io._readProgress = { fileRecord: progress.handle === null ? { closed: true } : record(progress.handle), bufGA: progress.bufGA, nToRead: progress.nToRead,
        startPos: progress.startPos, moved: progress.moved, bytesRead: progress.bytesRead };
    }
    // Resident chunks are read again from the same provider: the cache is
    // a copy of file bytes, its index set and LRU order are the state.
    for (const s of cont.caches) {
      const e = vfs.files.get(s.p), c = e && e._provider;
      if (!isChunkCache(c)) throw new Error(`snapshot vfs: ${s.p} is not lazily mounted in this run (--lazy-ranges differs?)`);
      const read = async idx => {
        const start = idx * c.chunkSize, want = Math.min(c.chunkSize, c.size - start);
        const sync = c.provider.readRangeSync && c.provider.readRangeSync(start, want);
        const bytes = new Uint8Array(sync || await c.provider.readRange(start, want));
        if (bytes.length !== want) throw new Error(`snapshot vfs: ${s.p} chunk ${idx} read ${bytes.length} of ${want} bytes`);
        return bytes;
      };
      c._chunks.clear(); c._pinned.clear(); c._inflight.clear();
      for (const idx of s.pinned) c._pinned.set(idx, await read(idx));
      for (const idx of s.chunks) c._chunks.set(idx, await read(idx));
      c._lastEnd = s.lastEnd; c._sequential = s.sequential;
      c._fetched = new Set(s.fetched); c._used = new Set(s.used);
      Object.assign(c.stats, s.stats);
    }
    vfs.changeNotifications.clear();
    if (cont.watches.length && !vfs.changeNotificationCallbacks)
      throw new Error('snapshot vfs: directory watches saved, but this host registered no change callbacks');
    for (const [h, w] of cont.watches) vfs.changeNotifications.set(h, Object.assign({}, w, vfs.changeNotificationCallbacks));
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { registerVfsPart };
else globalThis.SnapshotVfsPart = { registerVfsPart };

})();
