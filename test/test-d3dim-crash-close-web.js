'use strict';

// Actual browser transport and native executor; the fixture only produces
// records. No synthetic Worker events, scripted exports or recorded responses.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {startStaticServer} = require('./static-server');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const vm = require('node:vm');
const {compileSrcWasm} = require('./compile-src');
const transient = require('../tools/browser-transients.cjs');
const root = path.resolve(__dirname, '..');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

(async () => {
  // Capture source synchronously before compiling/serving so a shared-tree
  // edit cannot split the decoder, executor and native module across versions.
  // Recursive: the render Worker importScripts lib/snapshot/*.js as well.
  const files = new Map(fs.readdirSync(root + '/lib', {recursive: true})
    .map(n => n.split(path.sep).join('/')).filter(n => /\.(js|json)$/.test(n))
    .map(n => ['lib/' + n, fs.readFileSync(root + '/lib/' + n)]));
  const wasm = compileSrcWasm();
  for (const [name, bytes] of files)
    assert.equal(sha(fs.readFileSync(root + '/' + name)), sha(bytes), 'source changed during compilation: ' + name);
  files.set('fixture.wasm', wasm);
  const producer = fs.readFileSync(__dirname + '/gpu-stream-fixture.js', 'utf8')
    .replace("const GS = require('../lib/gpu-stream');", 'const GS = globalThis.GpuStream;')
    .replace('module.exports = { makeProducer, encode, packLayout };',
      'globalThis.GpuFixture = { makeProducer, encode, packLayout };');
  files.set('fixture.js', Buffer.from(producer));
  files.set('fixture.html', Buffer.from('<!doctype html><title>D3DIM crash close</title>' +
    '<script src="/lib/gpu-stream.generated.js"></script><script src="/lib/gpu-stream.js"></script>' +
    '<script src="/lib/gpu-stream-doorbell.js"></script><script src="/fixture.js"></script>'));
  const workspace = transient.create(), requests = [], destroyed = [], waits = [];
  const spawn = cp.spawn;
  // $CHROME, else the browser Puppeteer installed (its executablePath() is async).
  const chrome = process.env.CHROME || await require('puppeteer').executablePath();
  let browser, server, timer;
  cp.spawn = function(file, args, options) {
    const child = spawn.apply(this, arguments);
    if (file === chrome) {
      child.stdout?.resume(); child.stderr?.resume();
      waits.push({child, joined:workspace.watch(child)});
    }
    return child;
  };
  try {
    // The shared static server (COOP/COEP headers), answering every request
    // from the source snapshot captured above, never from the live tree.
    server = await startStaticServer({root, crossOriginIsolated:true, handleRequest(req, res) {
      const name = new URL(req.url, 'http://local').pathname.slice(1), b = files.get(name);
      requests.push({path:name, status:b ? 200 : 404, sha256:b ? sha(b) : null});
      res.writeHead(b ? 200 : 404, {'Content-Type':name.endsWith('.js') ?
          'text/javascript' : name.endsWith('.wasm') ? 'application/wasm' :
            name.endsWith('.html') ? 'text/html' : 'application/json'});
      res.end(b || 'missing');
      return true;
    }});
    timer = setTimeout(() => { for (const {child} of waits) child.kill('SIGKILL'); }, 60000);
    browser = await require('puppeteer').launch({executablePath:chrome,
      headless:true, timeout:15000, protocolTimeout:15000, env:workspace.env(),
      args:['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
        ...require('../tools/browser-component-update-args.cjs'), ...workspace.args]});
    browser.on('targetdestroyed', t => destroyed.push(t.url()));
    const page = (await browser.pages())[0];
    await page.goto('http://127.0.0.1:' + server.address().port + '/fixture.html');
    const mirror = {module:{exports:{}}};
    vm.runInNewContext(files.get('lib/region-map.generated.js').toString(), mirror);
    const results = [];
    for (const backend of ['software', 'webgl']) {
      const deaths = destroyed.filter(u => u.includes('/lib/d3d-render-worker.js')).length;
      const result = await page.evaluate(require('./fixtures/d3dim-crash-close-case.cjs'),
        {region:mirror.module.exports.BASE.GUEST_HEAP_BASE,backend});
      assert(result.pass);
      const end = Date.now() + 3000;
      while (destroyed.filter(u => u.includes('/lib/d3d-render-worker.js')).length === deaths && Date.now() < end)
        await new Promise(r => setTimeout(r, 10));
      assert(destroyed.filter(u => u.includes('/lib/d3d-render-worker.js')).length > deaths, backend + ': actual Worker target destroyed');
      results.push(result);
    }
    assert(requests.some(r => r.path === 'lib/d3d-render-worker.js' && r.status === 200));
    assert(requests.some(r => r.path === 'fixture.wasm' && r.sha256 === sha(wasm)));
    console.log(JSON.stringify({browser:await browser.version(), moduleSHA256:sha(wasm), results, requests}));
  } finally {
    cp.spawn = spawn;
    if (browser) await browser.close().catch(() => {});
    for (const {child} of waits) if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    const joined = await Promise.all(waits.map(w => w.joined));
    clearTimeout(timer);
    console.log('Individual Chrome waits', JSON.stringify(joined));
    if (server) { server.closeAllConnections(); await new Promise(r => server.close(r)); }
    // Unique downloads cause retention refusal; tests never silently delete them.
    console.log('Browser cleanup', JSON.stringify(await workspace.cleanup()));
    for (const w of joined) { assert(w.actualWait && w.stdoutEOF && w.stderrEOF); assert.equal(w.code, 0); }
  }
  console.log('PASS actual-browser software and WebGL malformed stream, CLOSE, replacement, STOP, pixels, canaries and refused endpoints');
})().catch(e => { console.error(e); process.exitCode = 1; });
