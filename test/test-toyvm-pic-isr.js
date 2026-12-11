'use strict';

// The 8259 in-service register, as far as a guest can read it back.
//
// With the master PIC at its BIOS base of 08h, vector 8 is both IRQ0 and #DF.
// DOS/4GW tells them apart by sending OCW3 0Bh and testing the line's ISR bit
// (70:5220 in DOOM 1.9's kernel). The command port used to read 0 whatever
// was in service, so DOOM's own IRQ0 handler (DMX hooks the timer) was taken
// for a double fault, unwound as an error-code frame, and the dword above the
// IRET frame became EFLAGS -- VM bit and all. See docs/re-notes/doom.md.

const assert = require('assert');
const { Machine } = require('../tools/toyvm/dos');

const m = new Machine(new Uint8Array(1 << 20));
const isr = (port = 0x20) => { m.portOut(port, 0x0B, 8); return m.portIn(port, 8); };
const irr = (port = 0x20) => { m.portOut(port, 0x0A, 8); return m.portIn(port, 8); };

// Power-on: nothing in service, and the command port reads the IRR (0).
assert.strictEqual(m.portIn(0x20, 8), 0);
assert.strictEqual(isr(), 0);

// A delivered IRQ0 is in service; the IRR still reads nothing pending.
m.picDeliver(0x08);
assert.strictEqual(isr(), 0x01);
assert.strictEqual(irr(), 0x00);
// OCW3 with RR clear leaves the read selection alone.
m.portOut(0x20, 0x0B, 8); m.portOut(0x20, 0x08, 8);
assert.strictEqual(m.portIn(0x20, 8), 0x01);

// Non-specific EOI clears the highest-priority (lowest) line only.
m.picDeliver(0x09);
assert.strictEqual(isr(), 0x03);
m.portOut(0x20, 0x20, 8);
assert.strictEqual(isr(), 0x02);
// Specific EOI names its line.
m.picDeliver(0x08);
m.portOut(0x20, 0x61, 8);
assert.strictEqual(isr(), 0x01);
m.portOut(0x20, 0x20, 8);
assert.strictEqual(isr(), 0x00);

// A vector outside both PIC ranges is not a line (the timer's INT 1Ch path).
m.picDeliver(0x1C);
assert.strictEqual(isr(), 0x00);

// A slave line takes the cascade line with it; both chips EOI separately.
m.picDeliver(0x74);
assert.strictEqual(isr(0xA0), 0x10);
assert.strictEqual(isr(), 0x04);
m.portOut(0xA0, 0x20, 8); m.portOut(0x20, 0x20, 8);
assert.strictEqual(isr(0xA0), 0x00);
assert.strictEqual(isr(), 0x00);

// The host's own BIOS stub acknowledges a line it services, and leaves the
// PIC alone for a vector whose line is not in service (a CPU exception).
m.picDeliver(0x08);
m.picBiosEoi(0x0D);
assert.strictEqual(isr(), 0x01);
m.picBiosEoi(0x08);
assert.strictEqual(isr(), 0x00);

// Remapped by ICW1..ICW4: the in-service state and the read selection reset,
// and the lines follow the new base.
m.picDeliver(0x08);
m.portOut(0x20, 0x11, 8); m.portOut(0x21, 0x20, 8); m.portOut(0x21, 0x04, 8); m.portOut(0x21, 0x01, 8);
assert.strictEqual(m.portIn(0x20, 8), 0x00);
m.picDeliver(0x08);
assert.strictEqual(isr(), 0x00);
m.picDeliver(0x20);
assert.strictEqual(isr(), 0x01);

console.log('test-toyvm-pic-isr: ok');
