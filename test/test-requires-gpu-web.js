#!/usr/bin/env node
'use strict';
// An app marked requiresGpu (lib/apps.js; Braid) in a browser with no WebGL
// at all stops before loading anything and says why, instead of crashing in
// the software D3D9 executor. WebGL1 alone is enough (the GPU-stream
// executors open WebGL2 or WebGL1), and a renderer chosen on purpose
// (?d3d9-gps=null, ?null-gpu, ?d3d9-gps=software) is still launched.
// Needs no game files: the refused launch returns before files load, and the
// allowed cases are read from the check itself.
const assert = require('assert');
const path = require('path');
const puppeteer = require('puppeteer');
const { startStaticServer, closeServer } = require('./static-server');

const ROOT = path.resolve(__dirname, '..');

async function open(browser, port, query) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto(`http://127.0.0.1:${port}/index.html${query}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction('typeof launchApp === "function"');
  return { page, errors };
}

const noticeText = page => page.evaluate(() => {
  const banner = document.getElementById('wine-lan-notice');
  return banner && banner.style.display !== 'none'
    ? banner.querySelector('.wine-lan-notice-text').textContent : null;
});

const contexts = page => page.evaluate(() => ({
  webgl2: !!document.createElement('canvas').getContext('webgl2'),
  webgl: !!document.createElement('canvas').getContext('webgl'),
}));

const reasonFor = page => page.evaluate(() => browserShell.missingGpu(window.wineApps.APPS.braid_demo, 'Braid'));

(async () => {
  const server = await startStaticServer({ root: ROOT, cacheControl: 'no-cache', crossOriginIsolated: true,
    allowedRealRoots: ['test/binaries', 'fonts'].map(dir => path.join(ROOT, dir)),
    rewritePath: pathname => pathname.startsWith('/binaries/') ? '/test' + pathname : pathname });
  const port = server.address().port;
  const args = ['--no-first-run', '--no-default-browser-check', '--mute-audio'];
  const noGl = await puppeteer.launch({ headless: true, args: [...args, '--disable-3d-apis'] });
  const gl1 = await puppeteer.launch({ headless: true, args: [...args, '--disable-webgl2'] });
  try {
    // 1. No WebGL: the launch is refused with a notice and starts no guest.
    {
      const { page, errors } = await open(noGl, port, '?debug');
      assert.deepStrictEqual(await contexts(page), { webgl2: false, webgl: false }, '--disable-3d-apis took effect');
      await page.evaluate(async () => {
        // A local candidate is listed only when its files are present; the
        // refusal comes before any file is read, so an option is enough.
        const select = document.getElementById('app-select');
        if (![...select.options].some(o => o.value === 'braid_demo')) select.add(new Option('Braid', 'braid_demo'));
        select.value = 'braid_demo';
        await launchApp();
      });
      const text = await noticeText(page);
      console.log('notice:', text);
      assert.ok(text && /needs WebGL/.test(text), 'the refusal names WebGL');
      assert.strictEqual(await page.evaluate(() => runningApps.length), 0, 'no guest started');
      assert.ok(!(await page.evaluate(() => !!document.querySelector('.wine-crash-report, #crash-report'))),
        'no crash report');
      assert.deepStrictEqual(errors, []);
      console.log('PASS  no WebGL: Braid is refused with a notice');
    }
    // 2. No WebGL but a chosen executor: the check lets it through.
    for (const query of ['?debug&d3d9-gps=null', '?debug&null-gpu', '?debug&d3d9-gps=software']) {
      const { page } = await open(noGl, port, query);
      assert.strictEqual(await reasonFor(page), null, `${query} launches without WebGL`);
      console.log(`PASS  ${query}: no refusal`);
    }
    // 3. WebGL1 only: no refusal.
    {
      const { page } = await open(gl1, port, '?debug');
      const has = await contexts(page);
      if (!has.webgl) console.log('SKIP  this Chrome has no WebGL1 with WebGL2 disabled');
      else {
        assert.strictEqual(has.webgl2, false, '--disable-webgl2 took effect');
        assert.strictEqual(await reasonFor(page), null, 'WebGL1 is enough');
        console.log('PASS  WebGL1 only: no refusal');
      }
    }
  } finally {
    await noGl.close();
    await gl1.close();
    await closeServer(server);
  }
})().catch(error => { console.error(error); process.exit(1); });
