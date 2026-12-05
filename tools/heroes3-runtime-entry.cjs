'use strict';
// Windows 98 emulator preparation. Closed run helpers are recovery DATA only.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const {launch} = require('./heroes3-runtime-launch.cjs');
const {installArtifacts} = require('./heroes3-runtime-artifacts.cjs');
const {authenticate: authenticatePngjs} = require('./quake2-authenticated-package.cjs');
const {parsePatch, applyPatch} = require('./ra95-runtime-entry.cjs');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const identities = Object.freeze({
  node: {path: '/usr/bin/node', version: 'v20.20.2', sha256: '6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd'},
  module: {path: 'scratch/runs/heroes3-tls-fix-20261205T0408/candidate-final.wasm', sha256: 'a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba'},
  save: {path: 'scratch/runs/heroes3-progress-20261205T044349/authentic-progress.gm1', bytes: 36620, sha256: '1d294594804e3335e9be28b6c5993c5eafb0f1883d98a10a5ae57dee6ab92909'},
});
function checked(pin) {
  const b = fs.readFileSync(pin.path);
  if (sha(b) !== pin.sha256 || (pin.bytes !== undefined && pin.bytes !== b.length))
    throw Error('INPUT_IDENTITY ' + pin.path);
  return b;
}
// Hash installed media in place, with bounded memory. Never stage/copy media.
function verifyFile(pin) {
  if (!Number.isSafeInteger(pin.bytes) || pin.bytes < 0 || !/^[a-f0-9]{64}$/.test(pin.sha256))
    throw Error('FILE_PIN_REQUIRED ' + pin.path);
  const fd = fs.openSync(pin.path, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd), hash = crypto.createHash('sha256');
    if (!stat.isFile() || stat.size !== pin.bytes) throw Error('FILE_IDENTITY ' + pin.path);
    const b = Buffer.alloc(65536); let n, count = 0;
    while ((n = fs.readSync(fd, b, 0, b.length, null))) { count += n; hash.update(b.subarray(0, n)); }
    if (count !== pin.bytes || hash.digest('hex') !== pin.sha256) throw Error('FILE_IDENTITY ' + pin.path);
  } finally { fs.closeSync(fd); }
}
// Directory names are current authenticated metadata, never historical pins.
function verifyDirectory(row) {
  if (!row || typeof row.path !== 'string' || !path.isAbsolute(row.path) ||
      path.resolve(row.path) !== row.path || !Array.isArray(row.entries) ||
      row.entries.some(e => !e || typeof e.name !== 'string' || !e.name ||
        e.name === '.' || e.name === '..' || /[\\/\0]/.test(e.name) ||
        !['file', 'directory'].includes(e.type)) ||
      new Set(row.entries.map(e => e.name)).size !== row.entries.length)
    throw Error('DIRECTORY_DECLARATION');
  if (!fs.lstatSync(row.path).isDirectory()) throw Error('DIRECTORY_IDENTITY ' + row.path);
  const actual = fs.readdirSync(row.path, {withFileTypes: true}).map(e => ({name: e.name,
    type: e.isFile() ? 'file' : e.isDirectory() ? 'directory' : 'unsupported'}));
  const canonical = entries => JSON.stringify([...entries].sort((a, b) => a.name.localeCompare(b.name)));
  if (canonical(actual) !== canonical(row.entries)) throw Error('DIRECTORY_IDENTITY ' + row.path);
}
function registeredGame(sources) {
  // The registry has one optional generated-size import. Execute only these
  // authenticated bytes, with a fixed environment; never require live apps.js.
  const vm = require('node:vm'), cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const row = sources.get(file);
    if (!row || sha(row.source) !== row.sha256) throw Error('REGISTRY_HOST_IDENTITY ' + file);
    const module = {exports: {}}; cache.set(file, module);
    const req = q => {
      if (q !== './app-file-sizes.generated.js') throw Error('REGISTRY_IMPORT ' + q);
      return load(path.resolve(path.dirname(file), q));
    };
    let caught;
    const context = vm.createContext({module, exports: module.exports,
      process: {env: {}}, require(q) { try { return req(q); } catch (e) { caught = e; throw e; } }});
    new vm.Script(row.source.toString(), {filename: file}).runInContext(context, {timeout: 3000});
    if (caught) throw caught; // the original optional-import catch grants no fallback
    return module.exports;
  }
  const app = load(path.resolve(__dirname, '../lib/apps.js')).APPS?.heroes3_demo;
  if (!app || app.localFileManifest) throw Error('ORIGINAL_REGISTERED_GAME_REQUIRED');
  return JSON.parse(JSON.stringify({app: 'heroes3_demo', exe: app.exe,
    dlls: app.dlls, files: app.files, requiredFiles: app.requiredFiles}));
}
function resolveGame(sources, game, args, {snapshotOutputs = []} = {}) {
  const manifest = registeredGame(sources);
  if (sha(JSON.stringify(manifest)) !== game.manifestSha256) throw Error('GAME_MANIFEST_IDENTITY');
  const values = name => args.filter(a => a === '--' + name || a.startsWith('--' + name + '='));
  const one = name => {
    const a = values(name);
    if (a.length > 1 || a.some(x => !x.startsWith('--' + name + '=') || !x.slice(name.length + 3)))
      throw Error('GAME_ARGUMENT ' + name);
    return a[0]?.slice(name.length + 3);
  };
  if (one('app') !== 'heroes3_demo' || values('exe').length ||
      one('wasm') !== path.resolve(identities.module.path) || !args.includes('--no-build') ||
      args.some(a => /^--(?:threads(?:-serial)?|zip|child-memory|snapshot-save-exit)(?:=|$)/.test(a)))
    throw Error('ORIGINAL_GAME_SELECTION_REQUIRED');
  // The original CLI reads one argument and parses comma-separated requests.
  // Repeated flags silently discard all but the first in that CLI: refuse
  // them here, before a game can consume either authorized runtime scope.
  const saves = values('snapshot-save');
  if (saves.length > 1) throw Error('GAME_ARGUMENT snapshot-save');
  for (const spec of (one('snapshot-save') || '').split(',').filter(Boolean)) {
    const m = spec.match(/^(\d+):(.+)$/);
    if (!m || !Number.isSafeInteger(Number(m[1])) || !snapshotOutputs.includes(m[2]))
      throw Error('ORIGINAL_GAME_SELECTION_REQUIRED DECLARED_SNAPSHOT_OUTPUT_REQUIRED');
  }
  const urls = [...new Set([manifest.exe, ...manifest.dlls,
    ...manifest.files.map(f => typeof f === 'string' ? f : f.url)])];
  const pins = new Map();
  for (const pin of game.media) {
    const key = path.resolve(pin.path);
    if (pins.has(key)) throw Error('DUPLICATE_MEDIA_PIN');
    pins.set(key, {...pin, path: key});
  }
  if (pins.size !== urls.length) throw Error('GAME_MEDIA_SET');
  const media = urls.map(url => {
    const pin = pins.get(path.resolve(__dirname, '..', url));
    if (!pin) throw Error('GAME_MEDIA_PATH ' + url);
    verifyFile(pin); return pin;
  });
  const selected = [];
  const input = one('input-file'), snapshot = one('snapshot-load');
  if (input && values('input').length) throw Error('GAME_INPUT_CONFLICT');
  if (input) selected.push({kind: 'input', path: path.resolve(input)});
  if (snapshot) selected.push({kind: 'snapshot', path: path.resolve(snapshot)});
  for (const arg of values('vfs-mount')) {
    if (!arg.startsWith('--vfs-mount=')) throw Error('GAME_MOUNT_ARGUMENT');
    for (const spec of arg.slice(12).split(',').map(s => s.trim()).filter(Boolean)) {
      const eq = spec.indexOf('=');
      if (eq <= 0 || !spec.slice(eq + 1)) throw Error('GAME_MOUNT_ARGUMENT');
      selected.push({kind: 'mount', path: path.resolve(spec.slice(0, eq).trim()), guest: spec.slice(eq + 1)});
    }
  }
  const dependencies = game.dependencies || [];
  if (dependencies.length !== selected.length) throw Error('GAME_DEPENDENCY_SET');
  const used = new Set();
  const inputs = selected.map(want => {
    const i = dependencies.findIndex((p, i) => !used.has(i) && p.kind === want.kind &&
      path.resolve(p.path) === want.path && p.guest === want.guest);
    if (i < 0) throw Error('GAME_DEPENDENCY_PATH ' + want.kind);
    used.add(i);
    const pin = {...dependencies[i], path: want.path}; verifyFile(pin); return pin;
  });
  // DLL search probes optional directories and catches ENOENT. Only explicit,
  // verified negative metadata may produce that result; unknown directories
  // remain fatal rather than falling back to the working tree.
  const absentDirectories = game.absentDirectories === undefined ? [] : game.absentDirectories;
  if (!Array.isArray(absentDirectories) || new Set(absentDirectories).size !== absentDirectories.length)
    throw Error('ABSENT_DIRECTORY_SET');
  const directories = game.directories === undefined ? [] : game.directories;
  const dllFiles = game.dllFiles === undefined ? [] : game.dllFiles;
  if (!Array.isArray(directories) || new Set(directories.map(d => d?.path)).size !== directories.length ||
      !Array.isArray(dllFiles) || new Set(dllFiles.map(p => p?.path)).size !== dllFiles.length)
    throw Error('DIRECTORY_SET');
  for (const row of directories) verifyDirectory(row);
  for (const pin of dllFiles) {
    if (!pin || !path.isAbsolute(pin.path) || path.resolve(pin.path) !== pin.path ||
        !directories.some(d => d.path === path.dirname(pin.path) &&
          d.entries.some(e => e.name === path.basename(pin.path) && e.type === 'file')))
      throw Error('DIRECTORY_FILE_PATH');
    verifyFile(pin);
  }
  const files = [...sources.keys(), ...media.map(p => p.path), ...inputs.map(p => p.path),
    ...dllFiles.map(p => p.path), ...directories.map(d => d.path)];
  // ExtractIconEx asks the original CLI readFile resolver for the optional
  // D: drive icon. POSIX join treats that guest drive name as a basename.
  // Admit only the two exact original candidates, verified absent on disk.
  const absentFiles = game.absentFiles || [];
  const driveIconCandidates = [path.join(path.dirname(path.resolve(__dirname, '..', manifest.exe)), 'D:'),
    path.resolve(__dirname, '../test/binaries/help/D:')];
  if (!Array.isArray(absentFiles) || new Set(absentFiles).size !== absentFiles.length ||
      absentFiles.some(file => !driveIconCandidates.includes(file) || files.includes(file)))
    throw Error('ABSENT_FILE_PATH');
  for (const file of absentFiles) {
    try { fs.lstatSync(file); }
    catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    throw Error('ABSENT_FILE_PRESENT ' + file);
  }
  for (const dir of absentDirectories) {
    if (typeof dir !== 'string' || !path.isAbsolute(dir) || path.resolve(dir) !== dir ||
        files.some(file => file === dir || file.startsWith(dir + path.sep)))
      throw Error('ABSENT_DIRECTORY_PATH');
    try { fs.lstatSync(dir); }
    catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    throw Error('ABSENT_DIRECTORY_PRESENT ' + dir);
  }
  return {manifest, manifestSha256: game.manifestSha256, media, inputs,
    absentDirectories, absentFiles, directories, dllFiles, snapshot: snapshot ? 'identity-checked-not-restored' : 'inactive'};
}
// Recover every host row, not just selected imports, before a runtime exists.
// Recipes and patches must themselves carry caller-selected expected hashes.
function recoverHost({manifest, patches}) {
  const old = JSON.parse(checked(manifest));
  if (!/^[a-f0-9]{40}$/.test(old.head)) throw Error('HOST_GIT_IDENTITY');
  const patchFiles = patches.map(p => parsePatch(checked(p)));
  const sources = new Map();
  for (const row of old.rows) {
    if (!/^[\w./-]+$/.test(row.path) || row.path.split('/').includes('..')) throw Error('HOST_PATH');
    let b = row.tracked ? cp.execFileSync('git', ['show', old.head + ':' + row.path],
      {timeout: 10000, maxBuffer: 8000000, stdio: ['ignore', 'pipe', 'pipe']}) : Buffer.alloc(0);
    for (const patch of patchFiles) b = applyPatch(b, patch.get(row.path));
    if (b.length !== row.bytes || sha(b) !== row.sha256) throw Error('HOST_RECOVERY ' + row.path);
    const file = path.resolve(row.path);
    if (sources.has(file)) throw Error('DUPLICATE_HOST');
    sources.set(file, {source: b, sha256: row.sha256});
  }
  return sources;
}
function recoverGitData({head, rows}) {
  if (!/^[a-f0-9]{40}$/.test(head)) throw Error('DATA_GIT_IDENTITY');
  const data = new Map();
  for (const pin of rows) {
    if (!/^[\w./-]+$/.test(pin.path) || pin.path.split('/').includes('..')) throw Error('DATA_PATH');
    const b = cp.execFileSync('git', ['show', head + ':' + pin.path],
      {timeout: 10000, maxBuffer: 8000000, stdio: ['ignore', 'pipe', 'pipe']});
    if (b.length !== pin.bytes || sha(b) !== pin.sha256) throw Error('DATA_RECOVERY ' + pin.path);
    const key = path.resolve(pin.path);
    if (data.has(key)) throw Error('DUPLICATE_DATA');
    data.set(key, {source: b, sha256: pin.sha256});
  }
  return data;
}
// Serialized verbatim into the child; all relative imports use private bytes.
// No require.cache or filesystem fallback for JS, JSON, or native packages.
function authenticatedHost(bundle) {
  const fs = require('node:fs'), path = require('node:path'), M = require('node:module');
  const crypto = require('node:crypto'), vm = require('node:vm');
  const hash = b => crypto.createHash('sha256').update(b).digest('hex');
  const imports = [], reads = [], guestAttempts = [], nestedAttempts = [];
  const workerRequests = [];
  let fatal = null;
  const fail = message => { fatal ||= Error(message); throw fatal; };
  const artifacts = bundle.runtime?.artifacts?.length ? eval('(' + bundle.installArtifacts + ')')(fs, bundle.runtime.artifacts, fail) : null;
  const sources = new Map(), cache = new Map(), external = new Map(bundle.externals.map(p => [p.path, p]));
  if (process.version !== bundle.node.version || process.execPath !== bundle.node.path ||
      hash(fs.readFileSync(process.execPath)) !== bundle.node.sha256) throw Error('CHILD_NODE_IDENTITY');
  for (const pin of bundle.inputs) {
    const fd = fs.openSync(pin.path, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
    try {
      const stat = fs.fstatSync(fd), digest = crypto.createHash('sha256');
      if (!stat.isFile() || pin.bytes !== undefined && stat.size !== pin.bytes)
        throw Error('CHILD_INPUT_IDENTITY ' + pin.path);
      const chunk = Buffer.alloc(65536); let n, count = 0;
      while ((n = fs.readSync(fd, chunk, 0, chunk.length, null))) {
        count += n; digest.update(chunk.subarray(0, n));
      }
      if (count !== stat.size || digest.digest('hex') !== pin.sha256)
        throw Error('CHILD_INPUT_IDENTITY ' + pin.path);
    } finally { fs.closeSync(fd); }
  }
  for (const dir of bundle.game?.absentDirectories || []) {
    try { fs.lstatSync(dir); }
    catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    throw Error('CHILD_ABSENT_DIRECTORY_PRESENT ' + dir);
  }
  for (const file of bundle.game?.absentFiles || []) {
    try { fs.lstatSync(file); }
    catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    throw Error('CHILD_ABSENT_FILE_PRESENT ' + file);
  }
  for (const row of bundle.game?.directories || []) {
    // Recheck after spawn, before any original host or guest code executes.
    const verify = new vm.Script('(' + bundle.verifyDirectory + ')');
    verify.runInNewContext({fs, path, Set, Error, JSON})(row);
  }
  for (const row of bundle.records) {
    const b = Buffer.from(row.base64, 'base64');
    if (sources.has(row.path) || hash(b) !== row.sha256) throw Error('CHILD_HOST_IDENTITY');
    sources.set(row.path, b);
  }
  // Dependency probes execute the ORIGINAL CLI bytes. They refuse guest VM
  // creation and every unpinned disk read; they cannot become a game boot.
  if (bundle.dependencyProbe || bundle.preGuestProbe) {
    for (const key of ['compile', 'compileStreaming', 'instantiate', 'instantiateStreaming', 'Module', 'Instance', 'Memory', 'Table', 'Global'])
      WebAssembly[key] = function() { guestAttempts.push(key); return fail('DEPENDENCY_PROBE_GUEST_REFUSED ' + key); };
  }
  let auditWritten = false;
  const audit = () => {
    if (auditWritten || !bundle.reportImports) return;
    auditWritten = true;
    const text = '[authenticated-host] ' + JSON.stringify({entry: bundle.entry,
      imports, reads, guestAttempts, nestedAttempts, workerRequests,
      workerProbe: !!bundle.workerProbe, game: bundle.game || null,
      fatal: fatal?.message || null, dependencyProbe: bundle.dependencyProbe,
      preGuestProbe: !!bundle.preGuestProbe}) + '\n';
    // A Worker must deliver its receipt before waking the blocked constructor;
    // its parent's queued console stream could otherwise be terminated first.
    if (bundle.workerProbe) fs.writeSync(1, text);
    else console.log(text.trimEnd());
  };
  process.once('exit', () => {
    if (fatal) process.exitCode = 1;
    audit();
  });
  // Host data such as api_table.json is sometimes consumed through fs instead
  // of require. Those reads must consume the same authenticated private bytes.
  const readFileSync = fs.readFileSync.bind(fs);
  const openSync = fs.openSync.bind(fs), readSync = fs.readSync.bind(fs);
  const fstatSync = fs.fstatSync.bind(fs), closeSync = fs.closeSync.bind(fs);
  const writeFileSync = fs.writeFileSync.bind(fs), mkdirSync = fs.mkdirSync.bind(fs);
  const chmodSync = fs.chmodSync.bind(fs), rmSync = fs.rmSync.bind(fs);
  const unlinkSync = fs.unlinkSync.bind(fs), rmdirSync = fs.rmdirSync.bind(fs);
  const pins = new Map(bundle.inputs.map(pin => [path.resolve(pin.path), pin]));
  function diskBytes(key) {
    const pin = pins.get(key);
    if (!pin) return fail('UNPREPARED_FILE ' + key);
    const fd = openSync(pin.path, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
    try {
      const stat = fstatSync(fd);
      if (!stat.isFile() || (pin.bytes !== undefined && stat.size !== pin.bytes))
        return fail('CHILD_INPUT_DRIFT ' + key);
      const b = Buffer.alloc(stat.size); let n = 0, count;
      while (n < b.length && (count = readSync(fd, b, n, b.length - n, null))) n += count;
      const extra = Buffer.alloc(1);
      if (n !== b.length || readSync(fd, extra, 0, 1, null) || hash(b) !== pin.sha256)
        return fail('CHILD_INPUT_DRIFT ' + key);
      reads.push(key); return b;
    } finally { closeSync(fd); }
  }
  function absentFile(key) {
    if (!bundle.game?.absentFiles?.includes(key)) return;
    reads.push({path:key, result:'ENOENT', caller:new Error().stack});
    const error = new Error('ENOENT: prepared optional drive icon ' + key);
    Object.assign(error, {code:'ENOENT', errno:-2, syscall:'open', path:key});
    throw error;
  }
  const handles = new Map(); let nextHandle = -10000;
  const outputHandles = new Set(), outputUsed = new Set();
  const outputs = new Map((bundle.runtime?.outputs || []).map(p => [p.path, p.maxBytes]));
  const ownedDirectories = new Set();
  // Original --input-file reads via open/fstat/read/close, not readFileSync.
  // Serve an authenticated immutable view, including reads with explicit offset.
  if (bundle.dependencyProbe || bundle.game) {
    if (bundle.game) {
      const directories = new Map();
      for (const file of [...sources.keys(), ...pins.keys()]) {
        for (let child = file, dir = path.dirname(file); child !== dir; child = dir, dir = path.dirname(dir)) {
          if (!directories.has(dir)) directories.set(dir, new Set());
          directories.get(dir).add(path.basename(child));
        }
      }
      for (const row of bundle.game.directories) directories.set(row.path, new Set(row.entries.map(e => e.name)));
      const selfStat = file => file === '/proc/' + process.pid + '/stat' || file === '/proc/self/stat';
      fs.existsSync = file => selfStat(file) || sources.has(path.resolve(file)) || pins.has(path.resolve(file)) || directories.has(path.resolve(file));
      const metadata = file => {
        const key = path.resolve(file), bytes = sources.get(key);
        const pin = pins.get(key), directory = directories.has(key) || ownedDirectories.has(key);
        if (!bytes && !pin && !directory) {
          if (bundle.game.absentDirectories.includes(key)) {
            const error = new Error('ENOENT: ' + key);
            Object.assign(error, {code: 'ENOENT', path: key}); throw error;
          }
          return fail('UNPREPARED_METADATA ' + key);
        }
        return {size: directory ? 0 : bytes ? bytes.length : pin?.bytes ?? diskBytes(key).length,
          isFile: () => !directory, isDirectory: () => directory, isSymbolicLink: () => false};
      };
      fs.statSync = fs.lstatSync = metadata;
      fs.realpathSync = file => {
        const key = path.resolve(file);
        if (!sources.has(key) && !pins.has(key)) return fail('UNPREPARED_REALPATH ' + key);
        return key;
      };
      fs.readdirSync = file => {
        const key = path.resolve(file);
        if (bundle.game.absentDirectories.includes(key)) {
          const error = new Error("ENOENT: no such file or directory, scandir '" + key + "'");
          Object.assign(error, {code: 'ENOENT', errno: -2, syscall: 'scandir', path: key});
          throw error;
        }
        if (!directories.has(key)) return fail('UNPREPARED_DIRECTORY ' + key);
        return [...directories.get(key)].sort();
      };
    }
    fs.openSync = function(file, flags) {
      const key = typeof file === 'string' ? path.resolve(file) : null;
      if (outputs.has(key) && flags === 'wx') {
        const fd = openSync(key, flags, 0o600); outputHandles.add(fd); return fd;
      }
      if (flags !== 'r' && flags !== fs.constants.O_RDONLY &&
          flags !== (fs.constants.O_RDONLY | fs.constants.O_NONBLOCK)) return fail('UNPREPARED_FILE_WRITE');
      absentFile(key);
      const bytes = sources.has(key) ? Buffer.from(sources.get(key)) : diskBytes(key);
      const fd = nextHandle--; handles.set(fd, {bytes, offset: 0}); return fd;
    };
    fs.fstatSync = fd => {
      if (outputHandles.has(fd)) return fstatSync(fd);
      const h = handles.get(fd);
      if (!h) return fail('UNPREPARED_FILE_DESCRIPTOR');
      return {size: h.bytes.length, isFile: () => true};
    };
    fs.readSync = function(fd, b, offset, length, position) {
      const h = handles.get(fd);
      if (!h) return fail('UNPREPARED_FILE_DESCRIPTOR');
      const pos = position == null ? h.offset : position;
      if (!Number.isSafeInteger(pos) || pos < 0) return fail('INVALID_FILE_POSITION');
      const count = h.bytes.copy(b, offset, pos, Math.min(h.bytes.length, pos + length));
      if (position == null) h.offset += count;
      return count;
    };
    fs.closeSync = fd => {
      if (outputHandles.delete(fd)) return closeSync(fd);
      if (!handles.delete(fd)) return fail('UNPREPARED_FILE_DESCRIPTOR');
    };
    if (bundle.runtime) fs.writeFileSync = (file, bytes) => {
      const key = path.resolve(file);
      if (!outputs.has(key) || outputUsed.has(key) || !Buffer.isBuffer(bytes) || bytes.length > outputs.get(key))
        return fail('UNPREPARED_OUTPUT');
      outputUsed.add(key); return writeFileSync(key, bytes, {flag: 'wx', mode: 0o600});
    };
    for (const key of ['readFile', 'open', 'createReadStream']) fs[key] = () => fail('ASYNC_FILE_NOT_PREPARED');
    for (const key of ['readFile', 'open']) fs.promises[key] = async () => fail('ASYNC_FILE_NOT_PREPARED');
  }
  fs.readFileSync = function(file, options) {
    const key = typeof file === 'string' ? path.resolve(file) : null;
    absentFile(key);
    if (!sources.has(key)) {
      if (bundle.dependencyProbe && !bundle.inputs.some(pin => path.resolve(pin.path) === key))
        return fail('DEPENDENCY_PROBE_UNPINNED_READ ' + key);
      // Host source/data is never recovered from the working tree.
      if (key && /\.(?:js|cjs|mjs|json)$/.test(key) &&
          !bundle.inputs.some(pin => path.resolve(pin.path) === key))
        return fail('UNPREPARED_HOST_READ ' + key);
      const pin = bundle.inputs.find(pin => path.resolve(pin.path) === key);
      if (pin) {
        const b = diskBytes(key);
        const encoding = typeof options === 'string' ? options : options?.encoding;
        return encoding ? b.toString(encoding) : b;
      }
      // The original ChildObservation reads its own kernel start token. This
      // is live lifecycle metadata, not a game asset or host-source fallback.
      if (bundle.game && (key === '/proc/' + process.pid + '/stat' || key === '/proc/self/stat')) return readFileSync('/proc/' + process.pid + '/stat', options);
      if (bundle.game) return fail('UNPREPARED_FILE ' + key);
      return readFileSync(file, options);
    }
    const b = Buffer.from(sources.get(key));
    reads.push(key);
    const encoding = typeof options === 'string' ? options : options?.encoding;
    return encoding ? b.toString(encoding) : b;
  };
  artifacts?.attach();
  function resolve(q, file) {
    const base = path.resolve(path.dirname(file), q);
    const target = [base, base + '.js', base + '.cjs', base + '.json', path.join(base, 'index.js')]
      .find(p => sources.has(p) || external.has(p));
    if (!target) return fail('UNPREPARED_HOST_IMPORT ' + q);
    return target;
  }
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    if (external.has(file)) {
      const pin = external.get(file);
      if (hash(fs.readFileSync(file)) !== pin.sha256) throw Error('EXTERNAL_IDENTITY');
      const m = new M(file); m.filename = file;
      process.dlopen(m, file); return m.exports;
    }
    const b = sources.get(file);
    if (!b) return fail('UNPREPARED_HOST_ENTRY ' + file);
    imports.push({path: file, bytes: b.length, sha256: hash(b)});
    const m = new M(file); m.filename = file; cache.set(file, m);
    const ordinary = M.createRequire(file);
    const req = q => {
      if (M.isBuiltin(q)) return ordinary(q);
      if (q.startsWith('.') || path.isAbsolute(q)) return load(resolve(q, file));
      const target = bundle.packages[q];
      if (!target) return fail('UNPREPARED_PACKAGE ' + q);
      return load(target);
    };
    req.resolve = q => M.isBuiltin(q) ? q : q.startsWith('.') || path.isAbsolute(q)
      ? resolve(q, file) : bundle.packages[q] || fail('UNPREPARED_PACKAGE ' + q);
    req.main = cache.get(bundle.entry); req.cache = Object.create(null); m.require = req;
    try {
      if (file.endsWith('.json')) m.exports = JSON.parse(b.toString());
      else {
        const code = b.toString().replace(/^\uFEFF/, '').replace(/^#![^\n]*/, '');
        const fn = vm.runInThisContext(M.wrap(code), {filename: file, importModuleDynamically: () => fail('DYNAMIC_HOST_NOT_PREPARED')});
        fn.call(m.exports, m.exports, req, m, file, path.dirname(file));
      }
      if (bundle.game && file === path.resolve(path.dirname(bundle.entry), '../lib/apps.js')) {
        const app = m.exports.APPS?.heroes3_demo;
        const manifest = {app: 'heroes3_demo', exe: app?.exe, dlls: app?.dlls,
          files: app?.files, requiredFiles: app?.requiredFiles};
        if (hash(JSON.stringify(manifest)) !== bundle.game.manifestSha256)
          return fail('CHILD_GAME_MANIFEST_IDENTITY');
      }
      m.loaded = true; return m.exports;
    } catch (e) { cache.delete(file); throw e; }
  }
  // The selected desktop authority runs ORIGINAL bytes in a fresh native
  // Worker with the same private loader. Probes stop before socket listen;
  // ordinary cooperative runs admit only their own fresh desktop pair.
  const refuse = kind => { nestedAttempts.push(kind); return fail('NESTED_HOST_NOT_PREPARED ' + kind); };
  const cp = require('node:child_process');
  for (const k of ['spawn', 'spawnSync', 'fork', 'exec', 'execSync', 'execFile', 'execFileSync']) cp[k] = () => refuse(k);
  const threads = require('node:worker_threads'), NativeWorker = threads.Worker;
  const desktopEntry = path.resolve(path.dirname(bundle.entry), '../lib/process-desktop.js');
  if (bundle.workerHost) threads.workerData = threads.workerData.original;
  if (bundle.workerProbe) {
    require('node:net').Server.prototype.listen = function() {
      try { return fail('DEPENDENCY_PROBE_DESKTOP_LISTEN_FENCE'); }
      finally { audit(); }
    };
  }
  if (bundle.game && bundle.dependencyProbe) {
    // ProcessDesktop normally creates a temporary socket directory first.
    // Represent only that directory virtually: the fence opens no socket and
    // needs no disk allocation. Other writes remain refused.
    const virtual = new Set();
    fs.mkdtempSync = prefix => {
      if (prefix !== path.join(require('node:os').tmpdir(), 'wine-desktop-'))
        return fail('UNPREPARED_TEMP_DIRECTORY');
      const dir = prefix + crypto.randomUUID(); virtual.add(dir); return dir;
    };
    fs.chmodSync = (dir, mode) => {
      if (!virtual.has(dir) || mode !== 0o700) return fail('UNPREPARED_CHMOD');
    };
    fs.rmSync = dir => { if (!virtual.delete(dir)) return fail('UNPREPARED_REMOVE'); };
  }
  let endpoint = null, clientStarted = false, eventEndpoint = null, eventClients = 0, scanners = 0;
  const eventEntry = path.resolve(path.dirname(bundle.entry), '../lib/named-event-authority.js');
  if (bundle.game && bundle.runtime) {
    const created = new Set();
    const eventDirectory = path.join(path.dirname(bundle.runtime.desktopDirectory), 'e');
    fs.mkdtempSync = prefix => {
      const dir = prefix === path.join(require('node:os').tmpdir(), 'wine-desktop-') ? bundle.runtime.desktopDirectory
        : prefix === path.join(require('node:os').tmpdir(), 'wine-event-') ? eventDirectory : null;
      if (!dir || created.has(dir))
        return fail('UNPREPARED_TEMP_DIRECTORY');
      mkdirSync(dir, {mode: 0o700}); created.add(dir); ownedDirectories.add(dir);
      return dir;
    };
    fs.chmodSync = (dir, mode) => {
      if (!created.has(dir) || mode !== 0o700) return fail('UNPREPARED_CHMOD');
      return chmodSync(dir, mode);
    };
    fs.rmSync = dir => {
      if (!created.has(dir)) return fail('UNPREPARED_REMOVE');
      // Only our exact socket and directory; no live recursive enumeration.
      try { unlinkSync(path.join(dir, 'socket')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
      rmdirSync(dir); created.delete(dir); ownedDirectories.delete(dir);
    };
  }
  threads.Worker = class extends NativeWorker {
    constructor(file, options) {
      if (!bundle.game || !(bundle.dependencyProbe || bundle.runtime) || bundle.workerHost) refuse('Worker');
      const key = typeof file === 'string' ? path.resolve(file) : '';
      if (bundle.runtime && key === path.resolve(path.dirname(bundle.entry), '../tools/wasm-replay/scan-worker.js') && sources.has(key)) {
        const d = options?.workerData;
        if (!d || Object.keys(options).some(k => k !== 'workerData') ||
            Object.keys(d).sort().join(',') !== 'chunk,ctlBuf,hi,lo,memBuf,shadowBuf' ||
            ![d.memBuf,d.shadowBuf,d.ctlBuf].every(b => b instanceof SharedArrayBuffer) ||
            d.memBuf.byteLength !== d.shadowBuf.byteLength || d.chunk !== 65536 ||
            !Number.isInteger(d.lo) || !Number.isInteger(d.hi) || d.lo < 0 || d.hi <= d.lo ||
            d.hi * d.chunk > d.memBuf.byteLength || d.ctlBuf.byteLength !== 16 + d.memBuf.byteLength / d.chunk * 4 || ++scanners > 4)
          fail('SCANNER_WORKER_NOT_PREPARED');
        workerRequests.push({path:key,sha256:hash(sources.get(key)),role:'replay-scanner',lo:d.lo,hi:d.hi});
        const program = sources.get(key).toString();
        super(program, {eval:true,execArgv:[],workerData:d}); return;
      }
      if (bundle.runtime && key === eventEntry && sources.has(key)) {
        const data = options?.workerData, authority = data?.role === 'authority';
        if (!options || Object.keys(options).some(k => k !== 'workerData') ||
            !data || Object.keys(data).some(k => !['role', 'endpoint', 'buffer'].includes(k)) ||
            !['authority', 'client'].includes(data.role) ||
            !data.endpoint || typeof data.endpoint.token !== 'string' ||
            data.endpoint.path !== path.join(path.dirname(bundle.runtime.desktopDirectory), 'e', 'socket') ||
            (authority ? eventEndpoint || !(data.buffer instanceof SharedArrayBuffer) || data.buffer.byteLength !== 16392
              : !eventEndpoint || data.buffer !== undefined || data.endpoint.token !== eventEndpoint.token || eventClients >= 64))
          fail('EVENT_WORKER_NOT_PREPARED');
        if (authority) eventEndpoint = {...data.endpoint}; else eventClients++;
        workerRequests.push({path:key, sha256:hash(sources.get(key)), role:data.role, bufferBytes:data.buffer?.byteLength || 0});
        const workerBundle = {...bundle, entry:key, args:[], inputs:[], game:null, runtime:null,
          workerHost:true, workerProbe:false, preGuestProbe:false};
        const program = `const t=require('node:worker_threads');try { (${authenticatedHost.toString()})(t.workerData.bundle); }
          catch(e){console.error(e.stack);process.exitCode=1;const ready=t.workerData.original.buffer;
            if(ready){const b=Buffer.from(JSON.stringify({error:'ECONNECTION'}));new Uint8Array(ready,8,b.length).set(b);
              const w=new Int32Array(ready,0,2);Atomics.store(w,1,b.length);Atomics.store(w,0,1);Atomics.notify(w,0);}}`;
        super(program, {eval:true, workerData:{bundle:workerBundle, original:data}}); return;
      }
      if (key !== desktopEntry || !sources.has(key)) fail('WORKER_ENTRY_NOT_PREPARED');
      const data = options?.workerData;
      if (!options || Object.keys(options).some(k => k !== 'workerData') ||
          !['desktop-authority', 'desktop-client'].includes(data?.role) || data.observeDirectory ||
          (data.role === 'desktop-authority' ?
            !(data.buffer instanceof SharedArrayBuffer) || data.buffer.byteLength !== 1048584 :
            !bundle.runtime || data.buffer !== undefined) ||
          !data.endpoint || typeof data.endpoint.path !== 'string' || typeof data.endpoint.token !== 'string')
        fail('WORKER_REQUEST_NOT_PREPARED');
      if (bundle.runtime) {
        if (data.role === 'desktop-authority') {
          if (endpoint || data.endpoint.path !== path.join(bundle.runtime.desktopDirectory, 'socket'))
            fail('WORKER_ENDPOINT_NOT_FRESH');
          endpoint = {...data.endpoint};
        } else if (!endpoint || endpoint.path !== data.endpoint.path || endpoint.token !== data.endpoint.token) {
          fail('WORKER_ENDPOINT_MISMATCH');
        } else if (clientStarted) {
          fail('WORKER_CLIENT_ALREADY_STARTED');
        } else {
          clientStarted = true;
        }
      }
      workerRequests.push({path: key, sha256: hash(sources.get(key)),
        role: data.role, bufferBytes: data.buffer?.byteLength || 0});
      const workerBundle = {...bundle, entry: key, args: [], inputs: [], game: null,
        runtime: null, workerHost: true, workerProbe: !!bundle.dependencyProbe};
      const program = `const t=require('node:worker_threads');const ready=t.workerData.original.buffer;
        try { (${authenticatedHost.toString()})(t.workerData.bundle); }
        catch(e) { console.error(e.stack);process.exitCode=1;
          const b=Buffer.from(JSON.stringify({error:String(e.message).slice(0,2000)}));
          if(ready){new Uint8Array(ready,8,b.length).set(b);const w=new Int32Array(ready,0,2);
          Atomics.store(w,1,b.length);Atomics.store(w,0,1);Atomics.notify(w,0);} }`;
      super(program, {eval: true, workerData: {bundle: workerBundle, original: data}});
    }
  };
  process.argv = [process.execPath, bundle.entry, ...bundle.args];
  load(bundle.entry);
  if (fatal) throw fatal;
}
function finishPreflight({root, sources, write, packageIdentity = null}) {
  const helpers = ['heroes3-runtime-artifacts.cjs', 'heroes3-runtime-entry.cjs', 'heroes3-runtime-launch.cjs', 'heroes3-runtime-writer.cjs'];
  const rows = [], chunks = [];
  for (const name of helpers) {
    const file = path.join(__dirname, name), b = fs.readFileSync(file);
    rows.push({path: file, bytes: b.length, sha256: sha(b)});
    const text = b.toString();
    if (!text.endsWith('\n')) throw Error('HELPER_FINAL_NEWLINE');
    const lines = text.slice(0, -1).split('\n');
    chunks.push(`diff --git a/${name} b/${name}\nnew file mode 100644\n--- /dev/null\n+++ b/${name}\n@@ -0,0 +1,${lines.length} @@\n` + lines.map(l => '+' + l + '\n').join(''));
  }
  // This is the original1554 finish-preflight contract: pin the REPAIRED
  // startup writer before spawn and retain exact fresh helper recovery bytes.
  const report = {root, helpers: rows, packageIdentity, hosts: [...sources].map(([file, r]) =>
    ({path: file, sha256: r.sha256, bytes: r.source.length})), identities,
    dependencies: ['ra95-runtime-entry.cjs', 'quake2-authenticated-package.cjs'].map(name => {
      const file = path.join(__dirname, name), b = fs.readFileSync(file);
      return {path: file, bytes: b.length, sha256: sha(b)};
    })};
  write('harness-new-files.patch', chunks.join(''));
  write('harness-recovery-before.json', JSON.stringify(report, null, 2) + '\n');
  return report;
}
function create({root, guard: rawGuard, host, sources: supplied, inputs = [], externals = [], pngjs, game, data, runtime, context = new Map()}) {
  if (typeof rawGuard !== 'function') throw Error('EXPLICIT_STORAGE_GUARD_REQUIRED');
  root = path.resolve(root);
  let state = 'new', refusal = null;
  function guard(n, closure = false) {
    if (refusal) throw refusal;
    if (!Number.isSafeInteger(n) || n < 0) throw Error('EXPLICIT_BYTE_COUNT_REQUIRED');
    try { return rawGuard(n, closure); } catch (e) { refusal = e; throw e; }
  }
  function write(name, data, closure = false) {
    const b = Buffer.from(data); guard(b.length + 4096, closure);
    fs.writeFileSync(path.join(root, name), b, {flag: 'wx', mode: 0o600});
  }
  return Object.freeze({state: () => state, async run({entry, args = [], signal,
    timeoutMs = 10000, graceMs = 500, closeMs = 2000, dependencyProbe = false, preGuestProbe = false, reportImports = false, setup = () => {}, onChild = () => {}}) {
    if (state !== 'new') throw Error('ENTRY_ALREADY_CLOSED');
    state = 'preparing';
    const aborter = new AbortController();
    const abort = () => aborter.abort();
    signal?.addEventListener('abort', abort, {once: true});
    const signals = ['SIGTERM', 'SIGINT', 'SIGHUP'];
    for (const sig of signals) process.on(sig, abort);
    let sources;
    try {
      guard(0);
      if (signal?.aborted) abort();
      if (aborter.signal.aborted) throw Error('ENTRY_CANCELLED');
      if (process.execPath !== identities.node.path || process.version !== identities.node.version) throw Error('NODE_IDENTITY');
      for (const pin of externals) {
        if (!path.isAbsolute(pin.path) || !pin.path.endsWith('.node')) throw Error('EXPLICIT_NATIVE_ADDON_REQUIRED');
      }
      for (const pin of [identities.node, identities.module, identities.save, ...inputs, ...externals]) checked(pin);
      sources = host ? recoverHost(host) : new Map([...supplied].map(([file, row]) =>
        [file, {source: Buffer.from(row.source), sha256: row.sha256}]));
      for (const [file, row] of sources) {
        if (!path.isAbsolute(file) || sha(row.source) !== row.sha256) throw Error('HOST_IDENTITY ' + file);
      }
      const hostCount = sources.size;
      // Fresh context bytes (for example the kernel boot ID) are explicit
      // immutable observations, never additions to a historical host manifest.
      for (const [file, row] of context) {
        if (!path.isAbsolute(file) || path.resolve(file) !== file || sources.has(file) ||
            !Buffer.isBuffer(row.source) || sha(row.source) !== row.sha256)
          throw Error('CONTEXT_IDENTITY ' + file);
        sources.set(file, {source: Buffer.from(row.source), sha256: row.sha256});
      }
      if (data) for (const [file, row] of recoverGitData(data)) {
        if (sources.has(file)) throw Error('DATA_HOST_COLLISION');
        sources.set(file, row);
      }
      entry = path.resolve(entry);
      if (entry.includes('/scratch/runs/') || !sources.has(entry)) throw Error('FRESH_HOST_ENTRY_REQUIRED');
      if (!Array.isArray(args) || args.some(a => typeof a !== 'string')) throw Error('LITERAL_ARGS_REQUIRED');
      if (game && (!(dependencyProbe || runtime) || entry !== path.resolve(__dirname, '../test/run.js')))
        throw Error('GAME_DEPENDENCY_PROBE_REQUIRED');
      if (runtime?.artifacts && (!Array.isArray(runtime.artifacts) || runtime.artifacts.some(p =>
          path.dirname(p.path) !== root || !/^[a-z0-9.-]+\.(?:wasnap|warp|json|jsonl)$/.test(path.basename(p.path)) ||
          !Number.isSafeInteger(p.maxBytes) || p.maxBytes < 1 || p.maxBytes > 268435456) ||
          new Set(runtime.artifacts.map(p => p.path)).size !== runtime.artifacts.length)) throw Error('ARTIFACT_DECLARATION');
      if (runtime) {
        if (!game || dependencyProbe || runtime.desktopDirectory !== path.join(root, 'd') ||
            !Array.isArray(runtime.outputs) || runtime.outputs.some(p =>
              path.dirname(p.path) !== root || !/^[a-z0-9-]+\.png$/.test(path.basename(p.path)) ||
              !Number.isSafeInteger(p.maxBytes) || p.maxBytes < 1 || p.maxBytes > 2000000) ||
            new Set(runtime.outputs.map(p => p.path)).size !== runtime.outputs.length)
          throw Error('FRESH_GAME_RUNTIME_REQUIRED');
        // Linux sockaddr_un.sun_path includes the trailing NUL. Refuse an
        // unusable endpoint before starting the authority's native Worker.
        if (Buffer.byteLength(path.join(runtime.desktopDirectory, 'socket')) > 107)
          throw Error('DESKTOP_SOCKET_PATH_TOO_LONG');
        guard(4096 + runtime.outputs.reduce((n, p) => n + p.maxBytes + 4096, 0));
      }
      if (preGuestProbe && (!runtime || dependencyProbe)) throw Error('PRE_GUEST_PROBE_RUNTIME_REQUIRED');
      const resolvedGame = game ? resolveGame(sources, game, args, {
        snapshotOutputs: (runtime?.artifacts || []).filter(p => p.path.endsWith('.wasnap')).map(p => p.path),
      }) : null;
      const allInputs = [identities.module, identities.save, ...inputs,
        ...(resolvedGame ? [...resolvedGame.media, ...resolvedGame.inputs, ...resolvedGame.dllFiles] : [])];
      const uniqueInputs = new Map();
      for (const pin of allInputs) {
        const key = path.resolve(pin.path), old = uniqueInputs.get(key);
        if (old && (old.sha256 !== pin.sha256 ||
            old.bytes !== undefined && pin.bytes !== undefined && old.bytes !== pin.bytes))
          throw Error('CONFLICTING_INPUT_PIN ' + key);
        uniqueInputs.set(key, {...old, ...pin});
      }
      const contextCount = context.size, dataCount = sources.size - hostCount - contextCount, packages = {};
      let packageIdentity = null;
      if (pngjs) {
        if (sha(pngjs.lock.source) !== pngjs.lock.sha256) throw Error('PACKAGE_LOCK_IDENTITY');
        const authenticated = authenticatePngjs(pngjs.lock.source, pngjs.archive);
        for (const [file, b] of authenticated.files) {
          const key = path.resolve(file);
          if (sources.has(key)) throw Error('PACKAGE_HOST_COLLISION');
          sources.set(key, {source: b, sha256: sha(b)});
        }
        packages.pngjs = path.resolve(authenticated.main);
        packageIdentity = {name: 'pngjs', version: '7.0.0',
          lockSha256: authenticated.lockSha256, archiveSha256: authenticated.archiveSha256,
          main: packages.pngjs, fileCount: authenticated.files.size};
      }
      guard(4096); fs.mkdirSync(root);
      const preflight = finishPreflight({root, sources, write, packageIdentity});
      if (resolvedGame) write('game-dependencies.json', JSON.stringify(resolvedGame, null, 2) + '\n');
      const bundle = Buffer.from(JSON.stringify({entry, args, node: identities.node, externals, packages, dependencyProbe, preGuestProbe, reportImports,
        installArtifacts: installArtifacts.toString(), game: resolvedGame, verifyDirectory: verifyDirectory.toString(), runtime, inputs: [...uniqueInputs.values()],
        records: [...sources].map(([file, row]) => ({path: file, sha256: row.sha256,
          base64: row.source.toString('base64')}))}));
      const program = `const fs=require('node:fs');const chunks=[];const s=fs.createReadStream(null,{fd:3});s.on('data',b=>chunks.push(b));s.on('error',e=>{throw e});s.on('end',()=>(${authenticatedHost.toString()})(JSON.parse(Buffer.concat(chunks))));`;
      // Memory-only source transfer. No copied source tree or transfer files.
      state = 'running'; guard(0);
      const receipt = await launch({command: identities.node.path, args: ['-e', program],
        root: path.join(root, 'startup-logs'), timeoutMs, graceMs, closeMs,
        signal: aborter.signal, extraStdio: ['pipe'], writerOptions: {guard}, onChild,
        spawnOptions: {env: {...process.env, NODE_OPTIONS: '', WINE_RUN_EXTRA_ARGS: '',
          WINE_PROCESS_DESKTOP: '', WINE_PROCESS_DESKTOP_OBSERVE: '', WINE_PROCESS_DESKTOP_CLAIM: '',
          WINE_NAMED_EVENT_ENDPOINT: ''}},
        setup(child, logs) {
          child.stdio[3].on('error', e => logs.stop(e));
          child.stdio[3].end(bundle);
          return setup(child, logs);
        }});
      for (const pin of [...preflight.helpers, ...preflight.dependencies]) checked(pin);
      const success = receipt.exit?.code === 0 && !receipt.exit?.signal && !receipt.failure &&
        receipt.stdoutEOF && receipt.stderrEOF && receipt.identityAbsent && receipt.writerReceipt &&
        receipt.writerReceipt.stdoutEOF && receipt.writerReceipt.stderrEOF &&
        !receipt.cleanupFailure && !receipt.writerReceipt?.failure && !receipt.writerReceipt?.terminalError;
      const result = {status: success ? 'success' : 'failed', receipt, hostCount, contextCount, dataCount, packageCount: Object.keys(packages).length};
      if (!refusal) write('entry-terminal.json', JSON.stringify(result) + '\n', true);
      return result;
    } finally {
      state = 'closed'; sources?.clear();
      signal?.removeEventListener('abort', abort);
      for (const sig of signals) process.removeListener(sig, abort);
    }
  }});
}
module.exports = {create, recoverHost, recoverGitData, finishPreflight, identities, sha, registeredGame, resolveGame, verifyFile};
