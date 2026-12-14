'use strict';

const {createHash} = require('node:crypto');

// Text-bearing anchors, excluding the software cursor destination. The caller
// supplies pixels; this module never opens an image, renders, or requests PNGs.
const regions = Object.freeze([[178, 5, 295, 110], [253, 130, 45, 27], [228, 280, 190, 60]].map(Object.freeze));
function digest(data) { return createHash('sha256').update(data).digest('hex'); }
function anchors(image) {
  if (image.width !== 640 || image.height !== 480 || image.data.length !== 640 * 480 * 4)
    throw Error('menu template must be 640x480 RGBA');
  return regions.map(([x, y, w, h]) => {
    const hash = createHash('sha256');
    for (let j = y; j < y + h; j++) hash.update(image.data.subarray((j * 640 + x) * 4, (j * 640 + x + w) * 4));
    return hash.digest('hex');
  });
}
function readAnchors(canvas) {
  return regions.map(([x, y, w, h]) => digest(canvas.getContext('2d').getImageData(x, y, w, h).data));
}

// One caller-owned instance, one installation, no rearm. safeBoundary must
// establish that no guest run is on the stack. readState is read-only and must
// authenticate the live main/consumer instances and post-init guest fields.
function install({enabled = false, inputEnabled = true, renderer, template, readState, safeBoundary,
  defer = queueMicrotask, onAccepted = () => {}, maxCandidates = 64, maxMatches = 8,
  requireFrontendAck = false, frontendAckTimeoutMs = 3000, target,
  frontendTarget} = {}) {
  const start = target?.start ?? [320, 240], point = target?.point ?? [320, 143];
  for (const p of [start, point]) if (!Array.isArray(p) || p.length !== 2 ||
      !p.every((v, i) => Number.isInteger(v) && v >= 0 && v < (i ? 480 : 640)))
    throw Error('frame controller target');
  const motionRecords = Number(start[0] !== point[0]) + Number(start[1] !== point[1]);
  if (!motionRecords) throw Error('frame controller target requires motion');
  if (frontendTarget && (!requireFrontendAck || !['tile', 'callback'].every(k =>
      Number.isSafeInteger(frontendTarget[k]) && frontendTarget[k] > 0 && frontendTarget[k] <= 0xffffffff)))
    throw Error('frame controller frontend target');
  // Copy caller data: a later mutation cannot retarget an installed gesture.
  const from = start.slice(), to = point.slice(), expectedFrontend = frontendTarget && {...frontendTarget};
  if (requireFrontendAck && (!Number.isSafeInteger(frontendAckTimeoutMs) ||
      frontendAckTimeoutMs < 1 || frontendAckTimeoutMs > 10000)) throw Error('frontend acknowledgement timeout');
  if (!Number.isSafeInteger(maxCandidates) || maxCandidates < 0 || maxCandidates > 64 ||
      !Number.isSafeInteger(maxMatches) || maxMatches < 0 || maxMatches > 8) throw Error('frame controller cap');
  let phase = enabled ? 'waiting' : 'off', reason = null, candidates = 0, matched = 0, pending = false;
  let lastSequence = 0, owner = null, moved = null, pressed = null, released = null, closed = false;
  const events = [], frames = [];
  let previous, descriptor, wrapper, restored = null;
  let downSequence = null, releaseTimer = null;
  function snapshot() { return {phase, reason, candidates, matched, pending, events: events.slice(), frames: frames.slice(), restored, closed}; }
  function stop(why) { reason ||= why; phase = 'stopped'; }
  // The binding supplies read-only, authenticated executed receipts. A physical
  // DI receipt, held mask (cleared by action consumption), or a later screen
  // sample cannot substitute for this same-gesture callback entry/return pair.
  function acknowledged(s) {
    const a = s.frontendAck;
    return a?.authenticated === true && a.instance === owner && a.downSequence === downSequence &&
      Number.isSafeInteger(a.cycle) && a.cycle > 0 && a.type === 5 && a.action === 1 &&
      Number.isSafeInteger(a.tile) && a.tile > 0 && Number.isSafeInteger(a.callback) && a.callback > 0 &&
      Number.isSafeInteger(a.entrySequence) && a.entrySequence > 0 &&
      Number.isSafeInteger(a.returnSequence) && a.returnSequence > a.entrySequence &&
      Number.isInteger(a.flagAtEntry) && a.flagAtEntry >= 0 && a.flagAtEntry <= 255 &&
      Number.isInteger(a.indexAtEntry) && a.indexAtEntry >= 0 && a.indexAtEntry <= 0xffffffff &&
      (expectedFrontend ? a.tile === expectedFrontend.tile && a.callback === expectedFrontend.callback :
        ((a.flagAtEntry & 0x40) ? a.screen === 20 && a.index === 2 :
          a.screen === 2 && a.index === a.indexAtEntry));
  }
  function cleanupPress() {
    if (!pressed || released) return;
    const state = readState();
    if (safeBoundary() && same(state) && state.valid && state.live && state.buttons === 1) {
      const p = renderer._unmapExclusiveInputPoint(renderer._mouseX || 0, renderer._mouseY || 0);
      renderer.handleMouseUp(p.x, p.y, 1);
      events.push({kind: 'cleanup-up'});
      released = state;
    } else stop('pressed-reset-unavailable');
  }
  function close() {
    if (!closed) {
      clearTimeout(releaseTimer);
      // Reset only this controller's outstanding press at a safe host boundary.
      cleanupPress();
      closed = true;
      if (wrapper) {
        restored = renderer.observePresentationPublication === wrapper;
        if (restored) {
          if (descriptor) Object.defineProperty(renderer, 'observePresentationPublication', descriptor);
          else delete renderer.observePresentationPublication;
        }
      }
    }
    return snapshot();
  }
  if (!enabled) return {snapshot, close}; // No renderer access, callbacks, reads or hooks.
  if (!maxCandidates || !maxMatches) { stop('cap'); return {snapshot, close}; }
  if (!renderer || typeof renderer.observePresentationPublication !== 'function' ||
      typeof readState !== 'function' || typeof safeBoundary !== 'function' || typeof defer !== 'function')
    throw Error('frame controller owner');
  const expected = anchors(template), canvas = renderer.canvas;
  const neutral = s => s.buttons === 0 && s.queueEmpty && s.keysEmpty && s.ringHead === s.ringTail;
  const ready = s => s.valid && s.live && s.postInit && s.debugClear && s.instance &&
    s.bounds?.join(',') === '0,0,640,480';
  const same = s => !owner || s.instance === owner;
  function inspect(source) {
    if (candidates >= maxCandidates) { stop('candidate-cap'); return null; }
    candidates++;
    const hashes = readAnchors(source);
    return {hashes, menu: hashes.every((h, i) => h === expected[i])};
  }
  descriptor = Object.getOwnPropertyDescriptor(renderer, 'observePresentationPublication');
  previous = renderer.observePresentationPublication;
  wrapper = function(display, sequence) {
    const value = Reflect.apply(previous, this, arguments);
    if (closed || phase === 'stopped' || phase === 'done' || pending) return value;
    try {
      if (this !== renderer || renderer.observePresentationPublication !== wrapper) { stop('foreign-hook'); return value; }
      if (!Number.isSafeInteger(sequence) || sequence <= lastSequence) { stop('stale-frame'); return value; }
      lastSequence = sequence;
      // Exclusive fullscreen publishes its own source canvas. Authenticate
      // that maintained source and output against this instance's live record.
      const source = renderer._exclusivePresentationSource || canvas;
      const output = renderer.presentationCanvas || canvas;
      if (renderer.canvas !== canvas || renderer._currentDisplayRecord?.display !== display ||
          display.source !== source || (display.output !== canvas && display.output !== output) ||
          source.width !== 640 || source.height !== 480 ||
          display.output.width !== 640 || display.output.height !== 480) return value;
      const state = readState();
      if (!same(state)) { stop('stale-instance'); return value; }
      if (!ready(state)) return value;
      const proof = inspect(source); if (!proof) return value;
      if (phase === 'waiting' || phase === 'moving') {
        if (!proof.menu) { if (candidates === maxCandidates) stop('candidate-cap'); return value; }
        if (matched === maxMatches) { stop('matched-cap'); return value; }
        matched++;
      }
      if (!inputEnabled) return value;
      if (phase === 'waiting' && (!neutral(state) || state.x !== from[0] || state.y !== from[1])) return value;
      if (phase === 'moving' && (!neutral(state) || state.x !== to[0] || state.y !== to[1] ||
          !state.motionConsumed || state.ringHead !== moved.ringHead + motionRecords)) return value;
      if (phase === 'pressed' && (!state.downConsumed || state.guestPressed !== 1 ||
          state.buttons !== 1 || state.ringHead !== pressed.ringHead + 1 || state.ringTail !== state.ringHead)) return value;
      if (phase === 'pressed' && requireFrontendAck && !acknowledged(state)) return value;
      if (phase === 'released' && (!state.upConsumed || state.guestPressed !== 0 || !neutral(state) ||
          state.ringHead !== released.ringHead + 1)) return value;
      pending = true;
      const selectedPhase = phase;
      defer(() => {
        pending = false;
        if (closed || phase !== selectedPhase) return;
        try {
          if (renderer.observePresentationPublication !== wrapper) { stop('foreign-hook'); return; }
          if (!safeBoundary()) { stop('unsafe-boundary'); return; }
          if (renderer.canvas !== canvas || renderer._immutablePublicationSequence !== sequence ||
              renderer._currentDisplayRecord?.display !== display ||
              (renderer._exclusivePresentationSource || canvas) !== source) { stop('stale-frame'); return; }
          const current = readState();
          if (!same(current) || !ready(current)) { stop('stale-instance'); return; }
          if (phase === 'pressed' && requireFrontendAck && !acknowledged(current)) return;
          // Read the same small anchors at the boundary, before any input.
          const fresh = inspect(source); if (!fresh) return;
          if (fresh.hashes.some((h, i) => h !== proof.hashes[i])) { stop('stale-pixels'); return; }
          if (current.x !== state.x || current.y !== state.y || current.ringHead !== state.ringHead ||
              current.ringTail !== state.ringTail || current.buttons !== state.buttons) { stop('stale-state'); return; }
          const frame = {sequence, phase, menu: proof.menu, hashes: proof.hashes,
            state: {...current, instance: undefined}};
          frames.push(frame);
          if (phase === 'waiting') {
            owner = current.instance; moved = current; phase = 'moving';
            const dx = to[0] - current.x, dy = to[1] - current.y;
            events.push({kind: 'motion', dx, dy, sequence});
            renderer.handleRelativeMouseMove(dx, dy);
          } else if (phase === 'moving') {
            pressed = current; phase = 'pressed'; events.push({kind: 'down', sequence});
            downSequence = sequence;
            const p = renderer._unmapExclusiveInputPoint(renderer._mouseX || 0, renderer._mouseY || 0);
            renderer.handleMouseDown(p.x, p.y, 1);
            if (requireFrontendAck) {
              releaseTimer = setTimeout(() => {
                if (closed || released) return;
                stop('frontend-ack-timeout');
                try { cleanupPress(); } catch (error) { reason += ': ' + error.message; }
              }, frontendAckTimeoutMs);
              releaseTimer.unref?.();
            }
          } else if (phase === 'pressed') {
            clearTimeout(releaseTimer);
            released = current; phase = 'released'; events.push({kind: 'up', sequence});
            const p = renderer._unmapExclusiveInputPoint(renderer._mouseX || 0, renderer._mouseY || 0);
            renderer.handleMouseUp(p.x, p.y, 1);
          } else if (phase === 'released') { phase = 'done'; }
          // Only accepted actions/closure can serialize or save a PNG. The
          // caller can copy this current canvas now; no file roundtrip gates input.
          onAccepted(frame, source);
        } catch (error) { stop('controller-error: ' + error.message); }
      });
    } catch (error) { stop('controller-error: ' + error.message); }
    return value;
  };
  renderer.observePresentationPublication = wrapper;
  return {snapshot, close};
}

module.exports = {install, anchors, regions};
