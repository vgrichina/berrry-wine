'use strict';

// Borland's 16-bit DPMI hosts (DPMI16BI.OVL under Tyrian 2000, DPMI.000 under
// Jazz Jackrabbit) classify the machine by INT 1Ah AH=04h: with CX zeroed
// first, a century of 19h/20h means an AT RTC, and an AT then needs VCPI or
// its BIOS checksum in the host's DPMIINST table, else "DPMI error (4004):
// unrecognized hardware, run DPMIINST". Any other answer takes the host's
// generic entry. The toy VM has no RTC date, and answering one stopped Tyrian
// 2000 at once. AH=02h (the RTC time) is answered.
//
// The COM below asks exactly what the host asks (xor cx,cx; mov ah,4;
// int 1Ah; cmp ch,19h / cmp ch,20h), then AH=02h, and stores the results.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runDos } = require('../tools/toyvm/run-dos');

const com = Buffer.from([
  0xb4, 0x04, 0x31, 0xc9, 0xcd, 0x1a,          // mov ah,4; xor cx,cx; int 1Ah
  0x89, 0x0e, 0x00, 0x02,                      // mov [200h],cx
  0xb4, 0x02, 0xcd, 0x1a,                      // mov ah,2; int 1Ah
  0x89, 0x0e, 0x02, 0x02, 0x89, 0x16, 0x04, 0x02, // mov [202h],cx; mov [204h],dx
  0x9c, 0x58, 0xa3, 0x06, 0x02,                // pushf; pop ax; mov [206h],ax
  0xb8, 0x00, 0x4c, 0xcd, 0x21,                // mov ax,4C00h; int 21h
]);

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toyvm-rtc-'));
  const exe = path.join(dir, 'RTC.COM');
  fs.writeFileSync(exe, com);
  const r = await runDos({ exe, pspSeg: 0x1000, loadSeg: 0x1000,
    budget: 100000, seconds: 10, sound: false, log() {} });
  const v = new DataView(r.vm.mem.buffer);
  const w = o => v.getUint16(0x10000 + o, true);
  const century = w(0x200) >> 8;
  assert.ok(century !== 0x19 && century !== 0x20,
    `AH=04h century ${century.toString(16)}h would send Borland's DPMI hosts to their AT table (error 4004)`);
  assert.equal(w(0x206) & 1, 0, 'AH=02h answers with CF clear');
  const bcdOk = b => (b >> 4) < 10 && (b & 15) < 10;
  const ch = w(0x202) >> 8, cl = w(0x202) & 255, dh = w(0x204) >> 8;
  assert.ok(bcdOk(ch) && ch < 0x24 && bcdOk(cl) && cl < 0x60 && bcdOk(dh) && dh < 0x60,
    `AH=02h time in BCD: ${ch.toString(16)}:${cl.toString(16)}:${dh.toString(16)}`);
  console.log('PASS test-toyvm-borland-rtc-route: no RTC century (Borland DPMI hosts take their generic entry), RTC time in BCD');
})().catch(e => { console.error(e); process.exit(1); });
