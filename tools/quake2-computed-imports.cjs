'use strict';
// Resolution boundary for retained original Quake II sources. The caller must
// supply provenance-authenticated pins, not hashes invented from today's tree.
const crypto = require('node:crypto');
const vm = require('node:vm');
const path = require('node:path').posix;
const Module = require('node:module');
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const manifestDigest = manifest => sha256(Buffer.from(JSON.stringify(manifest)));
const PARENTS = Object.freeze({
  regionOverride: 'lib/region-map.generated.js',
  mediaName: 'lib/media-import.js',
  gpuBackend: 'lib/gpu-stream-host.js',
  Win16JSON: 'test/run.js',
  watxRead: 'tools/watx-closure.js',
  watxCompile: 'tools/watx-closure.js',
  regionLayoutWatx: 'tools/region-layout.js',
  browserURL: 'lib/guest-thread-host.js',
});
const parser = new Module('node-bundled-acorn');
parser._compile(process.binding('natives')['internal/deps/acorn/acorn/dist/acorn'], 'node-bundled-acorn');
function parse(source) { return parser.exports.parse(source, { ecmaVersion: 'latest', sourceType: 'script', allowHashBang: true }); }
function nodes(source, predicate) {
  const found = [];
  function walk(n) {
    if (!n || typeof n !== 'object') return;
    if (predicate(n)) found.push(n);
    for (const [k, child] of Object.entries(n)) if (k !== 'start' && k !== 'end') {
      if (Array.isArray(child)) child.forEach(walk); else if (child && typeof child === 'object') walk(child);
    }
  }
  walk(parse(source)); return found.sort((a, b) => a.start - b.start);
}
// Rebind only the import boundary in authenticated source. All function bodies,
// branch conditions and request expressions are original. A changed number of
// computed sites refuses instead of guessing at which selector is intended.
function bindComputedImports(file, source) {
  const sites = Object.keys(PARENTS).filter(s => PARENTS[s] === file && s !== 'browserURL');
  const calls = nodes(source, n => n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 'require' &&
    !(n.arguments[0]?.type === 'Literal' && typeof n.arguments[0].value === 'string'));
  if (calls.length !== sites.length) throw Error('COMPUTED_SITE_SHAPE ' + file);
  const edits = calls.map((n, i) => ({ start: n.callee.start, end: n.callee.end, text: '__computed(' + JSON.stringify(sites[i]) + ')' }));
  const imports = nodes(source, n => n.type === 'ImportExpression');
  if (imports.length && file !== PARENTS.browserURL) throw Error('UNREGISTERED_ESM_SITE ' + file);
  for (const n of imports) edits.push({ start: n.start, end: n.source.start, text: '__browserImport(' });
  for (const e of edits.sort((a, b) => b.start - a.start)) source = source.slice(0, e.start) + e.text + source.slice(e.end);
  return source;
}

// Inactivity is an explicit contract: calling such a site refuses. UNKNOWN is
// never silently converted into an absent environment variable.
function originalRouteManifest({ regionOverride, evidence }) {
  if (!evidence || !Object.hasOwn(arguments[0], 'regionOverride'))
    throw Error('ORIGINAL_ENVIRONMENT_REQUIRED');
  const inactive = reason => ({ state: 'inactive', reason, bindings: [] });
  let region;
  if (regionOverride === undefined) region = { state: 'unknown', reason: 'original WINE_REGION_MAP not recorded', bindings: [] };
  else if (regionOverride === null) region = inactive('authenticated environment has no override');
  else if (typeof regionOverride === 'string' && regionOverride.startsWith('/'))
    region = { state: 'selected', reason: 'authenticated original override', bindings: [{ request: regionOverride, target: regionOverride }] };
  else throw Error('AMBIGUOUS_REGION_OVERRIDE');
  return {
    route: 'original0532 cooperative Node20 --no-build +set vid_ref soft +map demo1', evidence,
    sites: {
      regionOverride: region,
      mediaName: inactive('registered quake2_demo; no imported media analysis/mount request'),
      gpuBackend: inactive('Quake II ref_soft; no GPU stream executor request'),
      Win16JSON: inactive('PE game; no --trace-win16 ordinal-name diagnostics'),
      watxRead: inactive('--no-build with retained --wasm'),
      watxCompile: inactive('--no-build with retained --wasm'),
      regionLayoutWatx: inactive('prebuilt runtime does not compute a compiler region layout'),
      browserURL: inactive('Node cooperative route; browser Drakan observer import is not entered'),
    },
  };
}

