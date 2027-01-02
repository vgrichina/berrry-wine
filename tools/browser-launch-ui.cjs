'use strict';

// One visible launcher intent. The caller owns navigation, admission and Stop.
// No URL/config changes, guest invocation, launch retry or hidden fallback.
const busy = new WeakSet();

async function launchBrowserApp(page, appId, { timeout = 60000 } = {}) {
  if (typeof appId !== 'string' || !appId.trim()) throw Error('browser-launch-ui: appId required');
  if (!Number.isFinite(timeout) || timeout <= 0 || timeout > 2147483647)
    throw Error('browser-launch-ui: timeout must be a positive finite timer duration');
  if (busy.has(page)) throw Error('browser-launch-ui: another launch intent is active');
  busy.add(page);
  const end = Date.now() + timeout;
  const remaining = () => {
    const ms = end - Date.now();
    if (ms <= 0) throw Error('browser-launch-ui: deadline expired; no retry');
    return ms;
  };
  // Read-only visibility AND hit testing; hidden/covered controls fail before
  // their input. Coordinates are used directly, with no forced scrolling.
  async function point(selector) {
    remaining();
    return page.evaluate(selector => {
      const el = document.querySelector(selector);
      const fail = why => { throw Error(`browser-launch-ui: ${selector}: ${why}`); };
      if (!el) fail('control missing');
      for (let n = el; n; n = n.parentElement) {
        const s = getComputedStyle(n);
        if (n.hidden || n.inert || n.matches(':disabled') || n.getAttribute('aria-disabled') === 'true' ||
            s.display === 'none' || s.visibility !== 'visible' || Number(s.opacity) === 0)
          fail('control unavailable/hidden');
      }
      const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (!r.width || !r.height || x < 0 || y < 0 || x >= innerWidth || y >= innerHeight)
        fail('control outside viewport/empty');
      const hit = document.elementFromPoint(x, y);
      if (!hit || !el.contains(hit)) fail('control covered/nonclickable');
      return { x, y };
    }, selector);
  }
  const click = async selector => {
    const p = await point(selector);
    await page.mouse.click(p.x, p.y);
  };
  try {
    await page.waitForFunction(() => document.readyState === 'complete' &&
      window.wineApps && window.wineShell, { timeout: remaining() });
    const choice = await page.evaluate(id => {
      const fail = why => { throw Error(`browser-launch-ui: ${id}: ${why}`); };
      const sh = window.wineShell;
      if (document.documentElement.classList.contains('direct-launch')) fail('unsupported direct launch');
      if (!Object.hasOwn(window.wineApps.APPS, id) || !window.wineApps.APPS[id]) fail('app not registered');
      const select = document.getElementById('app-select');
      const opts = select ? [...select.options].filter(o => o.value === id) : [];
      if (!select || select.disabled || opts.length !== 1 || opts[0].disabled || opts[0].hidden ||
          opts[0].parentElement.disabled || opts[0].parentElement.hidden)
        fail('app has no available choice');
      if (sh.launchInFlight || document.body.classList.contains('app-booting')) fail('launch already in flight');
      if (sh.runningApps.some(a => a && a.name === id)) fail('app already launched');
      const single = document.body.classList.contains('single-app');
      if (single && sh.runningApps.length) fail('single-app mode already occupied');
      const debug = new URLSearchParams(location.search).has('debug');
      if (debug) return { mode: 'debug-toolbar', control: '#toolbar button[onclick="launchApp()"]',
        gesture: 'picker-and-click' };
      if (!document.body.classList.contains('no-debug')) fail('unsupported shell mode');
      // Only DESKTOP_ICONS have an icon; the rest are in Start > Programs.
      const group = !window.wineApps.DESKTOP_ICONS.has(id) &&
        !document.querySelector(`.desktop-icon[data-app="${CSS.escape(id)}"]`) &&
        window.wineApps.PROGRAM_GROUPS.find(g => g.ids.includes(id));
      if (group) return { mode: single ? 'single-app' : 'desktop', control: '#start-btn',
        gesture: single ? 'start-tap' : 'start-click', group: group.title };
      const control = `.desktop-icon[data-app="${CSS.escape(id)}"]`;
      if (document.querySelectorAll(control).length !== 1) fail('app has no desktop choice');
      return { mode: single ? 'single-app' : 'desktop', control,
        gesture: single ? 'tap' : 'two-clicks' };
    }, appId);
    // Validate the launch control before any selection input, too.
    await point(choice.control);
    if (choice.mode === 'debug-toolbar') {
      await point('#app-picker-button');
      await click('#app-picker-button');
      const search = '#app-picker .app-picker-search';
      await click(search);
      await page.keyboard.type(appId);
      const item = await page.evaluate(id =>
        `#app-picker .app-picker-search-results .app-picker-item[data-app="${CSS.escape(id)}"]`, appId);
      await click(item);
      const selected = await page.$eval('#app-select', el => el.value);
      if (selected !== appId) throw Error('browser-launch-ui: picker did not select requested app; no launch');
      await click(choice.control);
    } else if (choice.group) {
      for (const selector of [choice.control, '#start-programs-item',
        `#start-menu [data-group="${choice.group}"]`, `#start-menu [data-app="${appId}"]`]) {
        // A long folder scrolls; that is the user's gesture too.
        await page.evaluate(s => { const el = document.querySelector(s); if (el) el.scrollIntoView({ block: 'nearest' }); }, selector);
        const p = await point(selector);
        if (choice.gesture === 'start-tap') await page.touchscreen.tap(p.x, p.y);
        else await page.mouse.click(p.x, p.y);
      }
    } else {
      const p = await point(choice.control);
      if (choice.gesture === 'tap') {
        await page.touchscreen.tap(p.x, p.y);
      } else {
        // index.html counts two click callbacks <500ms apart using Date.now,
        // not dblclick/detail. clickCount:2 alone emits only ONE click.
        await page.mouse.click(p.x, p.y);
        remaining();
        await page.mouse.click(p.x, p.y);
      }
    }
    try {
      await page.waitForFunction(id => {
        const sh = window.wineShell;
        const matches = sh.runningApps.filter(a => a && a.name === id);
        return !sh.launchInFlight && matches.length === 1 &&
          !!matches[0].wine?.running && !matches[0].wine?._stopped;
      }, { timeout: remaining() }, appId);
    } catch (error) {
      throw Error(`browser-launch-ui: ${appId}: launch readiness not reached; intent sent, no retry (${error.message})`);
    }
    return { app: appId, control: choice.control, mode: choice.mode,
      gesture: choice.gesture, lifecycle: 'running' };
  } finally {
    busy.delete(page);
  }
}

module.exports = { launchBrowserApp };
