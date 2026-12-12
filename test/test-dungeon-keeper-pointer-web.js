#!/usr/bin/env node
'use strict';

// Authored DOM -> production renderer boundary test; no original game, PE,
// guest memory, emulated thread IDs or game-specific cursor fields. The warp
// below models a guest SetCursorPos callback, not Dungeon Keeper's algorithm.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require('puppeteer');

async function main() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-dk-pointer-'));
  let browser;
  const errors = [], report = { scopes: [], originalLaunches: 0 };
  try {
    browser = await puppeteer.launch({ headless: true,
      executablePath: process.env.CHROME || puppeteer.executablePath(),
      userDataDir: profile, defaultViewport: { width: 937, height: 773 },
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--no-first-run'],
    });
    report.browser = await browser.version();
    for (const warp of [false, true]) {
      const page = await browser.newPage();
      page.on('pageerror', e => errors.push(String(e)));
      await page.setContent(`<style>
        canvas { position:absolute; left:10px; top:198px; width:597px; height:537px }
        #screen { opacity:0; z-index:1 } #screen-present { pointer-events:none }
      </style><canvas id="screen-present" width="597" height="537"></canvas>
      <canvas id="screen" width="640" height="480" tabindex="0"></canvas>`);
      for (const file of ['region-map.generated', 'mem-utils', 'dib', 'gdi-surface',
        'surface', 'renderer-input', 'presentation-filter', 'renderer', 'browser-input']) {
        await page.addScriptTag({ path: path.join(__dirname, '../lib', file + '.js') });
      }
      const initial = await page.evaluate(() => {
        const c = document.getElementById('screen');
        const r = window.fixtureRenderer = new Win98Renderer(c);
        const wasm = { exports: {
          clip_cursor_active: () => 1, clip_cursor_left: () => 0,
          clip_cursor_top: () => 0, clip_cursor_right: () => 640,
          clip_cursor_bottom: () => 480,
          wnd_mouse_msg_origin_x: () => 0, wnd_mouse_msg_origin_y: () => 0,
          get_mouse_capture_hint: () => 0, post_message_q: () => 1,
        } };
        r.wasm = wasm;
        const w = r.windows[98305] = { hwnd: 98305, visible: true,
          isChild: false, x: 0, y: 0, w: 640, h: 480, zOrder: 1, wasm,
          clientRect: { x: 0, y: 0, w: 640, h: 480 } };
        const view = r._computeExclusiveView(w);
        r._exclusiveTransform = view.transform;
        r._exclusivePresentationViewport = view.viewport;
        browserInput.wireCanvasInput(c, r, { runningApps: [{ wine: { running: true } }] });
        window.domMoves = [];
        document.addEventListener('mousemove', e => domMoves.push({
          x: e.clientX, y: e.clientY, dx: e.movementX, dy: e.movementY,
          trusted: e.isTrusted, buttons: e.buttons,
        }));
        return { width: innerWidth, height: innerHeight, viewport: view.viewport,
          rect: c.getBoundingClientRect().toJSON() };
      });
      assert.equal(initial.width, 937); assert.equal(initial.height, 773);
      assert.deepEqual([initial.rect.x, initial.rect.y, initial.rect.width, initial.rect.height],
        [10, 198, 597, 537]);
      assert.deepEqual(['dstX', 'dstY', 'dstW', 'dstH'].map(k => initial.viewport[k]),
        [0, 44, 597, 448], 'production Fit computes the retained letterbox geometry');

      // Independent pixel oracle: CSS -> floored logical canvas -> physical
      // presentation -> 640x480 guest. Do not equate the canvas element box
      // with the letterboxed game image, or scale movementX a second time.
      function expected(x, y) {
        const lx = Math.floor((x - 10) * 640 / 597);
        const ly = Math.floor((y - 198) * 480 / 537);
        return [Math.max(0, Math.min(639, Math.floor(lx * 597 / 640 * 640 / 597))),
          Math.max(0, Math.min(479, Math.floor((ly * 537 / 480 - 44) * 480 / 448)))];
      }
      const rows = [];
      let previousY;
      async function move(x, y) {
        await page.mouse.move(x, y);
        const sample = await page.evaluate(() => {
          const r = fixtureRenderer;
          const moves = r.inputQueue.filter(e => e.msg === 0x200);
          const e = moves.at(-1);
          const result = { dom: domMoves.at(-1), point: [r._mouseX, r._mouseY],
            message: e ? [e.lParam & 65535, e.lParam >>> 16] : null,
            lock: document.pointerLockElement?.id || null, buttons: r._mouseButtonsMask || 0 };
          r.inputQueue.length = 0;
          return result;
        });
        assert.deepEqual(sample.point, expected(sample.dom.x, sample.dom.y));
        assert.deepEqual(sample.message, sample.point, 'ordinary WM_MOUSEMOVE has the mapped client point');
        assert(sample.dom.trusted); assert.equal(sample.dom.buttons, 0);
        assert.equal(sample.buttons, 0); assert.equal(sample.lock, null);
        rows.push({ ...sample, deltaFromVirtualY: previousY === undefined ? null : sample.point[1] - previousY });
        previousY = sample.point[1];
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      // Retained command15 anchor, command16: +105,+65 /20; command17:
      // 0,-140 /20. Floored Chromium MouseEvent coordinates are authoritative.
      await move(264, 590);
      assert.deepEqual(rows.at(-1).point, [272, 372]);
      for (let i = 1; i <= 20; i++) await move(264 + 105 * i / 20, 590 + 65 * i / 20);
      assert.deepEqual(rows.at(-1).point, [384, 441]);
      if (warp) {
        // A single documented guest cursor warp does not change DOM position
        // or establish the automatic three-warp capture signal. This is an
        // authored causal control, not a reconstruction of private game state.
        await page.evaluate(() => fixtureRenderer.setMousePosition(320, 240));
        previousY = 240;
      }
      for (let i = 1; i <= 20; i++) await move(369, 655 - 140 * i / 20);
      assert.deepEqual(rows.at(-1).point, [384, 292]);
      const firstInward = rows[21];
      assert.equal(firstInward.dom.dy, -7);
      assert.equal(firstInward.point[1], 434);
      assert.equal(firstInward.deltaFromVirtualY, warp ? 194 : -7,
        'an unlocked absolute sample after virtual recenter can oppose physical motion');
      // A stationary pointer creates no further guest moves. No hidden
      // input producer or helper converts an observation into a mouse event.
      await new Promise(resolve => setTimeout(resolve, 120));
      assert.equal(await page.evaluate(() => fixtureRenderer.inputQueue.filter(e => e.msg === 0x200).length), 0);
      report.scopes.push({ warp, initial, rows, meaning: warp
        ? 'modeled single guest recenter; next absolute point is not a relative delta'
        : 'production coordinate path with no guest recenter' });
      await page.close();
    }
    assert.deepEqual(errors, []);
    console.log('PASS actual 937x773 DOM, 597x537 presentation, 640x480 guest Fit; 82 trusted moves, WM_MOUSEMOVE coordinates, single-recenter directional control, no buttons or original game');
  } finally {
    if (browser) { await browser.close(); report.browserClosed = true; }
    fs.rmSync(profile, { recursive: true, force: true });
    report.profileRemoved = true;
    if (process.env.DK_POINTER_REPORT) fs.writeFileSync(process.env.DK_POINTER_REPORT, JSON.stringify(report, null, 2) + '\n');
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
