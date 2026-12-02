#!/usr/bin/env node
'use strict';

// Bounded recovery: recorded ZIPs only, no installers, subprocesses or webpage
// discovery. SHA-1-only historical records remain labelled SHA-1-only; the
// computed SHA-256 receipt is never promoted into a recorded provenance pin.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const http = require('node:http');
const https = require('node:https');
const ROOT = path.resolve(__dirname, '..');
const LIMIT = 256 * 1024 * 1024;
const RECIPES = Object.freeze({
  cave_story: { candidate: 'cave-story', fileRoot: 'doukutsu' },
  elasto_mania: { candidate: 'elasto-mania', fileRoot: 'Elma' },
});
// Manual recovery record, deliberately NOT a fetch/extraction recipe. Package
// SHA-1 is from Archive's original-file metadata, not a computed SHA-256 pin.
const CLAW = {
  destination: 'test/binaries/candidates/captain-claw-demo',
  sourcePage: 'https://archive.org/details/CaptainClaw',
  package: {
    url: 'https://archive.org/download/CaptainClaw/claw_demo.exe',
    metadata: 'https://archive.org/metadata/CaptainClaw',
    source: 'original', format: 'Windows Executable',
    size: 11275313, sha1: '140c8526420de9b7f4d60f8d000f27dd7258964f',
  },
  payloads: [
    { name: 'clawdemo.exe', size: 1227776, sha256: '16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376' },
    { name: 'clawdemo.rez', size: 16414408, sha256: '7e9da15bfbeca783f638e2162d2f1184046d6ef0d9c2546f811f3c65089af97c' },
    { name: 'mss32.dll', size: 159232, sha256: 'cc7e8d381b21049175ff25f2f628347718df7c8070661dfb31ec4c71fc47ab85' },
  ],
};

