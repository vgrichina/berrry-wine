'use strict';
// Ordinary single-selection LISTBOX mouse tracking. The Open dialog consumes
// LBN_SELCHANGE to copy the selected filename into its edit control.
// https://learn.microsoft.com/en-us/windows/win32/controls/about-list-boxes
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const RegionMap = require('../lib/region-map.generated');

(async () => {
  const { exports:e, memory } = await bootRenderHarness();
  const lb = e.test_create_listbox(0, 0, 200, 100);
  const text = e.guest_alloc(64), wa = RegionMap.g2w(text, e.get_image_base());
  const bytes = new Uint8Array(memory.buffer);
  for (const word of ['alpha.txt', 'beta.txt', 'cedar.txt', 'delta.txt']) {
    bytes.fill(0, wa, wa + 64); bytes.set(Buffer.from(word), wa);
    e.send_message(lb, 0x180, 0, text);
  }
  const point = (x,y) => (x & 65535) | (y << 16);
  const current = () => e.send_message(lb, 0x188, 0, 0);
  function selection(row) {
    assert.equal(current(), row, 'public LB_GETCURSEL');
    for (let j=0;j<4;++j) assert.equal(e.send_message(lb,0x187,j,0), +(j===row), 'public LB_GETSEL');
    assert.equal(e.send_message(lb,0x190,0,0), -1, 'single GETSELCOUNT remains LB_ERR');
    assert.equal(e.send_message(lb,0x191,4,text), -1, 'single GETSELITEMS remains LB_ERR');
  }
  assert.equal(e.send_message(lb,0x87,0,0),129,'WANTARROWS | WANTCHARS');
  e.send_message(lb,0x201,1,point(15,8)); selection(0);
  assert.equal(e.get_authoritative_capture_hwnd(),lb,'press captures the list');
  e.send_message(lb,0x200,1,point(15,40)); selection(2);
  e.send_message(lb,0x200,1,point(25,43)); selection(2);
  e.send_message(lb,0x202,0,point(15,40));
  assert.equal(e.get_authoritative_capture_hwnd(),0,'button release ends tracking');
  e.send_message(lb,0x200,0,point(15,8)); selection(2);
  e.send_message(lb,0x200,1,point(15,8)); selection(2); // no new press
  e.send_message(lb,0x100,0x28,0); selection(3);
  e.send_message(lb,0x100,0x26,0); selection(2);
  e.send_message(lb,0x201,1,point(15,24)); selection(1);
  e.send_message(lb,0x200,1,point(-5,40)); selection(1);
  e.send_message(lb,0x200,1,point(15,-1)); selection(1);
  e.send_message(lb,0x200,1,point(205,40)); selection(1);
  e.send_message(lb,0x200,1,point(15,90)); selection(1); // empty row
  e.send_message(lb,0x200,1,point(15,8)); selection(0);
  e.send_message(lb,0x202,0,point(15,8));
  e.send_message(lb,0x201,1,point(15,24)); selection(1);
  e.release_capture();
  e.send_message(lb,0x200,1,point(15,40)); selection(1);
  e.send_message(lb,0x202,0,point(15,40));
  e.send_message(lb,0x201,1,point(15,24));
  e.wnd_destroy_tree(lb-1);
  assert.equal(e.get_authoritative_capture_hwnd(),0,'destroy releases tracking');
  console.log('PASS LISTBOX held mouse selection, queries, release, bounds and ordinary keys');
})().catch(e=>{console.error(e);process.exitCode=1;});
