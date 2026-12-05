// Opt-in persistence for mutable browser VFS files.
//
// The emulator mounts application media into a fresh in-memory VirtualFS for
// every process. Apps that explicitly list `persistFiles` may retain only
// those matching paths in localStorage; installers, caches and temporary files
// remain ephemeral by default.

(function () {
  const PREFIX = 'wine-assembly:vfs:';
  // A saved file shadows the mounted one forever, so shipping a fix to an
  // asset an app persists never reaches anyone who has already run it. This
  // records which reset an app's stored copies have already been through, so
  // changing `persistReset` in lib/apps.js drops them once and never again.
  const RESET_PREFIX = 'wine-assembly:vfs-reset:';
  const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;

  function normalizePath(path) {
    return String(path || '').toLowerCase().replace(/\//g, '\\');
  }

  function patternRegex(pattern) {
    const escaped = normalizePath(pattern)
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    return new RegExp('^' + escaped + '$');
  }

  function encodeBytes(bytes) {
    let binary = '';
    const stride = 0x8000;
    for (let i = 0; i < bytes.length; i += stride) {
      binary += String.fromCharCode(...bytes.subarray(i, i + stride));
    }
    if (typeof btoa === 'function') return btoa(binary);
    return Buffer.from(binary, 'binary').toString('base64');
  }

  function decodeBytes(encoded) {
    const binary = typeof atob === 'function'
      ? atob(encoded)
      : Buffer.from(encoded, 'base64').toString('binary');
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i) & 0xFF;
    return bytes;
  }

  // Inspect without making a stripped string or invoking an allocating decoder.
  // Accept the padded output of encodeBytes and the whitespace/unpadded forms
  // accepted by atob, including empty files. Buffer's fallback decoder is more
  // permissive, so validate the alphabet and padding here for both runtimes.
  function savedDataFits(encoded, maxBytes) {
    const maxEncodedLength = Math.ceil(maxBytes / 3) * 4;
    let digits = 0;
    let padding = 0;
    for (let i = 0; i < encoded.length; i++) {
      const c = encoded.charCodeAt(i);
      if (c === 32 || c === 9 || c === 10 || c === 12 || c === 13) continue;
      if (c === 61) {
        if (++padding > 2) throw new Error('Invalid saved file base64');
      } else {
        if (padding || !(c >= 65 && c <= 90 || c >= 97 && c <= 122 ||
            c >= 48 && c <= 57 || c === 43 || c === 47)) {
          throw new Error('Invalid saved file base64');
        }
        digits++;
      }
      if (digits + padding > maxEncodedLength) return false;
    }
    if (digits % 4 === 1 || padding && (digits + padding) % 4 !== 0) {
      throw new Error('Invalid saved file base64');
    }
    return Math.floor(digits * 3 / 4) <= maxBytes;
  }

  function savedFileTime(value) {
    if (!value || !Number.isFinite(value.lo) || !Number.isFinite(value.hi)) return null;
    return { lo: value.lo >>> 0, hi: value.hi >>> 0 };
  }

  function attach(vfs, options) {
    options = options || {};
    // A frame denied storage (third-party, blocked) throws on the read
    // itself; it then runs unpersisted, like any app without patterns.
    let storage = options.storage || null;
    if (!storage) {
      try { storage = typeof localStorage !== 'undefined' ? localStorage : null; } catch (_) { storage = null; }
    }
    const appId = String(options.appId || '').replace(/[^a-z0-9_.-]/gi, '_');
    const patterns = (options.patterns || []).map(patternRegex);
    const maxFileBytes = Math.max(1, options.maxFileBytes || DEFAULT_MAX_BYTES);
    const log = typeof options.log === 'function' ? options.log : () => {};
    const resetToken = options.resetToken == null ? null : String(options.resetToken);
    const onFlush = typeof options.onFlush === 'function' ? options.onFlush : () => {};
    const enabled = !!(vfs && vfs.files && storage && appId && patterns.length);
    const keyPrefix = PREFIX + appId + ':';
    const originals = new Map();
    const pending = new Set();
    let scheduled = false;
    let lastFlush = { attempted: 0, saved: 0, failed: 0, pending: 0 };

    const resolve = path => normalizePath(
      vfs && typeof vfs._resolvePath === 'function' ? vfs._resolvePath(path) : path);
    const matches = path => patterns.some(pattern => pattern.test(path));
    const keyFor = path => keyPrefix + encodeURIComponent(path);

    function persist(path) {
      path = resolve(path);
      if (!enabled || !matches(path)) return false;
      const entry = vfs.files.get(path);
      try {
        if (!entry) {
          storage.removeItem(keyFor(path));
          return true;
        }
        const bytes = entry.data;
        if (!(bytes instanceof Uint8Array) || bytes.length > maxFileBytes) {
          log(`Persistent file skipped: ${path} (${bytes ? bytes.length : 0} bytes)`);
          return false;
        }
        storage.setItem(keyFor(path), JSON.stringify({
          version: 1,
          name: entry.name,
          attrs: entry.attrs >>> 0,
          creationTime: savedFileTime(entry.creationTime),
          lastAccessTime: savedFileTime(entry.lastAccessTime),
          lastWriteTime: savedFileTime(entry.lastWriteTime),
          data: encodeBytes(bytes),
        }));
        return true;
      } catch (error) {
        log(`Persistent file write failed: ${path}: ${error && error.message ? error.message : error}`);
        return false;
      }
    }

    function flush() {
      scheduled = false;
      const paths = Array.from(pending);
      let saved = 0;
      for (const path of paths) {
        if (persist(path)) {
          pending.delete(path);
          saved++;
        }
      }
      // Retain failures for an explicit flush or the next mutation. Scheduling
      // another microtask here would spin forever while storage is full.
      lastFlush = { attempted: paths.length, saved, failed: paths.length - saved,
        pending: pending.size };
      try {
        onFlush(Object.assign({}, lastFlush));
      } catch (error) {
        // A UI observer cannot undo a successful storage write or discard the
        // pending retry state. Keep notification failures out of the save path.
        try { log(`Persistent file notification failed: ${error && error.message || error}`); } catch (_) {}
      }
      return saved;
    }

    function schedule(path) {
      path = resolve(path);
      if (!enabled || !matches(path)) return;
      pending.add(path);
      if (scheduled) return;
      scheduled = true;
      Promise.resolve().then(() => { if (scheduled) flush(); });
    }

    function scheduleHandle(handle) {
      const file = vfs.handles && vfs.handles.get(handle >>> 0);
      if (!file) return;
      // Open handles keep the entry they opened across rename or replacement.
      // Persist that entry's current name, rather than a different occupant of
      // the original path. Deleted entries have no pathname to save.
      const entry = vfs.fileEntry(file);
      if (!entry) return;
      if (vfs.files.get(file.path) === entry) return schedule(file.path);
      for (const [path, current] of vfs.files) {
        if (current === entry) return schedule(path);
      }
    }

    function restore() {
      if (!enabled) return 0;
      let restored = 0;
      const keys = [];
      try {
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i);
          if (key && key.startsWith(keyPrefix)) keys.push(key);
        }
      } catch (error) {
        log(`Persistent file listing failed: ${error && error.message ? error.message : error}`);
        return 0;
      }
      for (const key of keys) {
        let path = key;
        try {
          path = normalizePath(decodeURIComponent(key.slice(keyPrefix.length)));
          if (!matches(path)) continue;
          const saved = JSON.parse(storage.getItem(key));
          if (!saved || saved.version !== 1 || typeof saved.data !== 'string') continue;
          if (!savedDataFits(saved.data, maxFileBytes)) continue;
          const data = decodeBytes(saved.data);
          if (data.length > maxFileBytes) continue;
          const entry = { data, attrs: saved.attrs >>> 0 || 0x80 };
          if (typeof saved.name === 'string' && saved.name.toLowerCase() === path.split('\\').pop()) entry.name = saved.name;
          const creationTime = savedFileTime(saved.creationTime);
          const lastAccessTime = savedFileTime(saved.lastAccessTime);
          const lastWriteTime = savedFileTime(saved.lastWriteTime);
          if (creationTime) entry.creationTime = creationTime;
          if (lastAccessTime) entry.lastAccessTime = lastAccessTime;
          if (lastWriteTime) entry.lastWriteTime = lastWriteTime;
          vfs.files.set(path, entry);
          if (typeof vfs.ensureParentDirs === 'function') {
            vfs.ensureParentDirs(path);
          } else if (vfs.dirs && typeof vfs._parentDir === 'function') {
            vfs.dirs.add(vfs._parentDir(path));
          }
          restored++;
        } catch (error) {
          log(`Persistent file restore failed: ${path}: ${error && error.message ? error.message : error}`);
        }
      }
      return restored;
    }

    function wrap(name, replacement) {
      if (!enabled || typeof vfs[name] !== 'function') return;
      const original = vfs[name];
      originals.set(name, original);
      vfs[name] = replacement(original);
    }

    // Drop this app's stored copies once, when the token it was last reset
    // for is not the token it is asking for now. Equality, not ordering: the
    // question is "has this reset happened here", and a token that has never
    // been seen is one that has not. It runs before restore() so the cleared
    // copies are not hydrated on the very run that clears them; a profile
    // that has never persisted anything writes the token and clears nothing.
    //
    // This is deliberately a reset and not a migration: it hands the person
    // back the file we ship, and they set their preferences again. The cost
    // is real and worth naming -- for Blobby the same file holds the result
    // table (see docs/re-notes/blobby-volley.md), so those go too.
    function applyReset() {
      if (!enabled || resetToken === null) return null;
      const stampKey = RESET_PREFIX + appId;
      let previous = null;
      try {
        previous = storage.getItem(stampKey);
      } catch (error) {
        // A storage that cannot be read cannot be reset either; leaving the
        // saved files in place is the conservative half of that failure.
        log(`Persistent reset check failed: ${error && error.message ? error.message : error}`);
        return null;
      }
      if (previous === resetToken) return null;
      const cleared = [];
      try {
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i);
          if (key && key.startsWith(keyPrefix)) cleared.push(key);
        }
        for (const key of cleared) storage.removeItem(key);
        storage.setItem(stampKey, resetToken);
      } catch (error) {
        log(`Persistent reset failed: ${error && error.message ? error.message : error}`);
        return null;
      }
      if (cleared.length) {
        log(`Saved files reset (${cleared.length}) — this app now starts from the shipped copy`);
      }
      return { token: resetToken, previous, cleared: cleared.length };
    }

    const reset = applyReset();

    // Restore before wrapping so hydration itself never queues another write.
    const restored = restore();

    wrap('createFile', original => function (path, access, creation) {
      const result = original.call(this, path, access, creation);
      if (result && creation !== 3) schedule(path);
      return result;
    });
    wrap('writeFile', original => function (handle, data, length) {
      const result = original.call(this, handle, data, length);
      if (result && result.ok) scheduleHandle(handle);
      return result;
    });
    wrap('setEndOfFile', original => function (handle) {
      const result = original.call(this, handle);
      if (result) scheduleHandle(handle);
      return result;
    });
    wrap('setFileTimes', original => function (handle, creation, access, write) {
      const result = original.call(this, handle, creation, access, write);
      if (result === 0) scheduleHandle(handle);
      return result;
    });
    wrap('deleteFile', original => function (path) {
      const resolved = resolve(path);
      const result = original.call(this, path);
      if (result) schedule(resolved);
      return result;
    });
    wrap('moveFile', original => function (source, destination) {
      const resolvedSource = resolve(source);
      const resolvedDestination = resolve(destination);
      const result = original.call(this, source, destination);
      if (result) {
        schedule(resolvedSource);
        schedule(resolvedDestination);
      }
      return result;
    });
    wrap('copyFile', original => function (source, destination, failIfExists) {
      const resolvedDestination = resolve(destination);
      const result = original.call(this, source, destination, failIfExists);
      if (result) schedule(resolvedDestination);
      return result;
    });

    return {
      enabled,
      reset,
      restored,
      flush,
      persist,
      get lastFlush() { return Object.assign({}, lastFlush); },
      get pendingCount() { return pending.size; },
      detach() {
        const saved = flush();
        for (const [name, original] of originals) vfs[name] = original;
        originals.clear();
        return saved;
      },
    };
  }

  // localStorage holds about 5 MB per origin (Safari) and attach() caps a
  // file at 2 MB, while one Darkstone save is 3.2 MB beside a 1.3 MB
  // character file. An app that sets `persistStore: 'indexeddb'` gets this
  // instead: the same synchronous Storage interface attach() already uses,
  // answered from a Map preloaded once from IndexedDB, with every change
  // attempted in IndexedDB in order. Cache updates are synchronous, so an
  // attach() flush reports cache acceptance; disk failures notify onError.
  // `adapter` ({ getAll, put, delete }, all returning promises) is the seam
  // the unit test drives; the default is a real IndexedDB store.
  const IDB_NAME = 'wine-vfs-persist';
  const IDB_STORE = 'files';

  function indexedDbAdapter(idb) {
    const open = () => new Promise((resolve, reject) => {
      const request = idb.open(IDB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(IDB_STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('indexedDB.open failed'));
    });
    let dbPromise = null;
    const db = () => (dbPromise = dbPromise || open());
    const run = (mode, body) => db().then(database => new Promise((resolve, reject) => {
      const tx = database.transaction(IDB_STORE, mode);
      const result = body(tx.objectStore(IDB_STORE));
      tx.oncomplete = () => resolve(result && 'result' in result ? result.result : undefined);
      tx.onerror = () => reject(tx.error || new Error('indexedDB transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('indexedDB transaction aborted'));
    }));
    return {
      getAll() {
        return db().then(database => new Promise((resolve, reject) => {
          const out = [];
          const tx = database.transaction(IDB_STORE, 'readonly');
          const cursor = tx.objectStore(IDB_STORE).openCursor();
          cursor.onsuccess = () => {
            const c = cursor.result;
            if (!c) return;
            out.push([String(c.key), String(c.value)]);
            c.continue();
          };
          tx.oncomplete = () => resolve(out);
          tx.onerror = () => reject(tx.error || new Error('indexedDB read failed'));
          tx.onabort = () => reject(tx.error || new Error('indexedDB transaction aborted'));
        }));
      },
      put: (key, value) => run('readwrite', store => store.put(value, key)),
      delete: key => run('readwrite', store => store.delete(key)),
    };
  }

  async function createIndexedDbStorage(options) {
    options = options || {};
    const adapter = options.adapter || (typeof indexedDB !== 'undefined' && indexedDB
      ? indexedDbAdapter(indexedDB) : null);
    if (!adapter) throw new Error('IndexedDB is not available');
    const onError = typeof options.onError === 'function' ? options.onError : () => {};
    const values = new Map(await adapter.getAll());
    let queue = Promise.resolve();
    const enqueue = (what, op) => {
      queue = queue.then(op).catch(error => {
        // Reporting is advisory: a throwing UI callback must not reject the
        // shared tail and skip the next queued write or delete.
        try {
          onError(`${what}: ${error && error.message ? error.message : error}`);
        } catch (_) {}
      });
    };
    return {
      get length() { return values.size; },
      key(index) { return Array.from(values.keys())[index] ?? null; },
      getItem(key) { return values.has(key) ? values.get(key) : null; },
      setItem(key, value) {
        key = String(key); value = String(value);
        values.set(key, value);
        enqueue(`IndexedDB write ${key}`, () => adapter.put(key, value));
      },
      removeItem(key) {
        key = String(key);
        values.delete(key);
        enqueue(`IndexedDB delete ${key}`, () => adapter.delete(key));
      },
      // Resolves after all mutations queued so far have been attempted.
      // Failures notify onError; resolution does not promise durable storage.
      settled() { return queue; },
    };
  }

  const api = { attach, normalizePath, patternRegex, createIndexedDbStorage };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.VfsPersistence = api;
})();
