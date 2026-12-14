'use strict';

// Read-only scalars for public CLI eval. No guest calls (including clocks),
// event copies, canvas serialization, or assumptions about Map iteration.
function readWindowState(renderer, limit = 32) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 64)
    throw new TypeError('window limit must be 1..64');
  const own = (o, k) => {
    if (o == null) return undefined;
    const d = Object.getOwnPropertyDescriptor(o, k);
    if (d && !Object.hasOwn(d, 'value')) throw new TypeError('accessor field: ' + k);
    return d?.value;
  };
  const number = (v, name, lo = -2147483648, hi = 2147483647) => {
    if (v === undefined) return null;
    if (!Number.isSafeInteger(v) || v < lo || v > hi) throw new TypeError('invalid ' + name);
    return v;
  };
  const object = o => o !== null && typeof o === 'object' &&
    [Object.prototype, null].includes(Object.getPrototypeOf(o));
  if (renderer == null) return { status: 'unavailable', windows: null };
  if (typeof renderer !== 'object') throw new TypeError('renderer unavailable');
  const windows = own(renderer, 'windows');
  if (!object(windows)) throw new TypeError('windows must be a plain object');
  const names = Object.keys(windows);
  if (names.length > limit) throw new RangeError('window collection exceeds limit');
  // Validate descriptors before Object.values can invoke any collection getter.
  for (const k of names) if (!object(own(windows, k))) throw new TypeError('invalid window');
  const rows = Object.values(windows).map(w => {
    const row = {};
    for (const k of ['hwnd', 'x', 'y', 'w', 'h'])
      row[k] = number(own(w, k), k, k === 'hwnd' || k === 'w' || k === 'h' ? 0 : -2147483648,
        k === 'hwnd' ? 0xffffffff : 2147483647);
    for (const k of ['visible', 'isChild']) {
      const v = own(w, k);
      if (v !== undefined && typeof v !== 'boolean') throw new TypeError('invalid ' + k);
      row[k] = v ?? null;
    }
    const title = own(w, 'title');
    if (title !== undefined && typeof title !== 'string') throw new TypeError('invalid title');
    row.title = title === undefined ? null : title.slice(0, 160);
    row.titleTruncated = typeof title === 'string' && title.length > 160;
    return row;
  });
  const canvas = own(renderer, 'canvas'), queue = own(renderer, 'inputQueue');
  if (queue !== undefined && !Array.isArray(queue)) throw new TypeError('invalid input queue');
  const keys = own(renderer, '_physicalKeys');
  let heldKeys = null;
  if (keys !== undefined) {
    if (!object(keys) || Object.keys(keys).length > 256) throw new TypeError('invalid physical keys');
    heldKeys = [];
    for (const k of Object.keys(keys)) {
      const v = own(keys, k);
      if (!/^(0|[1-9][0-9]{0,2})$/.test(k) || +k > 255 || typeof v !== 'boolean')
        throw new TypeError('invalid physical key');
      if (v) heldKeys.push(+k);
    }
    heldKeys.sort((a, b) => a - b);
  }
  const foreground = own(renderer, '_diForegroundWindow');
  if (foreground != null && !Object.values(windows).includes(foreground))
    throw new TypeError('foreground window outside collection');
  return { status: rows.length ? 'available' : 'empty', windows: rows,
    currentHwnd: foreground == null ? null : number(own(foreground, 'hwnd'), 'current HWND', 0, 0xffffffff),
    canvas: canvas == null ? null : {
      // RasterCanvas's documented dimensions are prototype getters.
      width: number(canvas.width, 'canvas width', 1, 32768),
      height: number(canvas.height, 'canvas height', 1, 32768) },
    mouse: { x: number(own(renderer, '_mouseX'), 'mouse x'),
      y: number(own(renderer, '_mouseY'), 'mouse y'),
      buttons: number(own(renderer, '_mouseButtonsMask'), 'mouse buttons', 0, 127) },
    heldKeys, inputQueue: queue === undefined ? null : number(queue.length, 'queue length', 0, 65536) };
}

// This exact function body executes in test/run.js's public control evaluator.
const stateCode = '(' + readWindowState.toString() + ')(renderer)';
module.exports = { readWindowState, stateCode };
