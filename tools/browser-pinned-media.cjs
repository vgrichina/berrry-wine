'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const assert = require('node:assert/strict');

const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function canonicalPath(value) {
  if (typeof value !== 'string' || !value || value.includes('\\') ||
      value.includes('\0') || value.startsWith('/') ||
      value.split('/').some(part => !part || part === '.' || part === '..'))
    throw Error('noncanonical pinned path');
  return value;
}

// Every authorized response has a complete pin. Disk overlays are re-read on
// every request; a changed file must never be hidden by a successful cache hit.
function createPinnedReader({root, repository = root, commit, files, media, module: wasm}) {
  assert.match(commit, /^[a-f0-9]{40}$/);
  const entries = new Map(), cache = new Map();
  function add(row, kind) {
    const p = canonicalPath(row.path);
    assert(!entries.has(p), 'duplicate pinned path: ' + p);
    assert(Number.isSafeInteger(row.bytes) && row.bytes >= 0, 'missing pinned length: ' + p);
    assert.match(row.sha256, /^[a-f0-9]{64}$/, 'missing pinned SHA: ' + p);
    if (kind === 'git' && row.oid !== undefined)
      assert.match(row.oid, /^[a-f0-9]{40}$/, 'invalid pinned Git OID: ' + p);
    entries.set(p, Object.freeze({...row, kind}));
  }
  for (const row of files) add(row, 'git');
  for (const row of media) add(row, 'disk');
  add(wasm, 'module');
  const base = fs.realpathSync(root);
  const gitBase = fs.realpathSync(repository);
  const maxGitBytes = 24e6;
  function matchesGit(row, bytes) {
    return bytes.length === row.bytes && hash(bytes) === row.sha256 &&
      (row.oid === undefined || crypto.createHash('sha1')
        .update('blob ' + bytes.length + '\0').update(bytes).digest('hex') === row.oid);
  }
  function read(requestPath) {
    let p = canonicalPath(requestPath);
    if (p.startsWith('binaries/')) p = 'test/' + p;
    const row = entries.get(p);
    assert(row, 'unauthorized pinned path: ' + p);
    let bytes;
    if (row.kind === 'git') {
      if (!cache.has(p)) {
        // Published physical bytes avoid a process per source file. Missing,
        // changed or symlinked paths still come from the immutable Git view.
        let physical;
        try {
          const file = path.join(gitBase, p);
          const stat = fs.statSync(file);
          if (row.bytes <= maxGitBytes && stat.isFile() && stat.size === row.bytes &&
              fs.realpathSync(file) === file) {
            const candidate = fs.readFileSync(file);
            if (matchesGit(row, candidate)) physical = candidate;
          }
        } catch { /* The immutable fallback remains authoritative. */ }
        cache.set(p, physical || cp.execFileSync('git', ['show', commit + ':' + p],
          {cwd: repository, maxBuffer: maxGitBytes, stdio: ['ignore', 'pipe', 'ignore']}));
      }
      bytes = cache.get(p);
    } else {
      const diskPath = canonicalPath(row.file || p);
      const resolved = fs.realpathSync(path.join(base, diskPath));
      assert(resolved.startsWith(base + path.sep), 'pinned file escapes root');
      bytes = fs.readFileSync(resolved);
    }
    assert.equal(bytes.length, row.bytes, 'pinned length: ' + p);
    assert.equal(hash(bytes), row.sha256, 'pinned SHA: ' + p);
    if (row.kind === 'git' && row.oid !== undefined)
      assert.equal(crypto.createHash('sha1').update('blob ' + bytes.length + '\0')
        .update(bytes).digest('hex'), row.oid, 'pinned Git OID: ' + p);
    // Git bytes remain cached across calls and need caller isolation. Disk and
    // module reads already own a fresh buffer, which can pass to the caller.
    return row.kind === 'git' ? Buffer.from(bytes) : bytes;
  }
  return read;
}

const mime = {'.html': 'text/html', '.js': 'text/javascript', '.cjs': 'text/javascript', '.json': 'application/json',
  '.wasm': 'application/wasm', '.png': 'image/png', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2'};

// Use this exact handler for HTTP preflight and the browser. Bundle members
// keep the existing WAB1 protocol, including individual fail-closed 404 rows.
function createPinnedHandler(read, record = () => {}) {
  return (req, res) => {
    try {
      // Check before URL normalization can erase traversal segments.
      const raw = decodeURIComponent(req.url.split('?')[0]);
      const p = canonicalPath(raw.replace(/^\//, '') || 'index.html');
      let bytes, members;
      if (p === '__bundle') {
        const url = new URL(req.url, 'http://127.0.0.1');
        members = []; const parts = [];
        for (const f of url.searchParams.getAll('f').slice(0, 256)) {
          try {
            // Bundle paths are local paths, never remote URLs.
            const member = decodeURIComponent(f.split('?')[0]).replace(/^\//, '');
            const b = read(member);
            members.push({f, size: b.length}); parts.push(b);
          } catch { members.push({f, status: 404}); }
        }
        const header = Buffer.from(JSON.stringify(members)), prefix = Buffer.alloc(8);
        prefix.write('WAB1'); prefix.writeUInt32LE(header.length, 4);
        bytes = Buffer.concat([prefix, header, ...parts]);
      } else bytes = read(p);
      res.writeHead(200, {'Content-Type': mime[path.extname(p)] || 'application/octet-stream',
        'Content-Length': bytes.length, 'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp', 'Cache-Control': 'no-store'});
      res.end(bytes);
      record({kind: 'served', path: p, bytes: bytes.length, sha256: hash(bytes), members});
    } catch (error) {
      res.writeHead(404); res.end('not found');
      record({kind: '404', url: req.url, error: String(error)});
    }
  };
}

module.exports = {hash, createPinnedReader, createPinnedHandler};
