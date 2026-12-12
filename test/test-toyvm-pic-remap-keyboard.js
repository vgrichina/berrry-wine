'use strict';

// IRQ1 follows a remapped master PIC, as the timer does (timerVector).
// CWSDPMI programs ICW2=88h and Quake hooks IRQ1 at 89h with DPMI 0205; the
// real-mode vector 9 stays the BIOS's. Keys were left for the BIOS path and
// Quake's menu never saw one. Unit test on the Machine: the vector a queued
// key goes out on, per PIC base, mask and CPU mode.

const assert = require('assert');
const { Machine } = require('../tools/toyvm/dos');
const isa = require('../tools/toyvm/isa');

function machine(cr0) {
  const m = new Machine(new Uint8Array(isa.GUEST_RAM_SIZE), { log() {} });
  m.setVmExports({ get_cr0: () => cr0, get_vm86: () => 0, set_linmask() {} });
  return m;
}
const press = m => m.keyDown(0x01, 0x1b);

{
  const m = machine(1);
  m.pic.base[0] = 0x88;
  press(m);
  assert.equal(m.keyboardIrq(), 0x89, 'protected mode, PIC at 88h: IRQ1 is 89h');
}
{
  const m = machine(1);
  m.pic.base[0] = 0x88; m.pic.imr[0] |= 2;
  assert.equal(m.remappedKeyboardVector(), 0, 'masked IRQ1 is not delivered there');
}
{
  const m = machine(0);
  m.pic.base[0] = 0x88;
  assert.equal(m.remappedKeyboardVector(), 0, 'real mode with 89h unhooked: no remapped delivery');
}
{
  const m = machine(1);
  assert.equal(m.remappedKeyboardVector(), 0, 'PIC at 08h: vector 9 rules unchanged');
}
{
  // The Sound Blaster's IRQ 7 follows the same remap.
  const m = machine(1);
  m.pic.base[0] = 0x88; m.pic.imr[0] &= ~0x80; m.sb.irqDue = true;
  assert.equal(m.sbIrq(), 0x8f, 'protected mode, PIC at 88h: SB IRQ 7 is 8Fh');
}
console.log('PASS test-toyvm-pic-remap-keyboard: IRQ1 and SB IRQ 7 at PIC base+n when remapped (protected mode or hooked), not when masked or at 08h');
