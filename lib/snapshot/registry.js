(function() {
'use strict';
// snapshot/registry.js -- the one list of host state a snapshot carries.
//
//   tl;dr
//   reg = createSnapshotRegistry()
//   reg.register({ id, version, stage, after, claims, quiesce, save, restore, digest })
//   reg.state(id, obj, { classes, skip, ... })   generic part over a state object:
//        save = codec.encode(obj), restore = assignInPlace(obj, decode(...))
//   quiesce(ctx) -> null | nonHermetic(key, detail)   (lib/snapshot/refusals.js)
//        the only refusal is a non-hermetic state; any other reason throws
//   await reg.settle()                           finish settleable handshakes
//   await reg.release()                          after the save attempt: let
//        what settle parked run on (part.release)
//   reg.quiesce() -> null | 'part: reason'       first refusal, in order
//   reg.live() -> ['part: note']                 live host state saved as data
//        (a part's optional `live` hook; printed by the save, --snapshot-census)
//   reg.save() -> [{ id, version, json, blobs }]   reg.restore(chunks)
//   reg.admit(chunks, ctx)                        read-only admission hooks
//        (also run by restore before any part's restore callback)
//   reg.digests() -> { id: hex }                 per-part VERIFY digests
//   reg.schemaHash()                             (id, version) of every part
//
// Parts live next to the state they own. Restore order is topological over
// `after`, ties in registration order (which is the same code path in the
// saving and the restoring process).
const codec = (typeof require === 'function' ? require('./codec') : globalThis.SnapshotCodec);

function createSnapshotRegistry() {
  const parts = new Map();
  let frozen = false;
  const register = part => {
    if (!part || typeof part.id !== 'string') throw new Error('snapshot: part needs an id');
    if (parts.has(part.id)) throw new Error(`snapshot: part ${part.id} registered twice`);
    if (frozen) throw new Error(`snapshot: part ${part.id} registered after save/restore began`);
    if (!Number.isInteger(part.version)) throw new Error(`snapshot: part ${part.id} needs an integer version`);
    parts.set(part.id, Object.assign({ stage: 'A', after: [], claims: [] }, part));
    return part;
  };
  // A generic part over one plain state object (S1). `get` may be a function
  // so a part can follow a late-bound object.
  const state = (id, obj, opts = {}) => {
    const get = typeof obj === 'function' ? obj : () => obj;
    const copts = () => ({ classes: opts.classes, skip: opts.skip, memory: opts.memory && opts.memory(),
      replace: opts.replace, revive: opts.revive });
    const part = register({
      id, version: opts.version || 1, stage: opts.stage || 'A', after: opts.after || [],
      claims: opts.claims || [], owner: opts.owner,
      quiesce: opts.quiesce, settle: opts.settle, release: opts.release, live: opts.live,
      save: () => codec.encode(opts.pick ? opts.pick(get()) : get(), copts()),
      restore: ({ json, blobs }) => {
        const saved = codec.decode(json, blobs, copts());
        if (opts.apply) opts.apply(saved, get());
        // A part that skips fields restores only what it saved; a pure state
        // object (no skip) is replaced exactly, extra live keys deleted.
        else codec.assignInPlace(get(), saved, opts.keys || (opts.skip ? Object.keys(saved) : null));
        if (opts.afterRestore) opts.afterRestore(get());
      },
      digest: () => codec.digest(opts.pick ? opts.pick(get()) : get(), copts()),
    });
    part.checkpoint = parts.get(id).checkpoint = ctx => {
      const keys = new Set(Reflect.ownKeys(get())), state = part.save(ctx);
      const saved = { json: structuredClone(state.json), blobs: state.blobs.map(b => Uint8Array.from(b)) };
      return async () => {
        await part.restore(saved, ctx);
        // A skip-based restore preserves construction wiring. On rollback it
        // must also remove serialized root fields introduced by the failed
        // restore (for example a native scheduler's _runningThreadHandle).
        if (opts.skip && !opts.apply) for (const k of Object.keys(get()))
          if (!keys.has(k) && !opts.skip(k, get()[k], '$')) delete get()[k];
      };
    };
    return part;
  };
  const ordered = () => {
    const out = [], seen = new Set(), visiting = new Set();
    const visit = p => {
      if (seen.has(p.id)) return;
      if (visiting.has(p.id)) throw new Error(`snapshot: cycle at ${p.id}`);
      visiting.add(p.id);
      for (const dep of p.after) if (parts.has(dep)) visit(parts.get(dep));
      visiting.delete(p.id); seen.add(p.id); out.push(p);
    };
    for (const p of parts.values()) visit(p);
    return out;
  };
  const quiesce = ctx => {
    for (const p of ordered()) {
      if (!p.quiesce) continue;
      const r = p.quiesce(ctx);
      // Only a non-hermetic state may refuse (lib/snapshot/refusals.js).
      if (r) return (typeof require === 'function' ? require('./refusals') : globalThis.SnapshotRefusals).assertAllowed(`part ${p.id}`, `${p.id}: ${r}`);
    }
    return null;
  };
  // Before quiesce at a save or VERIFY point: each part's async `settle`
  // completes the handshakes it can complete there (a Worker's in-flight
  // command, a render owner's journal fetch), so what remains is data.
  const settle = async ctx => { for (const p of ordered()) if (p.settle) await p.settle(ctx); };
  // Live-but-saved host state (a pending host continuation the part records
  // as data and re-issues on load): 'part: note' per part whose `live` hook
  // names one. The save log prints them, so a test can prove the save was
  // taken while that state was live.
  const live = ctx => {
    const out = [];
    for (const p of ordered()) {
      if (!p.live) continue;
      const r = p.live(ctx);
      if (r) out.push(`${p.id}: ${r}`);
    }
    return out;
  };
  // After the save or VERIFY attempt at that point, saved or refused: a part
  // whose settle parked live work (a cross-thread send's drive loops) lets it
  // continue.
  const release = async ctx => {
    const errors = [];
    for (const p of ordered()) if (p.release) try { await p.release(ctx); } catch (error) { errors.push(error); }
    if (errors.length) throw new AggregateError(errors, 'snapshot boundary release failed');
  };
  const save = ctx => ordered().map(p => {
    const { json, blobs } = p.save(ctx) || { json: null, blobs: [] };
    return { id: p.id, version: p.version, json, blobs: blobs || [] };
  });
  // Optional read-only part admission runs before ANY restore callback.
  // The session also calls this before beforeMemory/Worker creation.
  // This is not transactional validation of arbitrary part payloads.
  const admit = (chunks, ctx) => {
    const byId = new Map(chunks.map(c => [c.id, c]));
    for (const c of chunks) if (!parts.has(c.id)) throw new Error(`snapshot restore: unknown part ${c.id}`);
    for (const p of ordered()) {
      const c = byId.get(p.id);
      if (!c) throw new Error(`snapshot restore: part ${p.id} has no chunk (registered after the save?)`);
      if (c.version !== p.version) throw new Error(`snapshot restore: part ${p.id} version ${c.version} != ${p.version}`);
    }
    for (const p of ordered()) if (p.admit) p.admit(byId.get(p.id), ctx);
    return byId;
  };
  const restore = async (chunks, ctx) => {
    const byId = admit(chunks, ctx);
    frozen = true;
    for (const p of ordered()) {
      const c = byId.get(p.id);
      await p.restore({ json: c.json, blobs: c.blobs }, ctx);
    }
  };
  // A participant can stage external authority state until every host part,
  // instance and digest has restored successfully. Ordinary sessions retain
  // their existing path; transactions are requested by an actual saved part.
  const needsTransaction = chunks => chunks.some(c => parts.get(c.id)?.needsTransaction?.(c));
  const checkpoint = ctx => {
    const beforeFrozen = frozen;
    const undo = ordered().map(p => {
      if (p.checkpoint) return p.checkpoint(ctx);
      const state = p.save(ctx);
      const saved = { json: structuredClone(state.json), blobs: (state.blobs || []).map(b => Uint8Array.from(b)) };
      return () => p.restore(saved, ctx);
    });
    return async () => {
      const errors = [];
      for (const restore of undo) try { await restore(); } catch (error) { errors.push(error); }
      frozen = beforeFrozen;
      if (errors.length) throw new AggregateError(errors, 'snapshot checkpoint rollback failed');
    };
  };
  const prepareRestore = async (chunks, ctx) => {
    const prepared = [];
    const rollback = async () => {
      const errors = [];
      for (const tx of [...prepared].reverse()) try { await tx.rollback(); } catch (error) { errors.push(error); }
      if (errors.length) throw new AggregateError(errors, 'snapshot authority rollback failed');
    };
    try {
      for (const p of ordered()) if (p.prepareRestore) {
        const tx = await p.prepareRestore(chunks.find(c => c.id === p.id), ctx);
        if (tx) prepared.push(tx);
      }
    } catch (error) {
      try { await rollback(); } catch (undo) { throw new AggregateError([error, undo], 'snapshot preparation rollback failed'); }
      throw error;
    }
    return { rollback,
      commit: async () => { for (const tx of prepared) await tx.commit(); },
      finish: async () => { for (const tx of prepared) await tx.finish(); } };
  };
  const digests = ctx => {
    const out = {};
    for (const p of ordered()) out[p.id] = p.digest ? p.digest(ctx) : codec.digestEncoded(p.save(ctx));
    return out;
  };
  // Loop top of every run, before any restore: parts that diff against the
  // booted state (vfs) record it here.
  const boot = () => { for (const p of ordered()) if (p.boot) p.boot(); };
  const schemaHash = () => codec.digest(ordered().map(p => [p.id, p.version]));
  return { register, state, boot, settle, release, quiesce, live, save, admit, restore, digests, schemaHash,
    needsTransaction, checkpoint, prepareRestore,
    ids: () => ordered().map(p => p.id), get: id => parts.get(id), parts };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { createSnapshotRegistry };
else globalThis.SnapshotRegistry = { createSnapshotRegistry };

})();
