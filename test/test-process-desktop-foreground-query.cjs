'use strict';

// Real desktop authority/bridges, controlled window-changing host callbacks.
// Foreground reads must not republish the window directory. Enumeration still
// publishes on demand, and activation/lifetime changes still publish eagerly.
const assert = require('node:assert/strict');
const { ProcessDesktop } = require('../lib/process-desktop');

async function main() {
  const root = new ProcessDesktop({ endpoint: null, observeDirectory: null });
  const peer = new ProcessDesktop({ endpoint: root.endpoint, observeDirectory: null });
  const fixture = desktop => {
    let rows = [], foreground = 0, walks = 0;
    desktop.rows = () => { walks++; return rows.map(r => ({ ...r })); };
    const host = {
      create_window(hwnd, generation = '1') {
        rows.push({ hwnd, generation, parent: 0, owner: 0, z: 1,
          style: 0x10000000, visible: true, enabled: true,
          className: 'game', title: 'game', rect: [0, 0, 640, 480],
          client: { x: 0, y: 0, w: 640, h: 480 } });
      },
      destroy_window(hwnd) { rows = rows.filter(r => r.hwnd !== hwnd); },
      activate_window(hwnd) { foreground = hwnd; return 1; },
      foreground_window() { return foreground; },
    };
    desktop.attach({ getMemory: () => new ArrayBuffer(0) }, host);
    return { host, walks: () => walks };
  };
  try {
    const a = fixture(root), b = fixture(peer);
    const ah = root.hwndBase, bh = peer.hwndBase;
    assert.equal(a.host.foreground_window(), 0);
    a.host.create_window(ah); a.host.activate_window(ah);
    const before = a.walks();
    for (let n = 0; n < 128; n++) assert.equal(a.host.foreground_window(), ah);
    assert.equal(a.walks(), before, 'foreground polling must not enumerate local rows');
    assert.equal(b.host.foreground_window(), ah, 'foreground is namespace-wide');
    b.host.create_window(bh); b.host.activate_window(bh);
    assert.equal(a.host.foreground_window(), bh, 'peer activation is immediately authoritative');
    b.host.destroy_window(bh);
    assert.equal(a.host.foreground_window(), 0, 'destroy invalidates foreground lifetime');
    b.host.create_window(bh, '2');
    assert.equal(a.host.foreground_window(), 0, 'reused HWND does not inherit activation');
    b.host.activate_window(bh);
    assert.equal(root.snapshot().rows.length, 2, 'directory queries still publish and enumerate');
    assert(a.walks() > before);
    peer.retire();
    assert.equal(a.host.foreground_window(), 0, 'peer retirement revokes foreground');
    assert.equal(a.host.foreground_window(), 0, 'old local foreground never revives');
    console.log('PASS foreground polling: no directory walks; live peer activation, destruction, reuse, retirement and explicit enumeration');
  } finally { await peer.close(); await root.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
