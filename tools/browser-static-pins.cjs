'use strict';

const assert = require('node:assert/strict');
const cp = require('node:child_process');
const vm = require('node:vm');
const {hash, createPinnedReader} = require('./browser-pinned-media.cjs');

function canonical(p) {
  assert(typeof p === 'string' && p && !/[\\\0?#]/.test(p) && !p.startsWith('/') &&
    p.split('/').every(s => s && s !== '.' && s !== '..'), 'noncanonical static path: ' + p);
  return p;
}

// Only Git objects at this exact commit are consulted. No worktree fallback,
// game/media enumeration, network fetch, or arbitrary filesystem serving.
function enumerateStaticPins({repository, commit}) {
  assert.match(commit, /^[a-f0-9]{40}$/);
  const git = (...args) => cp.execFileSync('git', args, {cwd: repository, maxBuffer: 24e6,
    stdio: ['ignore', 'pipe', 'pipe']});
  assert.equal(git('rev-parse', commit + '^{commit}').toString().trim(), commit);
  const read = p => git('show', commit + ':' + canonical(p));
  const paths = new Map();
  const add = (p, role) => { canonical(p); if (!paths.has(p)) paths.set(p, role); };
  add('index.html', 'frontend'); add('host.js', 'frontend');
  const html = read('index.html').toString();
  // The actual parser-blocking entry list also contains shared transforms
  // outside lib/, including a browser-compatible .cjs module. Authorize only
  // the named Git objects, never the tools directory or worktree discoveries.
  const declaration = html.match(/const WINE_RUNTIME_SCRIPTS = Object\.freeze\((\[[\s\S]*?\])\);/);
  assert(declaration, 'canonical runtime script declaration missing');
  const scripts = vm.runInNewContext(declaration[1], Object.create(null), {timeout: 1000});
  assert(Array.isArray(scripts) && scripts.length > 0, 'canonical runtime scripts missing');
  for (const p of scripts) {
    canonical(p);
    assert(/\.(?:js|cjs)$/.test(p), 'non-script runtime declaration: ' + p);
    add(p, 'frontend');
  }
  for (const m of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g)) {
    // Deployment-only, intentionally absent locally (the page uses "dev").
    // In particular, never serve an ignored physical build-info.js.
    if (m[1] !== 'build-info.js') add(m[1], 'frontend');
  }
  // Page metadata is a real local request graph, unlike remote canonical/OG
  // URLs and optional catalog images. Follow only explicit link declarations
  // and the icon members of the declared manifest.
  for (const m of html.matchAll(/<link\b[^>]*>/g)) {
    const rel = /\brel=["']([^"']+)["']/.exec(m[0])?.[1];
    const href = /\bhref=["']([^"']+)["']/.exec(m[0])?.[1];
    if (!['manifest', 'icon', 'apple-touch-icon', 'stylesheet'].includes(rel)) continue;
    add(href, 'frontend-metadata');
    if (rel === 'manifest') {
      const manifest = JSON.parse(read(href));
      for (const icon of manifest.icons || []) add(icon.src, 'frontend-metadata');
    }
  }
  // Conditional first-visit isolation is also declared by the canonical page.
  if (/new URL\(['"]sw-coi\.js['"]/.test(html)) add('sw-coi.js', 'frontend');
  // Follow literal local declarations from the canonical boot list and its
  // modules, including Worker importScripts lists. No directory-wide grant.
  // host.init fetches the API table for ordinal resolution even when using a
  // precompiled module. This one data object is not a grant to serve src/.
  const tracked = new Set(git('ls-tree', '-r', '--name-only', commit, '--',
    'lib', 'tools/wasm-replay', 'src/api_table.json').toString().trim().split('\n'));
  for (const m of html.matchAll(/["'](lib\/[a-zA-Z0-9_./-]+\.(?:js|json|css))["']/g)) {
    assert(tracked.has(m[1]), 'missing tracked frontend declaration: ' + m[1]);
    add(m[1], 'frontend');
  }
  const scan = (source, base) => {
    for (const m of source.matchAll(/["']((?:\.\/|lib\/)?[a-zA-Z0-9_./-]+\.(?:js|cjs|json|css))["']/g)) {
      const p = /^(?:lib|tools|src)\//.test(m[1]) ? m[1] : base + m[1].replace(/^\.\//, '');
      if (tracked.has(p)) add(p, 'frontend');
    }
  };
  scan(html, '');
  for (const [p] of paths) if (/\.(?:js|cjs)$/.test(p)) scan(read(p).toString(), p.slice(0, p.lastIndexOf('/') + 1));
  const host = read('host.js').toString();
  const bitmap = [...host.matchAll(/url:\s*['"](fonts\/[^'"]+\.fon)['"]/g)].map(m => m[1]);
  assert(bitmap.length > 0, 'canonical host bitmap declarations missing');
  for (const p of bitmap) add(p, 'guest-required-font');
  for (const m of html.matchAll(/url\(["']?(fonts\/[^"')\s]+)["']?\)/g)) add(m[1], 'frontend-font');
  add('fonts/substitutions.json', 'font-manifest');
  // Evaluate only the immutable, dependency-free canonical declaration module,
  // in an isolated context without require, process, or filesystem access.
  const context = {module: {exports: {}}};
  vm.runInNewContext(read('lib/font-substitutions.js').toString(), context, {timeout: 1000});
  const fonts = context.module.exports;
  assert.deepEqual(Array.from(fonts.BUNDLED_BITMAP_FONTS, f => 'fonts/' + f).sort(), bitmap.slice().sort(),
    'host and canonical bitmap declaration disagree');
  const substitutions = JSON.parse(read('fonts/substitutions.json'));
  for (const mount of fonts.fontMounts(substitutions, {subset: true})) add('fonts/' + mount.file, 'guest-substitute-font');
  const files = [...paths].sort(([a], [b]) => a.localeCompare(b)).map(([p, role]) => {
    let bytes;
    try { bytes = read(p); } catch { throw Error('missing tracked static asset at ' + commit + ': ' + p); }
    return {path: p, bytes: bytes.length, sha256: hash(bytes), role};
  });
  return {commit, files};
}

// Authenticate the caller's entire inventory before constructing a launch.
// Re-enumeration detects omitted required paths, incomplete or stale pins, and
// unexpected paths. The returned shared reader retains its per-read checks.
function createStaticPinnedReader(options) {
  const {inventory, commit} = options;
  assert.equal(inventory.commit, commit, 'stale static inventory commit');
  const expected = enumerateStaticPins(options);
  const supplied = new Map();
  for (const row of inventory.files) {
    canonical(row.path);
    assert(!supplied.has(row.path), 'duplicate static pin: ' + row.path);
    supplied.set(row.path, row);
  }
  for (const row of expected.files) {
    const pin = supplied.get(row.path);
    assert(pin, 'missing required static asset: ' + row.path);
    assert.equal(pin.bytes, row.bytes, 'static pinned length: ' + row.path);
    assert.equal(pin.sha256, row.sha256, 'static pinned SHA: ' + row.path);
    supplied.delete(row.path);
  }
  assert.equal(supplied.size, 0, 'unknown static inventory paths: ' + [...supplied.keys()].join(', '));
  const read = createPinnedReader({...options, files: inventory.files});
  for (const row of expected.files) read(row.path);
  for (const row of options.media) read(row.path);
  read(options.module.path);
  return read;
}

module.exports = {enumerateStaticPins, createStaticPinnedReader};
