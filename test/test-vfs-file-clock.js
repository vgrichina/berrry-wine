'use strict';
// Unit tier by tools/test-tiers.js filename convention. No guest or build.
//
// File times are guest-visible (FindFirstFile/FindNextFile, GetFileTime,
// GetFileInformationByHandle). They used to be stamped from Date.now() when an
// entry was mounted, first enumerated or written, so two CLI runs of one
// script handed the guest different times: Age of Empires' FindNextFile over
// the fonts directory returned a new arial.ttf FILETIME on every run, and runs
// at --uop-opt=0x6ffdb7 split at batch 11 (docs/re-notes/age-of-empires.md).
// Every stamp now comes from the VFS clock, which createFilesystemImports binds
// to the process's guest calendar.
const assert = require('assert/strict');
const { VirtualFS, createFilesystemImports } = require(process.argv[2] || '../lib/filesystem'); // a path argument runs it against another copy

const EPOCH = 116444736000000000n;
const ft = ms => {
  const v = EPOCH + BigInt(ms) * 10000n;
  return { lo: Number(v & 0xffffffffn), hi: Number(v >> 32n) };
};
const PIN = Date.parse('1999-06-01T12:00:00Z');

// The host wall clock moves on every read; nothing may reach the guest from it.
const realNow = Date.now;
let wall = Date.parse('2026-11-30T19:00:00Z');
Date.now = () => (wall += 7919);
try {
  let calendar = PIN;
  const vfs = new VirtualFS();
  const ctx = { vfs, getMemory: () => new ArrayBuffer(4096), calendarClock: { now: () => calendar } };
  createFilesystemImports(ctx);
  assert.equal(typeof vfs.fileClock, 'function', 'createFilesystemImports binds the guest calendar');

  vfs.ensureParentDirs('c:\\windows\\fonts\\placeholder');
  vfs.setLazyFile('c:\\windows\\fonts\\arial.ttf', { size: 3, load: () => new Uint8Array(3) });
  // An entry mounted without times is stamped when it is first enumerated.
  vfs.files.set(vfs._normPath('c:\\windows\\fonts\\cour.ttf'), { data: new Uint8Array(1), attrs: 0x20 });

  calendar = PIN + 1500; // guest time passes between mount and enumeration
  const first = vfs.findFirstFile('c:\\windows\\fonts\\*.ttf');
  const seen = new Map();
  for (let e = first.entry; e; e = vfs.findNextFile(first.handle)) seen.set(e.name.toLowerCase(), e);
  vfs.findClose(first.handle);
  assert.deepEqual(seen.get('arial.ttf').lastWriteTime, ft(PIN), 'mount stamp is the calendar at mount');
  assert.deepEqual(seen.get('arial.ttf').creationTime, ft(PIN));
  assert.deepEqual(seen.get('cour.ttf').lastWriteTime, ft(PIN + 1500), 'enumeration stamp is the calendar then');
  assert.deepEqual(seen.get('cour.ttf').lastAccessTime, ft(PIN + 1500));

  // Creating and writing a file stamps the calendar too.
  calendar = PIN + 4000;
  const h = vfs.createFile('c:\\save.dat', 0xc0000000, 2);
  assert.ok(h > 0);
  calendar = PIN + 9000;
  vfs.writeFile(h, Uint8Array.of(1, 2, 3), 3);
  const entry = vfs.fileEntry(vfs.handles.get(h));
  assert.deepEqual(entry.creationTime, ft(PIN + 4000));
  assert.deepEqual(entry.lastWriteTime, ft(PIN + 9000));

  // A VFS with no imports bound (tools, staging) still follows Date.now().
  const bare = new VirtualFS();
  bare.setLazyFile('c:\\x.bin', { size: 1, load: () => new Uint8Array(1) });
  const stamped = bare.files.get(bare._normPath('c:\\x.bin')).lastWriteTime;
  assert.notDeepEqual(stamped, ft(PIN));
} finally {
  Date.now = realNow;
}
console.log('PASS  VFS file times follow the guest calendar, not the host wall clock');
