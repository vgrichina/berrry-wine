#!/usr/bin/env node
'use strict';

// Real DOM bridge + renderer mapper, with no browser or guest allocation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { installInputHandlers } = require('../lib/renderer-input');
class Renderer {}
installInputHandlers(Renderer);
function target() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) { listeners.set(type, fn); },
    removeEventListener(type, fn) { if (listeners.get(type) === fn) listeners.delete(type); },
    emit(type, e) { listeners.get(type)?.(e); },
  };
}
const window = target();
const document = Object.assign(target(), {
  body: {}, documentElement: {}, getElementById: () => null,
  querySelectorAll: () => [], elementFromPoint: () => null,
});
let bounds = { left: 10, top: 20, width: 640, height: 480 };
let fit = 'contain';
let position = '50% 50%';
const canvas = Object.assign(target(), {
  width: 640, height: 480, style: {}, classList: { toggle() {} },
  getBoundingClientRect: () => bounds, setAttribute() {}, focus() {},
});
document.activeElement = canvas;
const renderer = new Renderer();
renderer.canvas = canvas;
renderer.windows = {};
const calls = [];
for (const [name, kind] of [['handleMouseMove', 'move'], ['handleMouseDown', 'down'],
  ['handleMouseUp', 'up'], ['handleWheel', 'wheel']]) {
  renderer[name] = (x, y) => {
    const point = renderer._mapExclusiveInputPoint(x, y);
    calls.push([kind, point.x, point.y]);
  };
}
renderer.handleMenuHover = () => {};
const context = {
  window, document, console, module: { exports: {} },
  getComputedStyle: () => ({ objectFit: fit, objectPosition: position }),
  setInterval: () => 1, clearInterval() {},
  setTimeout: () => 1, clearTimeout() {},
};
vm.runInNewContext(fs.readFileSync(require.resolve('../lib/browser-input'), 'utf8'), context);
context.module.exports.wireCanvasInput(canvas, renderer, {
  runningApps: [{ relativeMouse: false, wine: { running: true } }],
});
function event(x, y) {
  return { clientX: x, clientY: y, button: 0, buttons: 1,
    preventDefault() {}, stopPropagation() {}, deltaY: 1 };
}
function check(x, y, expected, label) {
  calls.length = 0;
  canvas.onmousemove(event(x, y));
  canvas.onmousedown(event(x, y));
  window.emit('mousemove', event(x, y));
  window.emit('mouseup', event(x, y));
  canvas.emit('wheel', event(x, y));
  assert.deepEqual(calls, ['move', 'down', 'move', 'up', 'wheel'].map(k => [k, ...expected]), label);
}
check(170, 140, [160, 120], 'matching aspect');
bounds = { left: 110, top: 70, width: 1000, height: 480 };
check(450, 190, [160, 120], 'resize adds 180 CSS pixels of horizontal letterbox');
bounds = { left: 30, top: 90, width: 320, height: 600 };
check(110, 330, [160, 120], 'tall CSS box contains a 320x240 image at y=270');
canvas.width = 1280;
canvas.height = 960;
check(110, 330, [320, 240], 'backing resize reads new dimensions without cached bounds');
canvas.width = 640;
canvas.height = 480;
position = '0% 100%';
check(110, 510, [160, 120], 'computed object-position anchors contained output');
position = '50% 50%';
// The separate presentation output has its own intrinsic aspect and bounds.
renderer.presentationFilter = {};
renderer.presentationCanvas = Object.assign({}, canvas, {
  width: 1200, height: 900,
  getBoundingClientRect: () => ({ left: 40, top: 50, width: 1000, height: 600 }),
});
renderer._exclusiveTransform = { srcX: 0, srcY: 0, srcW: 640, srcH: 480,
  dstX: 0, dstY: 0, dstW: 640, dstH: 480 };
for (const dpr of [1, 1.5, 2]) {
  window.devicePixelRatio = dpr;
  renderer.presentationCanvas.width = 800 * dpr;
  renderer.presentationCanvas.height = 600 * dpr;
  renderer._exclusivePresentationViewport = {
    nativeX: 0, nativeY: 0, nativeW: 640, nativeH: 480,
    outputW: 800 * dpr, outputH: 600 * dpr,
    dstX: 0, dstY: 0, dstW: 800 * dpr, dstH: 600 * dpr,
  };
  check(340, 200, [160, 120], `visible filtered output at DPR ${dpr}`);
}
renderer._directPresentation = true;
renderer._exclusiveTransform = null;
renderer._exclusivePresentationViewport = null;
check(110, 330, [160, 120], 'return to direct output uses logical canvas aspect');
fit = 'fill';
check(110, 240, [160, 120], 'ordinary stretched canvas retains existing mapping');
console.log('PASS browser contain coordinates: move, down, captured drag/up, wheel; resize, output and DPR transitions');