function fail(message) { throw new Error(message); }
function safeRelative(value) {
  if (typeof value !== 'string' || !value || value.includes('\\') ||
      /[\x00-\x1f:]/.test(value) || value.startsWith('/') ||
      value.split('/').some(p => !p || p === '.' || p === '..' || /[. ]$/.test(p) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p))) {
    fail(`unsafe relative path: ${JSON.stringify(value)}`);
  }
  return value;
}
function stat(file) { return fs.lstatSync(file, { throwIfNoEntry: false }); }
function inside(root, relative) { return path.join(root, safeRelative(relative)); }
function noLinks(root, relative) {
  let current = path.resolve(root);
  if (stat(current)?.isSymbolicLink()) fail(`symlink root: ${current}`);
  for (const part of safeRelative(relative).split('/')) {
    current = path.join(current, part);
    if (stat(current)?.isSymbolicLink()) fail(`symlink path: ${current}`);
  }
  return current;
}
function digest(bytes, algorithm) { return crypto.createHash(algorithm).update(bytes).digest('hex'); }
function physical(relative) {
  // The documented binaries alias may be absent after a Boat restore. Resolve
  // that known alias lexically, without creating it or following arbitrary links.
  return relative.startsWith('binaries/') ? `test/${relative}` : relative;
}
function localFile(root, relative, size) {
  const file = noLinks(root, physical(relative));
  const info = stat(file);
  return !!info?.isFile() && (size === undefined ? info.size > 0 : size === info.size);
}
function loadInputs(root = ROOT) {
  // apps.js is the inspected, pure-JS registry; no host, compiler or guest imports.
  const { APPS } = require(path.join(root, 'lib/apps.js'));
  return {
    root, apps: APPS,
    manifest: JSON.parse(fs.readFileSync(path.join(root, 'test/candidate-corpus/manifest.json'), 'utf8')),
    sources: fs.readFileSync(path.join(root, 'test/binaries/SOURCES.md'), 'utf8'),
    originalSources: fs.readFileSync(path.join(root, 'sources.md'), 'utf8'),
  };
}
function pinnedLocal(root, relative, pin, algorithm) {
  const filename = noLinks(root, relative), info = stat(filename);
  if (!info) return 'absent';
  if (!info.isFile() || info.size !== pin.size) return 'invalid';
  const hash = crypto.createHash(algorithm), buffer = Buffer.alloc(65536);
  const fd = fs.openSync(filename, 'r');
  try {
    let total = 0, count;
    while ((count = fs.readSync(fd, buffer, 0, Math.min(buffer.length, pin.size + 1 - total), null))) {
      total += count; hash.update(buffer.subarray(0, count));
      if (total > pin.size) return 'invalid';
    }
    return total === pin.size && hash.digest('hex') === pin[algorithm] ? 'verified' : 'invalid';
  } finally { fs.closeSync(fd); }
}
function clawPlan(inputs, candidate, result) {
  const { root, apps, sources, originalSources = '' } = inputs;
  const app = apps.captain_claw_demo, destination = CLAW.destination;
  const target = name => `${destination}/installed/${name}`;
  const file = (app.files || []).find(f => f.url === target('clawdemo.rez'));
  // Keep the manual-only registration and authentic original installation
  // anchors authoritative. Never silently accept a replacement/repack mapping.
  if (candidate?.id !== 'captain-claw-demo' || candidate.sourcePage !== CLAW.sourcePage ||
      candidate.packages?.length !== 0 || !candidate.localOnly ||
      candidate.browser?.exe !== 'installed/clawdemo.exe' ||
      candidate.browser?.fileRoot !== 'installed' ||
      candidate.executables?.length !== 1 || candidate.executables[0] !== 'installed/clawdemo.exe' ||
      candidate.cli?.dlls?.length !== 1 || candidate.cli.dlls[0] !== 'installed/mss32.dll' ||
      (candidate.fixture || candidate.id) !== 'captain-claw-demo' ||
      inputs.manifest.assetRoot !== 'test/binaries/candidates' ||
      app.exe !== target('clawdemo.exe') || app.dlls?.length !== 1 || app.dlls[0] !== target('mss32.dll') ||
      app.localFileManifest || app.files?.length !== 1 ||
      file?.size !== CLAW.payloads[1].size ||
      !sources.includes('test/candidate-corpus/manifest.json') ||
      !originalSources.includes(CLAW.sourcePage) || !originalSources.includes('11,275,313') ||
      !CLAW.payloads.every(p => originalSources.includes(p.sha256) && originalSources.includes(p.name))) {
    result.status = 'missing-provenance';
    result.local.complete = false;
    result.reason = 'Claw manual recovery requires its original source/install pins and exact registered EXE, REZ and native DLL destinations; no acquisition or extraction authorized.';
    return result;
  }
  const payloads = CLAW.payloads.map(p => ({ ...p, destination: target(p.name), localState: pinnedLocal(root, target(p.name), p, 'sha256') }));
  const packagePath = `${destination}/claw_demo.exe`;
  result.recovery = {
    kind: 'manual-installed-payload-sync', automaticExtraction: false,
    historicalAcquisition: 'original-package-and-installer-produced-payload-recorded',
    originalArchive: { record: CLAW.package.metadata, source: CLAW.package.source,
      meaning: 'Original distribution package; not a pin for the installed payloads and not a supported extraction recipe.' },
    records: ['sources.md (2026-08-23 Captain Claw demo gameplay)', 'docs/re-notes/captain-claw-demo.md', 'test/candidate-corpus/manifest.json'],
    package: { ...CLAW.package, recordedSHA256: null, destination: packagePath, localState: pinnedLocal(root, packagePath, CLAW.package, 'sha1') },
    payloads,
    steps: [
      'Sync the three unchanged original installed payloads from a retained installation to the exact destinations listed; preserve existing partial sync files and verify every size and SHA-256 before use.',
      'If only claw_demo.exe survives, retain it and verify its recorded size/SHA-1. InstallShield self-extraction -> Win16 bootstrap -> 32-bit setup engine -> C:\\GAMES\\CLAWDEMO is required; this tool cannot extract that format and never runs installers.',
      'If neither installed payloads nor package survives locally, recover the recorded original package from the listed URL or a retained copy; package acquisition alone does not restore gameplay. Arrange original installed-file sync separately.',
      'Recheck with node tools/fetch-fixture.js captain_claw_demo --plan after sync. No repack, substitute DLL, guest patch or host-extracted replacement is an accepted recovery.',
    ],
  };
  result.local = { complete: payloads.every(p => p.localState === 'verified'), verification: 'recorded-size-and-sha256-all-three-payloads', missingManifest: false,
    missing: payloads.filter(p => p.localState === 'absent').map(p => p.destination), invalid: payloads.filter(p => p.localState === 'invalid').map(p => p.destination) };
  result.status = result.local.complete ? 'local-complete' : stat(noLinks(root, `${destination}/installed`)) ? 'local-partial-sync' : 'unsupported';
  result.reason = result.local.complete ? 'All original installed payload pins verified; no recovery needed.' :
    'Original acquisition is recorded, not never-acquired. Installed files are absent or invalid; preserve partial sync. Package acquisition and unsupported InstallShield extraction are separate prerequisites; sync original installed payloads using recovery.steps.';
  return result;
}
function plan(appId, inputs) {
  const { root, apps, manifest, sources } = inputs;
  const app = apps[appId];
  if (!app) fail(`unknown registered appId: ${appId}`);
  const exe = physical(safeRelative(app.exe));
  const required = [{ url: exe }];
  for (const item of app.files || []) required.push(typeof item === 'string' ? { url: item } : item);
  let manifestMissing = false;
  if (app.localFileManifest) {
    const relative = physical(safeRelative(app.localFileManifest));
    const filename = noLinks(root, relative);
    if (!stat(filename)) manifestMissing = true;
    else {
      const local = JSON.parse(fs.readFileSync(filename, 'utf8'));
      if (local.schemaVersion !== 1 || !Array.isArray(local.files)) fail('invalid local file manifest');
      for (const item of local.files) {
        const url = typeof item === 'string' ? item : item.url;
        required.push({ ...(typeof item === 'object' ? item : {}), url: path.posix.dirname(relative) + '/' + safeRelative(url) });
      }
    }
  }
  const missing = required.filter(item => !localFile(root, item.url, item.size)).map(item => item.url);
  const candidates = manifest.candidates || [];
  const spec = RECIPES[appId];
  const candidate = candidates.find(c => c.id === spec?.candidate) || candidates.find(c => {
    const prefix = `${manifest.assetRoot}/${c.fixture || c.id}/`;
    return exe.startsWith(prefix);
  });
  const result = {
    appId, status: 'unsupported', local: { complete: !manifestMissing && missing.length === 0, verification: 'presence-and-recorded-sizes-only', missingManifest: manifestMissing, missing },
    provenance: { record: 'test/candidate-corpus/manifest.json', sourcesRecord: 'test/binaries/SOURCES.md', sourcePage: candidate?.sourcePage || null },
    reason: null, recipe: null,
  };
  if (appId === 'captain_claw_demo') return clawPlan(inputs, candidate, result);
  if (result.local.complete) { result.status = 'local-complete'; return result; }
  if (!candidate) { result.status = 'missing-provenance'; result.reason = 'No candidate package mapping for registered paths; SOURCES.md may require a manual recipe.'; return result; }
  if (!candidate.sourcePage || !/^https:\/\//.test(candidate.sourcePage) || !sources.includes('test/candidate-corpus/manifest.json')) {
    result.status = 'missing-provenance'; result.reason = 'Missing authentic recorded sourcePage or SOURCES.md manifest authority.'; return result;
  }
  const packages = candidate.packages || [];
  const pins = packages.map(p => Object.fromEntries(['sha256', 'sha1'].filter(a => new RegExp(`^[a-f0-9]{${a === 'sha256' ? 64 : 40}}$`, 'i').test(p[a] || '')).map(a => [a, p[a].toLowerCase()])));
  if (!packages.length || pins.some(p => !Object.keys(p).length) || packages.some(p => !/^https:\/\//.test(p.url || ''))) {
    result.status = 'missing-provenance'; result.reason = 'Never acquired or missing recorded exact package URL/hash; sourcePage alone is not a download recipe.'; return result;
  }
  if (!spec || packages.length !== 1 || packages[0].type !== 'archive' || !/\.zip$/i.test(new URL(packages[0].url).pathname) ||
      candidate.postExtract?.length || packages[0].into || packages[0].destination) {
    result.reason = 'Recorded package exists, but no supported direct ZIP-to-registered-path recipe; installer/SFX and postExtract are never executed.'; return result;
  }
  const destination = `${safeRelative(manifest.assetRoot)}/${safeRelative(candidate.fixture || candidate.id)}`;
  if (!exe.startsWith(destination + '/') || app.localFileManifest !== destination + '/.wine-assembly-browser.json') fail('recipe does not match registered paths');
  result.recipe = { candidate: candidate.id, destination, fileRoot: spec.fileRoot, exe: exe.slice(destination.length + 1), url: packages[0].url, hashes: pins[0], size: packages[0].size || null, format: 'zip' };
  result.provenance.recordedSHA256 = pins[0].sha256 || null;
  result.status = 'files-not-local-known-recipe';
  if (stat(noLinks(root, destination))) {
    result.status = 'local-partial-sync';
    result.reason = 'Fixture directory already exists but is incomplete; preserve laptop sync and do not download or merge. Recheck after sync or recover manually.';
  }
  return result;
}

// Validate the full central directory and every local header before returning
// any bytes for publication. Only ordinary stored/deflated ZIP entries qualify.
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function unzip(bytes, limit = LIMIT) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 22 || bytes.length > limit) fail('ZIP size limit/invalid archive');
  let end = bytes.length - 22;
  while (end >= Math.max(0, bytes.length - 65557) && bytes.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < Math.max(0, bytes.length - 65557)) fail('ZIP end record missing (SFX/installer unsupported)');
  if (end + 22 + bytes.readUInt16LE(end + 20) !== bytes.length) fail('ZIP trailing data');
  const count = bytes.readUInt16LE(end + 10), start = bytes.readUInt32LE(end + 16);
  if (bytes.readUInt16LE(end + 4) || bytes.readUInt16LE(end + 6) || bytes.readUInt16LE(end + 8) !== count || count === 65535 || count > 10000 || start + bytes.readUInt32LE(end + 12) !== end) fail('ZIP multidisk/ZIP64/directory limits unsupported');
  const output = new Map(), names = new Set(), ranges = [];
  let cursor = start, total = 0;
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > end || bytes.readUInt32LE(cursor) !== 0x02014b50) fail('invalid ZIP directory');
    const flags = bytes.readUInt16LE(cursor + 8), method = bytes.readUInt16LE(cursor + 10);
    const crc = bytes.readUInt32LE(cursor + 16), compressed = bytes.readUInt32LE(cursor + 20), size = bytes.readUInt32LE(cursor + 24);
    const len = bytes.readUInt16LE(cursor + 28), extra = bytes.readUInt16LE(cursor + 30), comment = bytes.readUInt16LE(cursor + 32);
    const attrs = bytes.readUInt32LE(cursor + 38), offset = bytes.readUInt32LE(cursor + 42);
    if (cursor + 46 + len + extra + comment > end || bytes.readUInt16LE(cursor + 34)) fail('invalid ZIP directory lengths/disk');
    const raw = bytes.subarray(cursor + 46, cursor + 46 + len);
    // Non-ASCII names without UTF-8 need a recorded encoding recipe, not a guess.
    if (!(flags & 0x800) && raw.some(b => b > 127)) fail('ZIP filename encoding unsupported');
    const name = new TextDecoder('utf-8', { fatal: true }).decode(raw);
    const directory = name.endsWith('/');
    const relative = safeRelative(directory ? name.slice(0, -1) : name);
    const key = relative.toLowerCase();
    if (names.has(key)) fail(`duplicate ZIP path: ${relative}`);
    names.add(key);
    const mode = (attrs >>> 16) & 0xf000;
    if (mode && mode !== (directory ? 0x4000 : 0x8000)) fail(`ZIP symlink/special file: ${relative}`);
    if (flags & ~(method === 8 ? 0x80e : 0x808) || ![0, 8].includes(method)) fail('ZIP encryption/flags/compression unsupported');
    if (offset + 30 > start || bytes.readUInt32LE(offset) !== 0x04034b50) fail('invalid ZIP local header');
    const localLen = bytes.readUInt16LE(offset + 26), localExtra = bytes.readUInt16LE(offset + 28);
    const dataStart = offset + 30 + localLen + localExtra, dataEnd = dataStart + compressed;
    if (dataEnd > start || bytes.readUInt16LE(offset + 6) !== flags || bytes.readUInt16LE(offset + 8) !== method || !bytes.subarray(offset + 30, offset + 30 + localLen).equals(raw)) fail('ZIP local/central mismatch');
    if (!(flags & 8) && (bytes.readUInt32LE(offset + 14) !== crc || bytes.readUInt32LE(offset + 18) !== compressed || bytes.readUInt32LE(offset + 22) !== size)) fail('ZIP local sizes/CRC mismatch');
    ranges.push([offset, dataEnd]);
    total += size;
    if (total > limit || size > limit || (directory && size)) fail('ZIP expansion limit');
    const packed = bytes.subarray(dataStart, dataEnd);
    const data = method === 0 ? packed : zlib.inflateRawSync(packed, { maxOutputLength: Math.max(1, size) });
    if (data.length !== size || crc32(data) !== crc) fail('ZIP size/CRC mismatch');
    if (!directory) output.set(relative, data);
    cursor += 46 + len + extra + comment;
  }
  if (cursor !== end || !output.size) fail('ZIP directory size/empty archive');
  ranges.sort((a, b) => a[0] - b[0]);
  if (ranges[0]?.[0] !== 0 || ranges.some((r, i) => i && r[0] < ranges[i - 1][1])) fail('ZIP overlapping entries or SFX prefix');
  const fileNames = new Set([...output.keys()].map(name => name.toLowerCase()));
  for (const name of fileNames) {
    const parts = name.split('/');
    while (parts.length > 1) { parts.pop(); if (fileNames.has(parts.join('/'))) fail('ZIP file/directory collision'); }
  }
  return output;
}

