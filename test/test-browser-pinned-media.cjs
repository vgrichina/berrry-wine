'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const cp = require('node:child_process');
const {hash, createPinnedReader, createPinnedHandler} = require(
  process.argv[2] || '../tools/browser-pinned-media.cjs');

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pinned-media-test-'));
  const repository = path.resolve(__dirname, '..');
  const commit = cp.execFileSync('git', ['rev-parse', 'HEAD'], {cwd: repository, encoding: 'utf8'}).trim();
  const gitBytes = cp.execFileSync('git', ['show', commit + ':CLAUDE.md'], {cwd: repository});
  const scripts = ['tools/wasm-replay/wasm-sigs.js', 'tools/wasm-replay/observe-globals.cjs']
    .map(file => ({file, bytes: cp.execFileSync('git', ['show', commit + ':' + file], {cwd: repository})}));
  const manifestPath = 'test/binaries/demo/.wine-assembly-browser.json';
  const mediaPath = 'test/binaries/demo/game.dat';
  const manifest = Buffer.from('{"files":["game.dat"]}\n');
  const payload = Buffer.from('original game data');
  const wasm = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]);
  const pin = (p, b) => ({path: p, bytes: b.length, sha256: hash(b)});
  const put = (p, b) => {fs.mkdirSync(path.dirname(path.join(root, p)), {recursive: true}); fs.writeFileSync(path.join(root, p), b);};
  put(manifestPath, manifest); put(mediaPath, payload); put('prepared.wasm', wasm);
  const options = {root, repository, commit, files: [pin('CLAUDE.md', gitBytes), ...scripts.map(s => pin(s.file, s.bytes))],
    media: [pin(manifestPath, manifest), pin(mediaPath, payload)],
    module: {...pin('build/wine-assembly.wasm', wasm), file: 'prepared.wasm'}};
  let server;
  try {
    const records = [];
    server = http.createServer(createPinnedHandler(createPinnedReader(options), row => records.push(row)));
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    async function get(p, expectedStatus, expectedBytes) {
      const response = await fetch('http://127.0.0.1:' + server.address().port + p);
      const b = Buffer.from(await response.arrayBuffer());
      assert.equal(response.status, expectedStatus, p + ' HTTP status');
      if (expectedBytes) {
        assert.deepEqual(b, expectedBytes, p + ' bytes');
        assert.equal(Number(response.headers.get('content-length')), b.length);
        assert.equal(response.headers.get('cross-origin-embedder-policy'), 'require-corp');
        if (/\.(?:js|cjs)(?:\?|$)/.test(p)) assert.equal(response.headers.get('content-type'), 'text/javascript');
      }
      return b;
    }
    // Both calls reached the defective bytes(media) branch in the old helper.
    await get('/binaries/demo/.wine-assembly-browser.json', 200, manifest);
    await get('/binaries/demo/game.dat', 200, payload);
    await get('/CLAUDE.md', 200, gitBytes);
    for (const script of scripts) await get('/' + script.file + '?v=script-contract', 200, script.bytes);
    await get('/build/wine-assembly.wasm', 200, wasm);
    const bundle = await get('/__bundle?f=binaries/demo/game.dat&f=binaries/demo/.wine-assembly-browser.json', 200);
    assert.equal(bundle.subarray(0, 4).toString(), 'WAB1');
    const end = 8 + bundle.readUInt32LE(4);
    assert.deepEqual(JSON.parse(bundle.subarray(8, end)), [
      {f: 'binaries/demo/game.dat', size: payload.length},
      {f: 'binaries/demo/.wine-assembly-browser.json', size: manifest.length}]);
    assert.deepEqual(bundle.subarray(end), Buffer.concat([payload, manifest]));
    // Mutations after successful reads must fail, including same-length edits.
    put(mediaPath, Buffer.alloc(payload.length, 88)); await get('/binaries/demo/game.dat', 404);
    put(mediaPath, Buffer.concat([payload, Buffer.from('x')])); await get('/binaries/demo/game.dat', 404);
    fs.unlinkSync(path.join(root, mediaPath)); await get('/binaries/demo/game.dat', 404);
    put(mediaPath, payload); await get('/binaries/demo/game.dat', 200, payload);
    put(manifestPath, Buffer.alloc(manifest.length, 88)); await get('/binaries/demo/.wine-assembly-browser.json', 404);
    put('prepared.wasm', Buffer.alloc(wasm.length)); await get('/build/wine-assembly.wasm', 404);
    await get('/unlisted', 404); await get('/%2e%2e%2fCLAUDE.md', 404);
    await get('/test%5cbinaries/demo/game.dat', 404);
    fs.unlinkSync(path.join(root, mediaPath)); fs.symlinkSync('/etc/hostname', path.join(root, mediaPath));
    await get('/binaries/demo/game.dat', 404);
    for (const bad of [{...options.media[0], sha256: undefined}, {...options.media[0], bytes: undefined},
      {...options.media[0], path: '../escape'}])
      assert.throws(() => createPinnedReader({...options, media: [bad]}));
    assert(records.some(row => row.kind === '404' && /pinned SHA/.test(row.error)));
    assert(records.some(row => row.kind === '404' && /pinned length/.test(row.error)));
    console.log(JSON.stringify({ok: true, requests: records.length, manifestSHA: hash(manifest),
      payloadSHA: hash(payload), preparedWasmResponseSHA: records.find(row => row.path === 'build/wine-assembly.wasm').sha256}));
  } finally {
    if (server) {server.closeAllConnections(); await new Promise(resolve => server.close(resolve));}
    fs.rmSync(root, {recursive: true, force: true});
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
