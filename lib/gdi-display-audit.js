(function() {
'use strict';

// Optional CLI observation of the renderer's *completed display publication*.
// This measures changed GDI-only display composites, NOT guest game-loop frames,
// uploads, EndPaint calls, refreshes or the DirectX present_pace counters.
// Multiple uploads coalesce naturally. Hidden/offscreen/identical writes do not
// count unless the final displayed pixels change. Geometry and host chrome in
// a GDI scene are part of that display. Mixed DX/GPU scenes are conservatively
// excluded in their entirety; never add these changes to DX frameEnds.
// No repaint, guest execution, flush or scheduling is requested by this module.

const SOURCE = 'gdi-only-changed-display-publications-v1';
const ZERO = '0'.repeat(64);
const hash = bytes => require('node:crypto').createHash('sha256').update(bytes).digest('hex');
const eventHash = event => hash(JSON.stringify(event));
const INITIAL = { source: SOURCE, publications: 0, changes: 0, gdiChanges: 0,
  mixed: 0, chain: ZERO, width: 0, height: 0, pixelsHash: null };

function snapshot(renderer) {
  const { pixels, transfers, ...counts } = renderer._gdiDisplayAudit;
  return { ...counts };
}

function classify(event) {
  if (event.dx || event.gpu || event.sources.some(s => s.directDraw)) return 'mixed';
  return event.changed && event.sources.length ? 'gdi-change' : 'other';
}

// Renderer snapshots contain the ledger only after a publication. Adoption
// must restore that presence as well as the value: assigning to an armed fresh
// receiver otherwise keeps its nonenumerable descriptor and loses the ledger
// from the canonical renderer digest. An older/inactive snapshot also resets
// an already-published observer without recording a synthetic publication.
function adoptSnapshot(renderer, saved) {
  const active = Object.hasOwn(saved, '_gdiDisplayAudit');
  if (!active && !Object.hasOwn(renderer, '_gdiDisplayAudit')) return;
  Object.defineProperty(renderer, '_gdiDisplayAudit', {
    configurable: true, writable: true, enumerable: active,
    value: active ? saved._gdiDisplayAudit : { ...INITIAL, pixels: null, transfers: [] },
  });
}

function install(renderer, { instances = () => [], emit = () => {} } = {}) {
  if (renderer._gdiDisplayAudit) throw new Error('GDI display audit already installed');
  // Plain data: the existing renderer snapshot part saves/restores the exact
  // comparison baseline and ledger cursor. Closures always read the live field.
  // An older snapshot has no audit ledger. Until the first publication the
  // empty observer must not add a renderer part key or change its digest.
  // Once published, retain the baseline and chain in subsequent snapshots.
  Object.defineProperty(renderer, '_gdiDisplayAudit', { configurable: true,
    writable: true, enumerable: false,
    value: { ...INITIAL, pixels: null, transfers: [] } });
  const wrap = (name, make) => Object.defineProperty(renderer, name,
    { configurable: true, writable: true, value: make(renderer[name]) });
  wrap('_repaintOnce', original => function(...args) {
    this._gdiDisplayAudit.transfers = [];
    return original.apply(this, args);
  });
  wrap('observePresentationTransfer', original => function(source, ...args) {
    const p = source?._waCanonicalPresentation;
    if (p) {
      const sources = this._gdiDisplayAudit.transfers;
      if (!sources.some(s => s.id === (p.id >>> 0) && s.hwnd === (p.targetHwnd || 0))) {
        sources.push({ id: p.id >>> 0, hwnd: p.targetHwnd || 0, directDraw: !!p.directDraw });
      }
    }
    return original.call(this, source, ...args);
  });
  wrap('observePresentationPublication', original => function(display, sequence) {
    original.call(this, display, sequence);
    Object.defineProperty(this, '_gdiDisplayAudit', { enumerable: true });
    const canvas = display.output, width = canvas.width, height = canvas.height;
    const bytes = canvas.getContext('2d').getImageData(0, 0, width, height).data;
    const state = this._gdiDisplayAudit;
    const changed = width !== state.width || height !== state.height || !state.pixels ||
      bytes.length !== state.pixels.length || bytes.some((b, i) => b !== state.pixels[i]);
    // Per-instance counters remain per-instance. This one display is shared by
    // all threads, so its event is counted once, never once per uploading host.
    const dx = instances().some(ex => (ex.get_present_frame_ends?.() >>> 0) > 0);
    const gpu = Object.values(this.windows).some(w => !!w._gpuFrameLayer || !!w._dxFrameLayer);
    const event = { source: SOURCE, publication: state.publications + 1,
      rendererSequence: sequence, previous: state.chain, width, height,
      pixelsHash: hash(bytes), changed, dx, gpu, sources: state.transfers.map(s => ({ ...s })) };
    event.kind = classify(event);
    state.publications++;
    if (changed) state.changes++;
    if (event.kind === 'gdi-change') state.gdiChanges++;
    if (event.kind === 'mixed') state.mixed++;
    state.chain = eventHash(event);
    state.width = width; state.height = height; state.pixelsHash = event.pixelsHash;
    state.pixels = new Uint8Array(bytes);
    emit({ ...event, chain: state.chain });
  });
  return () => snapshot(renderer);
}

// Audit ORIGINAL renderer observations accompanying a replay. WARP does not run
// the compositor: full guest-memory replay verification alone cannot recreate
// these pixels. This ledger verifies the actual observation count and chain;
// it deliberately makes no claim to independently rerasterize them.
function audit(events, from, to) {
  const assert = require('node:assert/strict');
  assert.equal(from.source, SOURCE); assert.equal(to.source, SOURCE);
  const state = { ...from };
  for (const row of events.filter(e => e.publication > from.publications && e.publication <= to.publications)) {
    const { chain, ...event } = row;
    assert.equal(event.source, SOURCE);
    assert.equal(event.publication, state.publications + 1);
    assert.equal(event.previous, state.chain);
    assert.equal(chain, eventHash(event));
    assert.equal(event.kind, classify(event));
    assert.equal(event.changed, event.width !== state.width || event.height !== state.height ||
      event.pixelsHash !== state.pixelsHash);
    state.publications++;
    if (event.changed) state.changes++;
    if (event.kind === 'gdi-change') state.gdiChanges++;
    if (event.kind === 'mixed') state.mixed++;
    Object.assign(state, { chain, width: event.width, height: event.height, pixelsHash: event.pixelsHash });
  }
  assert.deepEqual(state, to);
  return { source: SOURCE, gdiDisplayChanges: to.gdiChanges - from.gdiChanges,
    publications: to.publications - from.publications, mixed: to.mixed - from.mixed,
    verification: 'original-display-ledger; no replay rerasterization', logicalFrames: null };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { SOURCE, INITIAL, install, snapshot, audit, adoptSnapshot };
else globalThis.GdiDisplayAudit = { adoptSnapshot };

})();