function download(url, { limit = LIMIT, timeoutMs = 30000 } = {}) {
  // One fixed deadline includes redirects/body; byte limits bound memory/disk.
  return new Promise((resolve, reject) => {
    let active;
    const timer = setTimeout(() => { active?.destroy(); reject(new Error('download deadline exceeded')); }, timeoutMs);
    const finish = (error, bytes) => { clearTimeout(timer); error ? reject(error) : resolve(bytes); };
    function get(address, left) {
      const target = new URL(address);
      if (!['https:', 'http:'].includes(target.protocol) || target.username || target.password) return finish(new Error('unsupported download URL'));
      active = (target.protocol === 'https:' ? https : http).get(target, response => {
        if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
          response.resume();
          if (!left || !response.headers.location) return finish(new Error('download redirect limit/location'));
          const next = new URL(response.headers.location, target);
          if (target.protocol === 'https:' && next.protocol !== 'https:') return finish(new Error('HTTPS downgrade refused'));
          return get(next.href, left - 1);
        }
        if (response.statusCode !== 200) { response.resume(); return finish(new Error(`HTTP ${response.statusCode}`)); }
        let length = 0;
        const chunks = [];
        response.on('data', chunk => {
          length += chunk.length;
          if (length > limit) { response.destroy(); return finish(new Error('download byte limit exceeded')); }
          chunks.push(chunk);
        });
        response.on('end', () => finish(null, Buffer.concat(chunks)));
        response.on('error', error => finish(error));
      });
      active.on('error', error => finish(error));
    }
    get(url, 5);
  });
}

