'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const Module = require('node:module');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

// All reconstruction happens before loading the queue. No receipt is an input
// to this protocol: expected hashes are supplied by the authenticated caller.
function create({own, historical, roles, reconstruct, guard, read = fs.readFileSync}) {
  const ownPins = Object.freeze({...own});
  const historicalPins = Object.freeze({...historical});
  const roleFiles = {};
  for (const role of ['guest', 'native', 'authority', 'client']) {
    if (!Array.isArray(roles?.[role]) || !roles[role].length) throw Error('ROLE_REQUIRED ' + role);
    roleFiles[role] = Object.freeze([...roles[role]]);
  }
  let state = 'new', sources, pins;
  function check(expected) {
    for (const [file, hash] of Object.entries(expected)) {
      guard();
      if (sha(read(file)) !== hash) throw Error('INPUT_DRIFT ' + file);
    }
  }
  function fail(error) { state = 'failed'; sources = null; throw error; }
  function prepare() {
    if (state !== 'new') throw Error('PREPARE_ONCE');
    try {
      guard(); check(ownPins); check(historicalPins);
      const material = reconstruct();
      pins = Object.freeze({...material.pins});
      sources = new Map();
      for (const [file, hash] of Object.entries(pins)) {
        const bytes = material.sources.get(file);
        if (!path.isAbsolute(file) || !bytes || sha(bytes) !== hash) throw Error('RECOVERY_DRIFT ' + file);
        sources.set(file, Buffer.from(bytes));
      }
      for (const files of Object.values(roleFiles)) for (const file of files) {
        if (!sources.has(file)) throw Error('ROLE_INPUT_MISSING ' + file);
      }
      check(ownPins); check(historicalPins); guard();
      state = 'prepared';
      return sources.size;
    } catch (error) { return fail(error); }
  }
  async function run({queueOptions, consume, admission} = {}) {
    if (state !== 'new') throw Error('RUN_ONCE');
    try {
      if (typeof consume !== 'function') throw Error('consumer required');
      prepare();
      // Require here, after authenticated recovery; never fork a controller or
      // invoke the CLI's detached holder, which would discard this Map.
      const queue = admission || require('./emu-slot-runner.cjs').withAdmission;
      state = 'queued';
      let entered = false, settled = false, callbackError;
      const result = await queue(queueOptions, async allocation => {
        if (entered || state !== 'queued') {
          callbackError ||= Error('QUEUE_ENTRY_ONCE');
          return fail(callbackError);
        }
        entered = true;
        try {
          guard(); check(ownPins); check(historicalPins);
          // Read-only postqueue verification, once for the full closure. Every
          // role consumes private copies of these same verified source bytes.
          for (const [file, bytes] of sources) {
            if (sha(bytes) !== pins[file]) throw Error('SOURCE_DRIFT ' + file);
          }
          state = 'active';
          const caches = new Map();
          function load(role, filename) {
            if (state !== 'active') throw Error('SESSION_CLOSED');
            if (!roleFiles[role]) throw Error('BAD_ROLE');
            const allowed = new Set(roleFiles[role]);
            const cache = caches.get(role) || new Map(); caches.set(role, cache);
            function pinned(file) {
              if (!allowed.has(file)) throw Error('UNPREPARED_IMPORT ' + file);
              if (cache.has(file)) return cache.get(file).exports;
              const mod = new Module(file); mod.filename = file;
              cache.set(file, mod);
              mod.require = name => {
                if (state !== 'active') throw Error('SESSION_CLOSED');
                if (Module.isBuiltin(name)) return require(name);
                if (!name.startsWith('.') && !path.isAbsolute(name)) throw Error('UNPREPARED_IMPORT ' + name);
                const base = path.resolve(path.dirname(file), name);
                const resolved = [base, base + '.js', base + '.cjs', base + '.json', path.join(base, 'index.js')]
                  .find(candidate => allowed.has(candidate));
                if (!resolved) throw Error('UNPREPARED_IMPORT ' + base);
                return pinned(resolved);
              };
              try {
                const bytes = sources.get(file);
                if (file.endsWith('.json')) mod.exports = JSON.parse(bytes.toString());
                else mod._compile(bytes.toString(), file);
                mod.loaded = true;
                return mod.exports;
              } catch (error) { cache.delete(file); throw error; }
            }
            return pinned(filename);
          }
          const bytes = role => {
            if (state !== 'active' || !roleFiles[role]) throw Error('SESSION_CLOSED');
            return new Map(roleFiles[role].map(file => [file, Buffer.from(sources.get(file))]));
          };
          return await consume(Object.freeze({load, bytes, allocation}));
        } catch (error) { callbackError ||= error; return fail(error); }
        finally {
          settled = true;
          // A queue may do bookkeeping after awaiting this callback. Byte APIs
          // belong only to the admitted callback, never that later interval.
          if (state === 'active') state = 'consumed';
          sources = null;
        }
      });
      // A broken queue cannot swallow a callback error and report success.
      if (callbackError) throw callbackError;
      if (entered && !settled) throw Error('ADMISSION_NOT_AWAITED');
      if (!entered && !['cancelled', 'queue-timeout'].includes(result?.status)) throw Error('ADMISSION_PROTOCOL');
      state = 'closed'; sources = null;
      return result;
    } catch (error) { return fail(error); }
  }
  return Object.freeze({run, state: () => state});
}

module.exports = {create, sha};
