'use strict';

const assert = require('node:assert/strict');
const { parseKey, sendKey, relativeGuestClick } = require('../tools/profile-web-frames');

(async () => {
  const events = [];
  const renderer = {
    _mouseX: 320, _mouseY: 240,
    handleRelativeMouseMove(dx, dy, options) {
      events.push(['move', dx, dy, options]);
      this._mouseX += dx;
      this._mouseY += dy;
    },
    _unmapExclusiveInputPoint(x, y) { return { x: x * 2, y: y * 2 }; },
    handleMouseDown(x, y, button) { events.push(['down', x, y, button]); },
    handleMouseUp(x, y, button) { events.push(['up', x, y, button]); },
    handleKeyDown(vk) { events.push(['vk-down', vk]); },
    handleKeyUp(vk) { events.push(['vk-up', vk]); },
    handleKeyPress(ch) { events.push(['char', ch]); },
  };
  global.sharedRenderer = renderer;
  const page = {
    evaluate: async (fn, ...args) => fn(...args),
    focus: async selector => events.push(['focus', selector]),
    keyboard: {
      down: async key => events.push(['physical-down', key]),
      up: async key => events.push(['physical-up', key]),
    },
  };
  const wait = async ms => events.push(['wait', ms]);
  const n = parseKey('KeyN');
  await sendKey(page, n, true);
  await sendKey(page, n, false);
  const legacy = parseKey('0x54/0x74');
  await sendKey(page, legacy, true, true);
  await sendKey(page, legacy, false);
  await relativeGuestClick(page, -120, 0, 0.4, wait);
  assert.deepEqual(events, [
    ['focus', '#screen'], ['physical-down', 'KeyN'], ['physical-up', 'KeyN'],
    ['vk-down', 84], ['char', 116], ['vk-up', 84],
    ['move', -120, 0, { guestCounts: true }], ['wait', 400],
    ['down', 400, 480, 1], ['wait', 400], ['up', 400, 480, 1], ['wait', 400],
  ]);
  console.log('PASS profile named keyboard and relative click input');
})().catch(error => { console.error(error); process.exitCode = 1; });