async function fetchFixture(appId, inputs, options = {}) {
  const first = plan(appId, inputs);
  if (options.planOnly || first.status !== 'files-not-local-known-recipe') return first;
  const { root } = inputs, recipe = first.recipe;
  const destination = noLinks(root, recipe.destination);
  const parent = path.dirname(destination);
  // Parent must already exist; do not touch media ancestors during planning.
  if (!stat(parent)?.isDirectory()) fail(`missing fixture parent: ${parent}`);
  const lock = path.join(parent, `.${recipe.candidate}.fetch-lock`);
  try { fs.mkdirSync(lock); } catch (error) { if (error.code === 'EEXIST') return { ...first, status: 'fetch-in-progress', reason: `Existing lock ${lock}; no download. Inspect stale locks manually.` }; throw error; }
  let stage;
  try {
    const current = plan(appId, inputs);
    if (current.status !== 'files-not-local-known-recipe') return current;
    stage = fs.mkdtempSync(path.join(parent, `.${recipe.candidate}.fetch-`));
    const archive = await (options.transport || download)(recipe.url);
    if (!Buffer.isBuffer(archive) || archive.length > LIMIT) fail('download byte limit exceeded');
    if (recipe.size !== null && recipe.size !== archive.length) fail('recorded archive size mismatch');
    for (const [algorithm, expected] of Object.entries(recipe.hashes)) {
      if (digest(archive, algorithm) !== expected) fail(`recorded archive ${algorithm} mismatch; nothing extracted`);
    }
    const sha256 = digest(archive, 'sha256');
    const entries = unzip(archive);
    if (!entries.has(recipe.exe)) fail(`ZIP missing registered executable: ${recipe.exe}`);
    const files = [];
    for (const [relative, data] of entries) {
      if (relative.startsWith('.') || !relative.startsWith(recipe.fileRoot + '/')) fail(`ZIP outside recorded fileRoot: ${relative}`);
      const filename = inside(stage, relative);
      fs.mkdirSync(path.dirname(filename), { recursive: true });
      fs.writeFileSync(filename, data, { flag: 'wx', mode: 0o600 });
      if (relative !== recipe.exe) files.push({ url: relative, vfsPath: 'c:\\' + relative.slice(recipe.fileRoot.length + 1).replaceAll('/', '\\'), size: data.length });
    }
    fs.writeFileSync(path.join(stage, '.wine-assembly-browser.json'), JSON.stringify({ schemaVersion: 1, files }, null, 2) + '\n', { flag: 'wx' });
    // Recheck after network/validation. Never merge with a laptop sync directory.
    if (stat(noLinks(root, recipe.destination))) return { ...plan(appId, inputs), reason: 'Fixture appeared during download; discarded owned stage, preserved sync.' };
    // mkdir is no-replace. Publish with exclusive hard links; never rename over
    // a foreign file. If a sync starts mid-publication, conflicts fail closed.
    fs.mkdirSync(destination);
    for (const relative of [...entries.keys(), '.wine-assembly-browser.json']) {
      const target = noLinks(root, recipe.destination + '/' + relative);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      noLinks(root, recipe.destination + '/' + relative);
      fs.linkSync(inside(stage, relative), target);
    }
    return { ...plan(appId, inputs), status: 'fetched', archive: { url: recipe.url, bytes: archive.length, sha256, verifiedRecordedHashes: recipe.hashes }, publishedFiles: entries.size };
  } finally {
    if (stage) fs.rmSync(stage, { recursive: true, force: true });
    fs.rmdirSync(lock);
  }
}

