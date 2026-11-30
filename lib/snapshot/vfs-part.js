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
//     dirty file  created, rewritten, truncated -> bytes as a blob
//     gone file   in the baseline, not in the map -> listed for deletion
//   plus open handles, find handles, counters, read faults, file ids.
//   Refuses: a parked lazy read (pendingRead / resumable progress), a live
//   directory change notification (it holds callbacks), a dirty file still
//   backed by a lazy provider.
const codec = require('./codec');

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

function registerVfsPart(registry, vfs) {
  let baseline = null;   // Map path -> { entry, data }

  const ioStates = () => [vfs, ...vfs._threadIo.values()];
  const meta = entry => {
    const o = {};
    for (const k of Object.keys(entry)) {
      if (ENTRY_BACKING.has(k) || typeof entry[k] === 'function') continue;
      o[k] = entry[k];
    }
    return o;
  };

  const pick = () => {
    const entryPath = new Map();
    for (const [p, e] of vfs.files) entryPath.set(e, p);
    const files = [];
    for (const [p, e] of vfs.files) {
      const b = baseline && baseline.get(p);
      const clean = !!b && b.entry === e && b.data === dataRef(e);
      const rec = { p, meta: meta(e), id: vfs._fileIdentity.ids.get(e) || 0 };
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
    id: 'vfs', version: 1, owner: 'lib/filesystem.js', after: ['clock'],
    claims: ['VirtualFS'],
    boot: () => {
      baseline = new Map();
      for (const [p, e] of vfs.files) baseline.set(p, { entry: e, data: dataRef(e) });
    },
    quiesce: () => {
      for (const s of ioStates()) {
        if (s.pendingRead) return 'a lazy file read is parked (IO_WAIT)';
        if (s._readProgress) return 'a resumable file read is in progress';
      }
      if (vfs.changeNotifications.size) return 'directory change notification live';
      return null;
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
    },
  });
}

module.exports = { registerVfsPart };