function createResolution({ sources, pins, manifest, manifestPin, root = '/quake2-original', environment = {} }) {
  if (!(sources instanceof Map) || !(pins instanceof Map)) throw Error('AUTHENTICATED_MAP_REQUIRED');
  if (!/^[a-f0-9]{64}$/.test(manifestPin || '') || manifestDigest(manifest) !== manifestPin)
    throw Error('MANIFEST_AUTHENTICATION');
  // Snapshot policy and pins, but retain the actual supplied byte Map. Changes
  // must be detected even on cache hits, after a swallowed original catch, or
  // between the selector returning and the next import.
  const policy = JSON.parse(JSON.stringify(manifest));
  const expected = new Map(pins), cache = new Map(), imported = [], resolutions = [];
  root = path.resolve(root);
  let fatal;
  function fail(message) { fatal ||= Error(message); throw fatal; }
  function canonical(file) {
    if (typeof file !== 'string' || file.includes('\\') || file.includes('\0')) fail('AMBIGUOUS_IDENTITY');
    const relative = file.startsWith('/') ? path.relative(root, file) : file;
    if (!relative || relative.startsWith('../') || path.normalize(relative) !== relative)
      fail('OUTSIDE_OR_AMBIGUOUS_IDENTITY ' + file);
    return relative;
  }
  if (!policy?.sites || Object.keys(policy.sites).sort().join() !== Object.keys(PARENTS).sort().join())
    fail('EIGHT_EXPLICIT_SITES_REQUIRED');
  for (const [site, parent] of Object.entries(PARENTS)) {
    const entry = policy.sites[site];
    if (!['selected', 'inactive', 'unknown'].includes(entry.state) || !entry.reason || !Array.isArray(entry.bindings))
      fail('INVALID_SITE ' + site);
    if (entry.state === 'selected' ? !entry.bindings.length : entry.bindings.length)
      fail('INVALID_SITE_BINDINGS ' + site);
    if (!expected.has(parent)) fail('UNAUTHENTICATED_SELECTOR ' + parent);
    const requests = new Set();
    for (const binding of entry.bindings) {
      if (typeof binding.request !== 'string' || requests.has(binding.request)) fail('AMBIGUOUS_BINDING ' + site);
      requests.add(binding.request);
      binding.target = canonical(binding.target);
      if (!expected.has(binding.target)) fail('MISSING_SELECTED_PIN ' + binding.target);
    }
  }
  function check() {
    if (fatal) throw fatal;
    if (manifestDigest(manifest) !== manifestPin) fail('MANIFEST_DRIFT');
    for (const [file, hash] of expected) {
      const bytes = sources.get(file);
      if (!Buffer.isBuffer(bytes)) fail('MISSING_AUTHENTICATED_BYTES ' + file);
      if (sha256(bytes) !== hash) fail('AUTHENTICATED_BYTES_DRIFT ' + file);
    }
  }
  function bytes(file) { check(); file = canonical(file); if (!expected.has(file)) fail('UNAUTHENTICATED_READ ' + file); return sources.get(file); }
  const safeFs = Object.freeze({
    readFileSync(file, encoding) { const b = bytes(file); return encoding ? b.toString(typeof encoding === 'string' ? encoding : encoding.encoding) : Buffer.from(b); },
    existsSync(file) { check(); return expected.has(canonical(file)); },
    realpathSync(file) { bytes(file); return path.join(root, canonical(file)); },
    readdirSync(dir) {
      check(); const prefix = canonical(dir) + '/';
      return [...new Set([...expected.keys()].filter(f => f.startsWith(prefix)).map(f => f.slice(prefix.length).split('/')[0]))];
    },
  });
  const builtins = Object.freeze({ fs: safeFs, path, crypto, vm });
  function builtin(name) {
    const key = name.replace(/^node:/, '');
    if (!Object.hasOwn(builtins, key)) fail('UNAUTHENTICATED_EXTERNAL ' + name);
    check(); return builtins[key];
  }
  function resolve(parent, request) {
    check();
    if (!request.startsWith('.') && !request.startsWith('/')) fail('UNAUTHENTICATED_EXTERNAL ' + request);
    const base = canonical(request.startsWith('/') ? request : path.join(path.dirname(parent), request));
    const candidates = [base, base + '.js', base + '.cjs', base + '.json', base + '/index.js'].filter(f => expected.has(f));
    if (candidates.length !== 1) fail((candidates.length ? 'AMBIGUOUS_IMPORT ' : 'MISSING_AUTHENTICATED_IMPORT ') + request);
    return candidates[0];
  }
  const context = vm.createContext({ Buffer, console, TextEncoder, TextDecoder,
    Uint8Array, Float32Array, Float64Array, ArrayBuffer, SharedArrayBuffer, DataView,
    setTimeout, clearTimeout, setImmediate, URL,
    process: Object.freeze({ env: Object.freeze({ ...environment }), versions: Object.freeze({ node: '20.20.2' }), stderr: { write() {} } }),
  });
  context.self = context;
  async function browserImport(request) {
    const target = select('browserURL', request);
    vm.runInContext(bytes(target).toString(), context, { filename: target });
    check(); return Object.freeze({});
  }
  function load(file) {
    check(); file = canonical(file); const b = bytes(file);
    if (file === PARENTS.regionOverride && policy.sites.regionOverride.state === 'unknown') fail('UNKNOWN_SITE regionOverride');
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} }; cache.set(file, module); imported.push(file);
    const req = request => {
      if (Object.hasOwn(builtins, request.replace(/^node:/, ''))) return builtin(request);
      return load(resolve(file, request));
    };
    try {
      if (file.endsWith('.json')) module.exports = JSON.parse(b);
      else {
        const source = bindComputedImports(file, b.toString());
        const fn = vm.runInContext('(function(exports,require,module,__filename,__dirname,__computed,__browserImport){\n' + source + '\n})', context, { filename: file });
        fn(module.exports, req, module, path.join(root, file), path.join(root, path.dirname(file)), siteRequire, browserImport);
      }
      check(); return module.exports;
    } catch (e) { cache.delete(file); if (fatal) throw fatal; throw e; }
  }
  function select(site, request) {
    check(); const entry = policy.sites[site];
    if (!entry) fail('UNKNOWN_SITE ' + site);
    if (entry.state !== 'selected') fail(entry.state.toUpperCase() + '_SITE ' + site);
    const matches = entry.bindings.filter(b => b.request === request);
    if (matches.length !== 1) fail('UNMANIFESTED_SELECTION ' + site + ' ' + request);
    const target = matches[0].target;
    // Extensionless selected requests must also be unambiguous in retained pins.
    let resolved;
    if (site === 'browserURL') {
      let url;
      try { url = new URL(request); } catch { fail('AMBIGUOUS_BROWSER_URL'); }
      if (!['https:', 'http:'].includes(url.protocol) || url.href !== request || url.username || url.password || url.hash)
        fail('AMBIGUOUS_BROWSER_URL');
      resolved = target; // exact URL-to-retained-identity binding; never fetch
    } else resolved = resolve(PARENTS[site], request);
    if (resolved !== target) fail('SELECTED_IDENTITY_MISMATCH ' + site);
    resolutions.push({ site, request, target });
    return target;
  }
  function siteRequire(site) {
    return request => {
      const key = request.replace(/^node:/, '');
      if (Object.hasOwn(builtins, key)) return builtin(request);
      return load(select(site, request));
    };
  }
  // An original selector may catch require failures (media and Win16 do).
  // Always join it through exercise(), which rethrows the sticky boundary error.
  async function exercise(operation) { check(); try { return await operation(); } finally { check(); } }
  check();
  return Object.freeze({ check, bytes, load, select, siteRequire, browserImport, exercise,
    manifest: () => JSON.parse(JSON.stringify(policy)), imported, resolutions });
}

module.exports = { PARENTS, sha256, manifestDigest, originalRouteManifest, createResolution, nodes, bindComputedImports };