async function main(argv) {
  if (argv.length === 1 && ['--help', '-h'].includes(argv[0])) {
    console.log('usage: node tools/fetch-fixture.js <appId> [--plan|--status]\nDefault: fetch supported recorded ZIP when absent. Existing partial fixture directories are preserved for sync.\nSupported direct ZIP recipes: cave_story, elasto_mania. captain_claw_demo: manual original installed-payload sync only; package SHA-1 and installed SHA-256 pins are reported separately, never downloaded or extracted. Other recorded packages report precise unsupported/missing provenance.');
    return;
  }
  if (!argv[0] || argv[0].startsWith('-') || argv.length > 2 || (argv[1] && !['--plan', '--status'].includes(argv[1]))) fail('usage: node tools/fetch-fixture.js <appId> [--plan|--status]');
  const result = await fetchFixture(argv[0], loadInputs(), { planOnly: argv.length === 2 });
  console.log(JSON.stringify(result, null, 2));
  if (!['local-complete', 'fetched', 'files-not-local-known-recipe'].includes(result.status)) process.exitCode = 2;
}
module.exports = { plan, loadInputs, fetchFixture, unzip, crc32, digest, download, RECIPES };
if (require.main === module) main(process.argv.slice(2)).catch(error => { console.error(JSON.stringify({ status: 'error', reason: error.message })); process.exitCode = 1; });
