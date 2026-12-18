'use strict';

// Hardware input reaches the owning common-dialog pump. A mouse press must
// focus its hit child; a keyboard message still belongs to the current focus.
const assert = require('node:assert/strict');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { bootRenderHarness } = require('./render-helper');
const extraWat = String.raw`
  (func (export "t_open") (param $text i32) (param $stack i32) (param $ret i32)
    (i32.store offset=16 (global.get $reg_base) (local.get $stack))
    (call $gs32 (local.get $stack) (local.get $ret))
    (call $handle_MessageBoxA (i32.const 0) (local.get $text) (local.get $text)
      (i32.const 4) (i32.const 0) (i32.const 0)))
  (func (export "t_child") (param $dlg i32) (param $id i32) (result i32)
    (call $ctrl_find_by_id (local.get $dlg) (local.get $id)))
`;
(async () => {
  let edge, last;
  const h = await bootRenderHarness({ extraWat, fonts: 'none', extraHostOverrides: {
    check_input: () => { last = edge; edge = null; return last ? last.msg | (last.wp << 16) : 0; },
    check_input_hwnd: () => last?.hwnd || 0,
    check_input_lparam: () => last?.lp || 0,
  } });
  const e = h.exports;
  const pe = require('./test-sims-child-mount-native.cjs').untitledModal();
  new Uint8Array(h.memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));
  const text = e.guest_alloc(16), stack = e.guest_alloc(4096) + 2048, ret = e.guest_alloc(16);
  for (const [i, byte] of Buffer.from('Question\0').entries()) e.guest_write8(text + i, byte);
  e.guest_write8(ret, 0xeb); e.guest_write8(ret + 1, 0xfe);
  const pump = () => { e.clear_yield(); e.run(1000); };
  e.t_open(text, stack, ret);
  const dlg = e.modal_dialog_hwnd(), yes = e.t_child(dlg, 6), no = e.t_child(dlg, 7);
  assert(dlg && yes && no);
  for (let i = 0; i < 32 && e.get_yield_reason() !== 15; i++) pump();
  assert.equal(e.get_focus_hwnd(), yes, 'Yes starts focused');
  edge = { hwnd: no, msg: 0x100, wp: 32 }; pump();
  assert.equal(e.button_get_flags(no) & 1, 0, 'unfocused keyboard target cannot press No');
  assert.equal(e.modal_dialog_hwnd(), dlg);
  edge = { hwnd: no, msg: 0x201, wp: 1, lp: (5 << 16) | 5 }; pump();
  assert.equal(e.button_get_flags(no) & 1, 1, 'queued mouse down presses the unfocused button');
  assert.equal(e.get_focus_hwnd(), no, 'BUTTON takes focus on the owning actor');
  edge = { hwnd: no, msg: 0x202, wp: 0, lp: (5 << 16) | 5 }; pump();
  pump();
  assert.equal(e.modal_dialog_hwnd(), 0, 'matching release completes the real dialog');
  assert.equal(e.get_eax(), 7, 'MessageBox caller receives IDNO');
  assert.equal(e.get_esp(), stack + 20, 'parked API consumes its actual stack frame');
  console.log('PASS queued common-modal mouse focuses and activates No; keyboard focus and API return preserved');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
