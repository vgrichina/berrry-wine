'use strict';

// Read-only geometry for the browser DOM input bridge. No input, focus, fit,
// scrolling, guest memory or event injection. Caller owns trusted CDP input.
// Spaces: client = browser viewport CSS pixels; css-canvas = CSS offsets in
// #screen's element box; backing = #screen's pre-mapper integer pixels;
// guest = renderer-native screen pixels (not a window's client coordinates).
// Receipts contain scalars only. The short-lived guard retains two DOM nodes,
// never the renderer, an event, a Memory, or an OffscreenCanvas.
function collectCanvasPoint(request, previous) {
  const fail = why => { throw Error('browser-canvas-point: ' + why); };
  const safe = n => Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER;
  const positive = n => safe(n) && n > 0;
  if (!request || !['client', 'css-canvas', 'backing', 'guest'].includes(request.space) ||
      !safe(request.x) || !safe(request.y)) fail('explicit space and finite safe point required');
  if (request.unit !== undefined && (request.unit !== 'fraction' || request.space !== 'css-canvas' ||
      !(request.x > 0 && request.x < 1 && request.y > 0 && request.y < 1))) fail('invalid CSS canvas fraction');
  const c = document.getElementById('screen');
  const renderer = typeof sharedRenderer !== 'undefined' && sharedRenderer;
  if (!c || !c.isConnected || c.tagName !== 'CANVAS') fail('canvas absent');
  if (!renderer || renderer.canvas !== c || typeof renderer.mapCanvasPoint !== 'function')
    fail('current public renderer mapper unavailable');
  if (document.pointerLockElement || document.webkitPointerLockElement) fail('absolute point unavailable under pointer lock');
  const output = renderer.presentationFilter && renderer.presentationCanvas && !renderer._directPresentation
    ? renderer.presentationCanvas : c;
  if (!output.isConnected || output.tagName !== 'CANVAS') fail('visible output absent');
  if (previous && (c !== previous.input || output !== previous.output)) fail('stale canvas replacement');
  function describe(el, transparentInput = false) {
    for (let n = el; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (n.hidden || n.inert || s.display === 'none' || s.visibility !== 'visible' ||
          (!transparentInput || n !== el) && Number(s.opacity) === 0) fail('canvas hidden');
    }
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (![r.left, r.top, r.width, r.height, el.width, el.height].every(safe) ||
        ![r.width, r.height, el.width, el.height].every(positive) ||
        !Number.isSafeInteger(el.width) || !Number.isSafeInteger(el.height)) fail('nonzero safe geometry required');
    // The production bridge supports contain and the ordinary element rect.
    // Cover/none/scale-down would need their own verified bridge contract.
    if (!['contain', 'fill'].includes(s.objectFit)) fail('unsupported object-fit');
    return {id: el.id, left: r.left, top: r.top, width: r.width, height: r.height,
      backingWidth: el.width, backingHeight: el.height, objectFit: s.objectFit,
      objectPosition: s.objectPosition, opacity: Number(s.opacity), pointerEvents: s.pointerEvents};
  }
  const input = describe(c, output !== c), shown = describe(output);
  if (input.pointerEvents === 'none') fail('input canvas inactive');
  const rect = {left: shown.left, top: shown.top, width: shown.width, height: shown.height};
  if (shown.objectFit === 'contain') {
    const scale = Math.min(rect.width / shown.backingWidth, rect.height / shown.backingHeight);
    const width = shown.backingWidth * scale, height = shown.backingHeight * scale;
    const parts = shown.objectPosition.split(/\s+/);
    const offset = (v, space) => {
      if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)(?:%|px)$/.test(v)) fail('unsupported object-position');
      return v.endsWith('%') ? space * parseFloat(v) / 100 : parseFloat(v);
    };
    rect.left += offset(parts[0], rect.width - width);
    rect.top += offset(parts[1] || '50%', rect.height - height);
    rect.width = width; rect.height = height;
  }
  function fields(value, keys) {
    if (!value) return null;
    const result = {};
    for (const key of keys) { if (!safe(value[key])) fail('unsafe renderer geometry'); result[key] = value[key]; }
    return result;
  }
  const transform = fields(renderer._exclusiveTransform, ['srcX', 'srcY', 'srcW', 'srcH', 'dstX', 'dstY', 'dstW', 'dstH']);
  const viewport = fields(renderer._exclusivePresentationViewport,
    ['nativeX', 'nativeY', 'nativeW', 'nativeH', 'outputW', 'outputH', 'dstX', 'dstY', 'dstW', 'dstH']);
  for (const value of [transform, viewport]) if (value) {
    for (const [key, n] of Object.entries(value)) if (/[WH]$/.test(key) && !positive(n)) fail('noninvertible renderer geometry');
  }
  // The actual input mapper requires the transform before using the viewport.
  if (viewport && !transform) fail('renderer public/input mapping inconsistent');
  const area = viewport ? {x: viewport.nativeX, y: viewport.nativeY, width: viewport.nativeW, height: viewport.nativeH}
    : transform ? {x: transform.srcX, y: transform.srcY, width: transform.srcW, height: transform.srcH}
      : {x: 0, y: 0, width: c.width, height: c.height};
  const inside = (p, r) => p.x >= r.x && p.y >= r.y && p.x < r.x + r.width && p.y < r.y + r.height;
  const logical = {x: 0, y: 0, width: c.width, height: c.height};
  let client;
  if (request.space === 'client') client = {x: request.x, y: request.y};
  else if (request.space === 'css-canvas') client = {
    x: input.left + request.x * (request.unit === 'fraction' ? input.width : 1),
    y: input.top + request.y * (request.unit === 'fraction' ? input.height : 1)};
  else {
    let bx = request.x, by = request.y;
    if (request.space === 'guest') {
      if (!Number.isSafeInteger(bx) || !Number.isSafeInteger(by) || !inside(request, area)) fail('guest point outside play area');
      // Invert the current transform at the requested pixel center, then check
      // the public mapper after the DOM bridge's integer quantization below.
      bx += 0.5; by += 0.5;
      if (viewport) {
        bx = (viewport.dstX + (bx - viewport.nativeX) * viewport.dstW / viewport.nativeW) * c.width / viewport.outputW;
        by = (viewport.dstY + (by - viewport.nativeY) * viewport.dstH / viewport.nativeH) * c.height / viewport.outputH;
      } else if (transform) {
        bx = transform.dstX + (bx - transform.srcX) * transform.dstW / transform.srcW;
        by = transform.dstY + (by - transform.srcY) * transform.dstH / transform.srcH;
      }
    } else {
      if (!Number.isSafeInteger(bx) || !Number.isSafeInteger(by) || !inside(request, logical)) fail('backing point outside canvas');
      bx += 0.5; by += 0.5;
    }
    client = {x: rect.left + bx * rect.width / c.width, y: rect.top + by * rect.height / c.height};
  }
  if (![client.x, client.y].every(safe) || !inside(client, {x: 0, y: 0, width: innerWidth, height: innerHeight}) ||
      !inside(client, {x: input.left, y: input.top, width: input.width, height: input.height}) ||
      !inside(client, {x: rect.left, y: rect.top, width: rect.width, height: rect.height})) fail('outside visible canvas/letterbox');
  if (document.elementFromPoint(client.x, client.y) !== c) fail('canvas covered/nonclickable');
  const backing = {x: Math.floor((client.x - rect.left) * c.width / rect.width),
    y: Math.floor((client.y - rect.top) * c.height / rect.height)};
  if (!inside(backing, logical)) fail('backing outside canvas');
  const mapped = renderer.mapCanvasPoint(backing.x, backing.y);
  const guest = {x: mapped.x, y: mapped.y};
  if (![guest.x, guest.y].every(safe) || !inside(guest, area)) fail('public mapping outside guest play area/letterbox');
  // One integer guest pixel is the explicit inverse tolerance. No clamping,
  // centering fallback, or retry when downscaling makes a point unreachable.
  if (request.space === 'guest' && (Math.abs(guest.x - request.x) > 1 || Math.abs(guest.y - request.y) > 1))
    fail('guest inverse roundtrip exceeds one integer pixel');
  const receipt = {request: {space: request.space, unit: request.unit || 'pixels', x: request.x, y: request.y}, client,
    cssCanvas: {x: client.x - input.left, y: client.y - input.top}, backing, guest,
    inverseTolerance: 1, geometry: {input, output: shown, contentRect: rect, transform, viewport, guestArea: area,
      viewMode: typeof renderer.viewMode === 'string' ? renderer.viewMode : null,
      viewportWidth: innerWidth, viewportHeight: innerHeight, dpr: devicePixelRatio}};
  if (!positive(devicePixelRatio)) fail('unsafe DPR');
  if (previous) {
    if (c !== previous.input || output !== previous.output || JSON.stringify(receipt) !== JSON.stringify(previous.receipt))
      fail('stale geometry/canvas replacement; review again');
    return receipt;
  }
  return {input: c, output, receipt};
}

async function reviewCanvasPoint(page, request) {
  if (page.isClosed()) throw Error('browser-canvas-point: page inactive');
  // Keep the reviewed request stable even if the caller reuses its object.
  request = request && {space: request.space, x: request.x, y: request.y, unit: request.unit};
  const guard = await page.evaluateHandle(collectCanvasPoint, request, null);
  let disposed = false;
  try {
    const receipt = await page.evaluate(s => s.receipt, guard);
    return {receipt,
      async verify() {
        if (disposed || page.isClosed()) throw Error('browser-canvas-point: review inactive');
        return page.evaluate(collectCanvasPoint, request, guard);
      },
      async dispose() { if (!disposed) { disposed = true; await guard.dispose(); } },
    };
  } catch (error) { await guard.dispose(); throw error; }
}

// Revalidate immediately before the existing caller sends trusted input.
// CDP validation and CDP input are separate commands, not an atomic DOM lock.
async function withCanvasPoint(page, request, dispatch) {
  const review = await reviewCanvasPoint(page, request);
  try { return await dispatch(await review.verify()); }
  finally { await review.dispose(); }
}

module.exports = {reviewCanvasPoint, withCanvasPoint, collectCanvasPoint};
