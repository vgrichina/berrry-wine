'use strict';
const assert = require('node:assert/strict');
const { closeProfileBrowser } = require('../tools/profile-web-frames');

(async () => {
  const events = [];
  global.shell = { releaseForPageHide: () => events.push('retire') };
  const page = { evaluate: async fn => fn() };
  const browser = {
    close: async () => { events.push('close'); assert.equal(events[0], 'retire'); },
    process: () => ({ kill: () => events.push('kill') }),
  };
  await closeProfileBrowser(browser, page, 10);
  assert.deepEqual(events, ['retire', 'close']);
  events.length = 0;
  const hung = { ...browser, close: () => new Promise(() => {}) };
  await closeProfileBrowser(hung, page, 10);
  assert.deepEqual(events, ['retire', 'kill']);
  console.log('PASS profile retires guests before closing and bounds a hung close');
})().catch(error => { console.error(error); process.exitCode = 1; });
