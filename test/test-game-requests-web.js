#!/usr/bin/env node
// Render real compatibility pages in a narrow browser. Intercept every request
// so no login, vote or email preference can ever reach the production service.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { webkit } = require('playwright');
const { generatePages } = require('../tools/gen-site-pages');

async function run() {
  const pages = new Map(generatePages().filter(p => [
    'compat/index.html', 'compat/tuts-tomb.html', 'apps/heroes3_demo.html',
  ].includes(p.name)).map(p => ['/' + p.name, p.content]));
  assert.equal(pages.size, 3);
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 750 } });
    page.setDefaultTimeout(5000);
    const errors = [], writes = [];
    page.on('pageerror', e => errors.push(e.message));
    let user = null, own, preference, reject = false;
    const guest = { userId: 2, value: { titles: [
      '  Tut’s Tomb ', "TUT'S  TOMB", '<img src=x>', 'private@example.org',
    ] } };
    await page.route('**/*', async route => {
      const request = route.request();
      const { pathname, search } = new URL(request.url());
      const json = (value, status = 200) => route.fulfill({ json: value, status });
      if (pages.has(pathname)) return route.fulfill({ contentType: 'text/html', body: pages.get(pathname) });
      if (/^\/lib\/game-requests\.(css|js)$/.test(pathname)) {
        return route.fulfill({ path: path.join(__dirname, '..', pathname) });
      }
      if (pathname === '/api/auth/user') return user ? json(user) : json({}, 401);
      if (pathname === '/api/public-data/users/game-requests-v1') {
        return json(own ? [{ userId: 2 }, { userId: 1, value: own }] : [{ userId: 2 }]);
      }
      if (pathname === '/api/public-data/batch') return json([guest]);
      if (pathname === '/api/data/game-updates-v1/metadata') {
        return preference ? json({ visibility: 'owner' }) : json({}, 404);
      }
      if (pathname === '/api/data/game-updates-v1' && request.method() === 'GET') return json(preference);
      if (request.method() === 'POST') {
        const body = request.postDataJSON();
        writes.push([pathname + search, body]);
        if (reject) return json({}, 500);
        if (pathname === '/api/data/game-requests-v1') own = body;
        else preference = body;
        return json(body);
      }
      return route.abort();
    });
    async function open(name) {
      await page.goto('https://example.test/' + name + '.html#requests');
      await page.locator('.request-list strong').first().waitFor();
      assert(await page.locator('#requests').evaluate(el => el.scrollWidth <= el.clientWidth));
    }
    async function checkButtonLayout(button) {
      for (const width of [320, 390, 600, 768]) {
        await page.setViewportSize({ width, height: 750 });
        const layout = await button.evaluate(el => {
          const text = document.createRange();
          text.selectNodeContents(el);
          const panel = el.closest('#requests');
          return [text.getClientRects().length, el.scrollWidth <= el.clientWidth,
            panel.scrollWidth <= panel.clientWidth, el.offsetHeight >= 44];
        });
        assert.deepEqual(layout, [1, true, true, true], 'Single-line action at ' + width + 'px');
      }
      await page.setViewportSize({ width: 320, height: 750 });
    }
    await open('compat/index');
    assert.equal(await page.locator('.request-list strong').count(), 1);
    assert.equal(await page.locator('.request-list span').textContent(), '1 vote');
    assert.equal(await page.locator('#requests button').count(), 0);
    assert.match(await page.locator('.request-account a').getAttribute('href'), /^\/api\/auth\/login/);
    user = { id: 1, email: 'test@example.org' };
    await open('compat/index');
    const box = page.getByRole('checkbox');
    assert.equal(await box.isChecked(), false);
    const search = page.getByRole('searchbox');
    await search.fill('X'.repeat(100));
    await checkButtonLayout(page.getByRole('button', { name: /Request game/ }));
    await search.fill('   New    Title   ');
    await page.getByRole('button', { name: /Request game/ }).click();
    await page.getByText('Vote saved.').waitFor();
    assert.deepEqual(writes, [['/api/data/game-requests-v1?visibility=public', { titles: ['New Title'] }]]);
    await box.check();
    await page.getByText('Email updates enabled.').waitFor();
    assert.deepEqual(writes.at(-1), ['/api/data/game-updates-v1?visibility=owner', { enabled: true }]);
    await open('compat/tuts-tomb');
    assert(await box.isChecked());
    const vote = page.locator('#requests button');
    await vote.click();
    await page.getByText('2 votes', { exact: true }).waitFor();
    assert.deepEqual(own.titles, ['New Title', "Tut's Tomb"]);
    await checkButtonLayout(vote);
    await vote.click();
    await page.getByText('Vote removed.').waitFor();
    assert.deepEqual(own.titles, ['New Title']);
    reject = true;
    await vote.click();
    await page.getByText(/Could not confirm/).waitFor();
    assert.equal(await vote.textContent(), 'Vote');
    reject = false;
    await open('apps/heroes3_demo');
    assert(await box.isChecked());
    await box.uncheck();
    await page.getByText('Email updates off.').waitFor();
    assert.deepEqual(writes.at(-1), ['/api/data/game-updates-v1?visibility=owner', { enabled: false }]);
    user = { id: 1 };
    await open('compat/index');
    await page.waitForLoadState('networkidle');
    assert.equal(await box.count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS compatibility requests, voting and global opt-in on WebKit');
  } finally {
    await browser.close();
  }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
