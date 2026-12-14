'use strict';
// Evaluate the actual complete fixtures with independent in-memory owners.
// Compiler results are reused only for identical unmodified WAT exports.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const crypto = require('node:crypto');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const root = path.resolve(__dirname, '..');
const hostPath = path.join(root, 'lib/host-imports.js');
const managerPath = path.join(root, 'lib/thread-manager.js');
const hostSource = fs.readFileSync(hostPath, 'utf8');
const managerSource = fs.readFileSync(managerPath, 'utf8');
const compiled = new Map();
const modules = [];
function isolated(file, source, overrides = {}) {
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file));
  const ordinary = Module.createRequire(file);
  m.require = name => Object.hasOwn(overrides, name) ? overrides[name] : ordinary(name);
  m._compile(source, file);
  return m.exports;
}
function change(source, from, to) {
  assert(source.includes(from), 'control anchor exists: ' + from);
  assert.equal(source.indexOf(from), source.lastIndexOf(from), 'control anchor is unique');
  return source.replace(from, to);
}
function compile(transform, options) {
  // The actual fixture's original transform must be called, including all
  // guest stdcall/API exports; hash its result rather than changing the loader.
  const extra = transform('13-exports.wat', '');
  const key = sha(extra + JSON.stringify(options));
  if (!compiled.has(key)) {
    const bytes = require('./compile-src').compileSrcWasm(transform, options);
    compiled.set(key, bytes);
    modules.push({ key, bytes: bytes.length, sha256: sha(bytes) });
  }
  return compiled.get(key);
}
async function evaluate(kind, control = {}) {
  const file = path.join(__dirname, kind === 'semaphore' ? 'test-named-semaphore.js' : 'test-open-mutex-w.js');
  let source = control.fixture ?? fs.readFileSync(file, 'utf8');
  const logs = [];
  const host = isolated(hostPath, control.host ?? hostSource);
  const manager = isolated(managerPath, managerSource + '\n' + (control.manager ?? ''));
  // Supplemental observation of returned numbers; acceptance uses real public
  // state and output assertions inside the fixtures, never these observations.
  for (const name of ['createMutex', 'openMutex', 'closeSyncHandle']) {
    const fn = manager.ThreadManager.prototype[name];
    manager.ThreadManager.prototype[name] = function(...args) {
      const result = fn.apply(this, args); logs.push({name, args, result}); return result;
    };
  }
  const overrides = {'../lib/host-imports': host, '../lib/thread-manager': manager,
    './compile-src': { compileSrcWasm: compile },
    console: {log() {}}};
  if (kind === 'semaphore') {
    source = source.slice(0, source.lastIndexOf('main().catch')) + 'module.exports = main();\n';
  } else {
    source = source.replace('(async () => {', 'module.exports = (async () => {');
    source = source.slice(0, source.lastIndexOf('})().catch')) + '})();\n';
    const render = require('./render-helper');
    overrides['./render-helper'] = {async bootRenderHarness(options) {
      // Compile exactly the same exports through the canonical compiler. Reuse
      // the resulting module, leaving the renderer harness and imports intact.
      const bytes = compile((file, text) => file === '13-exports.wat' ? text + '\n' + options.extraWat + '\n' : text);
      return render.bootRenderHarness({...options, extraWat: '', prebuiltModule: new WebAssembly.Module(bytes)});
    }};
  }
  if (control.decode) source = change(source, 'return value;', "return value.replace(/[^\\x00-\\x7f]/g, '');");
  await isolated(file, source, overrides);
  return logs;
}
const controls = [
  ['semaphore', 'separate-object', s => change(s, '_syncObjects.set(handle, obj);', '_syncObjects.set(handle, {...obj});'), /a release past the original maximum still fails/],
  ['semaphore', 'closed-alias-valid', s => change(s, '    _syncObjects.delete(handle);\n    if (obj.refs > 1)', '    if (obj.refs > 1)'), /a closed semaphore alias is invalid/],
  ['semaphore', 'early-name-deletion', s => change(s, '    _syncReferenceFlags.delete(handle);', '    _syncNamedObjects.delete(obj.name);\n    _syncReferenceFlags.delete(handle);'), /the name survives while one Create\/Open reference remains/],
  ['semaphore', 'reference-leak', s => change(s, 'if (name) _syncNamedObjects.set(name, { handle, type: SYNC_TYPE_SEMAPHORE });', 'if (name) { _syncNamedObjects.set(name, { handle, type: SYNC_TYPE_SEMAPHORE }); _syncAlias(_syncGet(handle)); }'), /the name disappears after the final handle reference closes/],
  ['semaphore', 'count-reset', s => change(s, 'if (existing.entry.type !== SYNC_TYPE_SEMAPHORE) return 0x80000000;\n          return', 'if (existing.entry.type !== SYNC_TYPE_SEMAPHORE) return 0x80000000;\n          existing.obj.count = initialCount;\n          return'), /ReleaseSemaphore publishes the shared previous count/],
  ['semaphore', 'maximum-reset', s => change(s, 'if (existing.entry.type !== SYNC_TYPE_SEMAPHORE) return 0x80000000;\n          return', 'if (existing.entry.type !== SYNC_TYPE_SEMAPHORE) return 0x80000000;\n          existing.obj.max = maxCount;\n          return'), /the existing object retained its original maximum count/],
  ['semaphore', 'wide-name-misdecode', s => change(s, 'readStrW(nameWa >>> 0, 512) :', "readStrW(nameWa >>> 0, 512).replace(/[^\\x00-\\x7f]/g, '') :"), /different full Unicode semaphore names create separate objects/],
  ['mutex', 'separate-object', `const open = ThreadManager.prototype.openMutex;
    ThreadManager.prototype.openMutex = function(name) { const h = open.call(this, name); return h ? this.createMutex(false, '', 1) : h; };`, /duplicate Create and Open preserve the original mutex owner/],
  ['mutex', 'closed-alias-valid', 'ThreadManager.prototype.closeSyncHandle = function() { return true; };', /a closed mutex alias is invalid/],
  ['mutex', 'early-name-deletion', `const close = ThreadManager.prototype.closeSyncHandle;
    ThreadManager.prototype.closeSyncHandle = function(h) { const r = close.call(this,h); if(r) this._namedSyncObjects.delete('Fable Browser Mutex'); return r; };`, /the mutex name survives creator close/],
  ['mutex', 'reference-leak', `const create = ThreadManager.prototype.createMutex;
    ThreadManager.prototype.createMutex = function(...args) { const h = create.apply(this,args); if(args[1] && h && !(h >>> 31)) this._aliasSyncReference(h); return h; };`, /the final mutex reference removes the name/],
  ['mutex', 'owner-reset', `const create = ThreadManager.prototype.createMutex;
    ThreadManager.prototype.createMutex = function(...args) { const h = create.apply(this,args); if(h >>> 31) Atomics.store(this.syncView, this._getSyncIdx(h & 0x7fffffff)*4+2, 0); return h; };`, /duplicate Create and Open preserve the original mutex owner/],
  ['mutex', 'recursion-reset', `const create = ThreadManager.prototype.createMutex;
    ThreadManager.prototype.createMutex = function(...args) { const h = create.apply(this,args); if(h >>> 31) Atomics.store(this.syncView, this._getSyncIdx(h & 0x7fffffff)*4+3, 1); return h; };`, /duplicate Create preserves the original recursive depth/],
  ['mutex', 'wide-name-misdecode', null, /different full Unicode mutex names create separate objects/],
];
async function run() {
  const rows = [];
  for (const kind of ['semaphore', 'mutex']) await evaluate(kind);
  for (const [kind, name, mutation, expected] of controls) {
    const variant = kind === 'semaphore' ? {host: mutation(hostSource)} : mutation ? {manager: mutation} : {decode: true};
    let error;
    try { await evaluate(kind, variant); } catch (e) { error = e; }
    assert(error && error.code === 'ERR_ASSERTION', name + ' must fail an actual state/output assertion');
    assert.match(error.message, expected, name + ' must fail its intended contract');
    rows.push({kind, name, actual: error.actual, expected: error.expected, message: error.message});
    console.log('PASS ' + kind + '/' + name + ': ' + error.message.split('\n')[0]);
  }
  for (const kind of ['semaphore', 'mutex']) await evaluate(kind);
  console.log('PASS both complete fixtures before/after 14 isolated semantic controls');
  return {rows, modules};
}
module.exports = {run, evaluate, modules, getModuleBytes: () => [...compiled.values()]};
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
