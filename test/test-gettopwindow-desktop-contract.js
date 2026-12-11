'use strict';

// Literal oracles over the complete production module and public x86 USER
// entry points. The existing helper supplies PE loading/calls, not answers.
// Two actual ProcessDesktop clients use Workers and socket transport; these
// are two emulated processes in one Node process, not a Windows reference.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {guest} = require('./test-gettopwindow-public');
const {ProcessDesktop} = require('../lib/process-desktop');

async function run(bytes) {
  bytes ||= process.env.WINE_TEST_WASM ? fs.readFileSync(process.env.WINE_TEST_WASM)
    : require('./compile-src').compileSrcWasm();
  const module = new WebAssembly.Module(bytes), cases = [];
  for (const mode of ['renderer', 'desktop']) {
    let authority, client, a, b;
    const check = (name, fn) => {
      try {fn(); cases.push({name: mode + ': ' + name, pass: true});}
      catch (error) {cases.push({name: mode + ': ' + name, pass: false, error: error.stack});}
    };
    try {
      if (mode === 'desktop') {
        authority = new ProcessDesktop({endpoint: null, observeDirectory: null});
        client = new ProcessDesktop({endpoint: authority.endpoint, observeDirectory: null});
        assert.notEqual(authority.processId, client.processId);
      }
      a = await guest(module, authority, null, 0x10001);
      b = await guest(module, client, mode === 'renderer' ? a.renderer : null, 0x20001);
      const top = (g, expected) => {
        const state = JSON.stringify(Object.values(g.renderer.windows).map(w =>
          [w.hwnd,w.zOrder,w.visible,w.enabled,w.parentHwnd,w.ownerHwnd]));
        const fg = g.api('GetForegroundWindow');
        assert.equal(g.api('GetTopWindow', 0), expected, 'NULL combined desktop');
        assert.equal(g.api('GetTopWindow', g.api('GetDesktopWindow')), expected, 'explicit desktop');
        assert.equal(g.api('GetForegroundWindow'), fg);
        assert.equal(JSON.stringify(Object.values(g.renderer.windows).map(w =>
          [w.hwnd,w.zOrder,w.visible,w.enabled,w.parentHwnd,w.ownerHwnd])), state);
      };
      check('empty', () => {top(a, 0); top(b, 0);});
      const parent = a.create(), local = a.create();
      check('local creation and empty peer', () => {top(a, local); top(b, local);});
      const foreign = b.create();
      check('foreign beats nonempty local registry', () => {
        assert.equal(a.e.wnd_lookup_live(foreign), 0);
        top(a, foreign); top(b, foreign);
        if (authority) assert.equal(authority.lookup(foreign).processId, client.processId);
      });
      const hidden = b.create(0x80000000);
      check('hidden foreign top remains eligible', () => {top(a, hidden); top(b, hidden);});
      const popup = b.create(0x88000000, foreign);
      check('hidden disabled owned popup is desktop member', () => {
        assert.equal(b.api('GetParent', popup), foreign);
        assert.equal(b.api('GetWindow', popup, 4), foreign);
        assert.equal(b.api('GetTopWindow', foreign), 0);
        top(a, popup); top(b, popup);
      });
      const first = a.create(0x50000000, parent), second = a.create(0x40000000, parent);
      const third = a.create(0x58000000, parent), nested = a.create(0x50000000, second);
      const children = expected => {
        assert.equal(a.api('GetTopWindow', parent), expected[0]);
        assert.equal(a.api('GetWindow', parent, 5), expected[0]);
        if (authority) {
          assert.equal(b.api('GetTopWindow', parent), expected[0], 'foreign parent native child order');
          assert.equal(b.api('GetWindow', parent, 5), expected[0]);
        }
        expected.forEach((h, i) => {
          assert.equal(a.api('GetWindow', h, 2), expected[i + 1] || 0);
          assert.equal(a.api('GetWindow', h, 3), expected[i - 1] || 0);
          assert.equal(a.api('GetParent', h), parent);
        });
        assert.equal(a.api('GetTopWindow', second), nested);
      };
      check('native child creation order', () => children([first, second, third]));
      a.position(second);
      check('hidden child TOP', () => children([second, first, third]));
      a.position(second, 1);
      check('child BOTTOM', () => children([first, third, second]));
      a.position(third, first);
      check('child insert after sibling', () => children([first, third, second]));
      a.position(second, 0, 0x17);
      check('NOZORDER', () => children([first, third, second]));
      // Repeated native child mutations must never reorder desktop roots.
      for (let i = 0; i < 12; i++) a.position(i % 2 ? first : second);
      check('child ranks cannot pollute global authority', () => {top(a, popup); top(b, popup);});
      if (authority) {
        // Actual installed import changes authority order independently of
        // WAT rank. No call(), rows(), snapshot() or order substitution.
        const rank = a.e.wnd_z_get(local);
        a.host.show_window(local, 4);
        check('authority stamp beats local native rank', () => {
          assert.equal(a.e.wnd_z_get(local), rank);
          top(a, local); top(b, local);
        });
      }
      b.destroy(popup); b.destroy(hidden); b.destroy(foreign);
      check('peer removals preserve local roots', () => {top(a, local); top(b, local);});
      a.cleanup(); a = null;
      check('all native rows destroyed', () => top(b, 0));
      if (mode === 'renderer') {
        b.renderer.createWindow(0x60001, 0x80000000, 0, 0, 50, 40, 'host parent', 0);
        b.renderer.createWindow(0x60002, 0x40000000, 0, 0, 20, 10, 'host child', 0);
        b.host.set_parent(0x60002, 0x60001);
        try {
          check('host-only fallback', () => {
            assert.equal(b.e.wnd_lookup_live(0x60001), 0);
            assert.equal(b.api('GetTopWindow', 0x60001), 0x60002);
            top(b, 0x60001);
          });
        } finally {b.host.destroy_window(0x60002); b.host.destroy_window(0x60001);}
      }
    } finally {
      try {b?.cleanup();} finally {
        try {a?.cleanup();} finally {
          await client?.close(); await authority?.close();
          if (authority) {
            assert.equal(client.closed, true); assert.equal(authority.closed, true);
            assert.equal(client.worker.threadId, -1);
            assert.equal(authority.worker.threadId, -1);
            assert.equal(authority.authority.threadId, -1);
            assert.equal(fs.existsSync(authority.endpoint.path), false, 'socket removed');
          }
        }
      }
    }
  }
  const summary = {moduleSHA256: crypto.createHash('sha256').update(bytes).digest('hex'),
    passed: cases.filter(c => c.pass).length, failed: cases.filter(c => !c.pass).length, cases};
  console.log(JSON.stringify(summary, null, 2));
  assert.equal(summary.failed, 0, 'literal public GetTopWindow desktop contracts');
  // Keep the supplementary closure in the ordinary .js unit-test entry.
  // Public assertions above never use its results or transport seams.
  require('./test-gettopwindow-desktop-order.cjs').run();
  return summary;
}
if (require.main === module) run().catch(error => {console.error(error.stack); process.exitCode = 1;});
module.exports = {run};
