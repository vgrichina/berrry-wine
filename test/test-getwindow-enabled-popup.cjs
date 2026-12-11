'use strict';

// Production JS imports only; no current WAT/module build or execution.
// Registry exports and the synchronous broker transport are explicit seams.
// GW_ENABLEDPOPUP selects the first enabled directly owned top-level window
// in NEXT order, irrespective of visibility, or the input HWND otherwise:
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindow
const assert = require('node:assert/strict');
const { createWindowHost } = require(process.env.GETWINDOW_TINY || '../lib/host-window');
const { ProcessDesktop } = require(process.env.GETWINDOW_TINY || '../lib/process-desktop');
let passed = 0, failed = 0;
const owner = 0x10011, foreignOwner = 0x20011;
function check(name, actual, expected) {
  try { assert.deepEqual(actual, expected); passed++; }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e.message}`); }
}

// Deliberate numeric ownership models exercise bounded direct selection.
// These are host/desktop models, not claims that public SetWindowLongA(-8)
// can construct arbitrary owner cycles in this emulator.
for (const mode of ['host', 'local', 'foreign']) {
  const h = mode === 'foreign' ? foreignOwner : owner;
  const specs = [window(h, 1, { ownerHwnd: h + 1 }),
    window(h + 1, 2, { ownerHwnd: h, enabled: false }),
    window(h + 2, 3, { ownerHwnd: h + 1, visible: false }),
    window(h + 3, 4, { parentHwnd: h }), // parent alone does not confer ownership
    window(h + 4, 5, { ownerHwnd: h, isChild: true, style: 0x40000000 })];
  const ctx = fixture(h, mode === 'foreign' ? [] : specs), imports = host(ctx);
  if (mode !== 'host') desktop(ctx, imports, mode === 'foreign' ? specs.map(w => ({
    hwnd: w.hwnd, parent: w.isChild ? h : 0, owner: w.ownerHwnd || 0,
    z: w.zOrder, order: w.zOrder, style: w.style, visible: w.visible, enabled: w.enabled,
  })) : []);
  check(`${mode} disabled direct cycle member does not chase chain`, imports.get_window_related(h, 6), h);
  check(`${mode} disabled owner selects direct enabled chain member`, imports.get_window_related(h + 1, 6), h + 2);
  check(`${mode} missing owner remains invalid`, imports.get_window_related(h + 99, 6), 0);
  check(`${mode} child owner fallback`, imports.get_window_related(h + 4, 6), h + 4);
  check(`${mode} NULL command 6`, imports.get_window_related(0, 6), 0);
  check(`${mode} desktop command 6`, imports.get_window_related(0x10000, 6), 0);

  const cycle = [window(h, 1, { ownerHwnd: h + 1 }), window(h + 1, 2, { ownerHwnd: h })];
  const cycleCtx = fixture(h, mode === 'foreign' ? [] : cycle), cycleImports = host(cycleCtx);
  if (mode !== 'host') desktop(cycleCtx, cycleImports, mode === 'foreign' ? cycle.map(w => ({
    hwnd: w.hwnd, parent: 0, owner: w.ownerHwnd, style: w.style,
    z: w.zOrder, order: w.zOrder, enabled: true, visible: true,
  })) : []);
  check(`${mode} enabled cycle direct edge`, cycleImports.get_window_related(h, 6), h + 1);
  check(`${mode} enabled cycle reverse edge`, cycleImports.get_window_related(h + 1, 6), h);
}

// A retained old renderer publication must not compete with a current USER
// lifetime. No query may bind or otherwise mutate that publication.
{
  const ctx = fixture(owner, [window(owner, 1), window(owner + 1, 4, { ownerHwnd: owner }),
    window(owner + 2, 3, { ownerHwnd: owner }), window(owner + 3, 2, { ownerHwnd: owner })]);
  const imports = host(ctx), windows = ctx.renderer.windows;
  windows[owner + 1]._lookupLifetime = { owner: { wnd_lookup_live: () => 0 }, generation: 1n };
  windows[owner + 2]._lookupLifetime = { owner: { wnd_lookup_live: () => 1,
    wnd_lookup_generation: () => 2n }, generation: 1n };
  const keys = Object.keys(windows[owner + 3]);
  check('retired and replaced publications skipped', imports.get_window_related(owner, 6), owner + 3);
  check('query does not bind renderer lifetime', Object.keys(windows[owner + 3]), keys);
}
function fixture(h, specs) {
  const windows = Object.fromEntries(specs.map(w => [w.hwnd, w]));
  return { renderer: { windows }, getMemory: () => new ArrayBuffer(256), exports: {} };
}
function window(hwnd, zOrder, extra = {}) {
  return { hwnd, zOrder, style: 0x80000000, isChild: false,
    visible: true, enabled: true, ...extra };
}
function host(ctx) { return createWindowHost(ctx, {}).imports; }
function desktop(ctx, imports, remote = []) {
  // Bypass constructor's worker/socket lifecycle; execute actual attach,
  // rows, publish, snapshot and foreign methods. Export getters are fixtures.
  const d = Object.create(ProcessDesktop.prototype);
  Object.assign(d, { contexts: [], hwndBase: 0x10001, processId: 1000 });
  const ws = Object.values(ctx.renderer.windows);
  const by = h => ctx.renderer.windows[h];
  ctx.exports = {
    wnd_lookup_slot: i => i < ws.length ? ws[i].hwnd : -1,
    wnd_lookup_live: h => !!by(h), wnd_lookup_generation: () => 1,
    wnd_lookup_class: () => 0x80, wnd_lookup_title: () => 0,
    wnd_get_parent: h => by(h).isChild ? by(h).parentHwnd : 0,
    wnd_get_owner: h => by(h).ownerHwnd || 0,
    wnd_z_get: h => by(h).zOrder,
  };
  let published = [], snapshots = 0;
  d.call = request => {
    if (request.op === 'publish') { published = request.rows; return true; }
    assert.equal(request.op, 'snapshot'); snapshots++;
    // Authority order is supplied explicitly, not inferred from local z.
    return { rows: [...published.map(r => ({ ...r,
      order: by(r.hwnd).desktopOrder ?? r.z })), ...remote] };
  };
  d.attach(ctx, imports);
  return { d, published: () => published, snapshots: () => snapshots };
}

for (const mode of ['host', 'local', 'foreign']) {
  const h = mode === 'foreign' ? foreignOwner : owner;
  for (const visible of [false, true]) for (const enabled of [false, true]) {
    const specs = [window(h, 1), window(h + 1, 5, { ownerHwnd: h, visible, enabled })];
    const ctx = fixture(h, mode === 'foreign' ? [] : specs);
    const imports = host(ctx);
    if (mode !== 'host') desktop(ctx, imports, mode === 'foreign' ? specs.map(w => ({
      hwnd: w.hwnd, owner: w.ownerHwnd || 0, parent: 0, z: w.zOrder,
      order: w.zOrder, style: w.style, visible: w.visible, enabled: w.enabled,
    })) : []);
    check(`${mode} visible=${visible} enabled=${enabled}`, imports.get_window_related(h, 6), enabled ? h + 1 : h);
  }
  const specs = [window(h, 1),
    window(h + 9, 90, { isChild: true, parentHwnd: h, ownerHwnd: h, style: 0x40000000 }),
    window(h + 8, 80, { ownerHwnd: h + 99 }),
    window(h + 7, 70, { ownerHwnd: h, enabled: false }),
    window(h + 6, 60, { ownerHwnd: h, visible: false }),
    window(h + 5, 50, { ownerHwnd: h }),
    window(h + 4, 40, { parentHwnd: h })];
  const ctx = fixture(h, mode === 'foreign' ? [] : specs), imports = host(ctx);
  if (mode !== 'host') desktop(ctx, imports, mode === 'foreign' ? specs.map(w => ({
    hwnd: w.hwnd, parent: w.isChild ? w.parentHwnd : 0, owner: w.ownerHwnd || 0,
    z: w.zOrder, order: w.zOrder, style: w.style, visible: w.visible, enabled: w.enabled,
  })) : []);
  check(`${mode} owned order skips children/unrelated/disabled`, imports.get_window_related(h, 6), h + 6);
  check(`${mode} no candidate fallback`, imports.get_window_related(h + 5, 6), h + 5);
  check(`${mode} owner relation preserved`, imports.get_window_related(h + 6, 4), h);
  check(`${mode} next relation order preserved`, imports.get_window_related(h + 7, 2), h + 6);
  check(`${mode} first relation preserved`, imports.get_window_related(h, 0), h + 8);
  check(`${mode} last relation preserved`, imports.get_window_related(h, 1), h);
  check(`${mode} previous relation preserved`, imports.get_window_related(h + 6, 3), h + 7);
  check(`${mode} child relation preserved`, imports.get_window_related(h, 5), h + 9);
}

// A local owner can have broker-visible candidates absent from its renderer.
{
  const ctx = fixture(owner, [window(owner, 1), window(owner + 1, 100, {
    ownerHwnd: owner, desktopOrder: 2 })]);
  const imports = host(ctx);
  const f = desktop(ctx, imports, [{ hwnd: foreignOwner, owner, parent: 0,
    style: 0x80000000, z: 1, order: 20, enabled: true, visible: false }]);
  check('local owner searches desktop order across processes', imports.get_window_related(owner, 6), foreignOwner);
  check('production publication owner', f.published().find(r => r.hwnd === owner + 1).owner, owner);
  check('production publication top-level parent', f.published().find(r => r.hwnd === owner + 1).parent, 0);
  check('snapshot actually used', f.snapshots() > 0, true);
}
// Non-rendered USER records: execute the publisher's style-based state path.
{
  const d = Object.create(ProcessDesktop.prototype);
  const h = owner + 20;
  const ctx = { getMemory: () => new ArrayBuffer(16), renderer: { windows: {} }, exports: {
    wnd_lookup_slot: i => i === 0 ? h : -1, wnd_lookup_live: () => 1,
    wnd_lookup_generation: () => 2, wnd_lookup_class: () => 0x80,
    wnd_lookup_title: () => 0, wnd_get_parent: () => 0, wnd_get_owner: () => owner,
    wnd_get_style_export: () => 0x80000000, wnd_z_get: () => 7,
  } };
  d.contexts = [{ ctx }];
  const row = d.rows()[0];
  check('unrendered hidden popup enabled publication', [row.owner, row.parent, row.visible, row.enabled], [owner, 0, false, true]);
  ctx.exports.wnd_get_style_export = () => 0x98000000;
  const disabled = d.rows()[0];
  check('unrendered visible disabled publication', [disabled.visible, disabled.enabled], [true, false]);
}
console.log(JSON.stringify({ passed, failed, scope: 'production JS host and desktop methods; registry/transport seams; no WAT or OS IPC' }));
process.exitCode = failed ? 1 : 0;
