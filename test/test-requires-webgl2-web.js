#!/usr/bin/env node
'use strict';
// An app marked requiresWebGL2 (lib/apps.js; Braid) in a browser without
// WebGL2 stops before loading anything and says why, instead of crashing in
// the software D3D9 executor. ?d3d9-gps=null still launches it (a chosen
// renderer is respected), and with WebGL2 present the check stays silent.
// Needs no game files: the refused launch returns before files load, and the
// two allowed cases are read from the check itself.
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

(async () => {
  const server = await startStaticServer({ root: ROOT, cacheControl: 'no-cache', crossOriginIsolated: true,
    allowedRealRoots: ['test/binaries', 'fonts'].map(dir => path.join(ROOT, dir)),
    rewritePath: pathname => pathname.startsWith('/binaries/') ? '/test' + pathname : pathname });
  const port = server.address().port;
  const args = ['--no-first-run', '--no-default-browser-check', '--mute-audio'];
  const without = await puppeteer.launch({ headless: true, args: [...args, '--disable-webgl2'] });
  const withGl = await puppeteer.launch({ headless: true, args });
  try {
    // 1. No WebGL2: the launch is refused with a notice and starts no guest.
    {
      const { page, errors } = await open(without, port, '?debug');
      assert.strictEqual(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
        false, '--disable-webgl2 took effect');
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
      assert.ok(text && /needs WebGL2/.test(text), 'the refusal names WebGL2');
      assert.strictEqual(await page.evaluate(() => runningApps.length), 0, 'no guest started');
      assert.ok(!(await page.evaluate(() => !!document.querySelector('.wine-crash-report, #crash-report'))),
        'no crash report');
      assert.deepStrictEqual(errors, []);
      console.log('PASS  no WebGL2: Braid is refused with a notice');
    }
    // 2. No WebGL2 but a chosen executor: the check lets it through.
    for (const query of ['?debug&d3d9-gps=null', '?debug&null-gpu', '?debug&d3d9-gps=software']) {
      const { page } = await open(without, port, query);
      const reason = await page.evaluate(() => browserShell.missingWebGL2(window.wineApps.APPS.braid_demo, 'Braid'));
      assert.strictEqual(reason, null, `${query} launches without WebGL2`);
      console.log(`PASS  ${query}: no refusal`);
    }
    // 3. WebGL2 present: no refusal.
    {
      const { page } = await open(withGl, port, '?debug');
      const has = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
      if (!has) console.log('SKIP  this Chrome has no WebGL2 even when enabled');
      else {
        const reason = await page.evaluate(() => browserShell.missingWebGL2(window.wineApps.APPS.braid_demo, 'Braid'));
        assert.strictEqual(reason, null, 'WebGL2 present');
        console.log('PASS  WebGL2 present: no refusal');
      }
    }
  } finally {
    await without.close();
    await withGl.close();
    await closeServer(server);
  }
})().catch(error => { console.error(error); process.exit(1); });
