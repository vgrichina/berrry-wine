#!/usr/bin/env node
'use strict';
const assert = require('assert/strict');
const { VirtualFS, createFilesystemImports } = require('../lib/filesystem');

// Node host-import harness: ordinary linear memory, no guest WASM execution.
// Save menus must be able to finish one enumeration while another stays live.
const memory = new ArrayBuffer(4096);
const bytes = Buffer.from(memory);
const vfs = new VirtualFS();
let loads = 0;
for (const name of ['profile2.dat', 'slot2.sav', 'profile1.dat', 'slot1.sav']) {
  vfs.setLazyFile('C:\\game\\' + name, {
    size: 3,
    load() {
      loads++;
      throw new Error('save enumeration must not load file content');
    },
  });
}
const host = createFilesystemImports({ vfs, getMemory: () => memory });
const patternA = 0x100, patternW = 0x200;
const outA = 0x400, outW = 0x800;
bytes.set(Buffer.from('C:\\game\\*.sav\0', 'latin1'), patternA);
bytes.set(Buffer.from('C:\\game\\*.dat\0', 'utf16le'), patternW);
function nameAt(out, expected, encoding) {
  const literal = Buffer.from(expected + '\0', encoding);
  assert.deepEqual(bytes.subarray(out + 44, out + 44 + literal.length), literal,
    `find-data filename must be ${expected}`);
}

try {
  const a = host.fs_find_first_file(patternA, outA, 0);
  assert.notEqual(a >>> 0, 0xffffffff, 'A search opens');
  nameAt(outA, 'slot1.sav', 'latin1');
  const w = host.fs_find_first_file(patternW, outW, 1);
  assert.notEqual(w >>> 0, 0xffffffff, 'W search opens');
  assert.notEqual(a, w, 'simultaneous searches have distinct handles');
  nameAt(outW, 'profile1.dat', 'utf16le');
  assert.equal(vfs.findHandles.size, 2);

  assert.equal(host.fs_find_next_file(a, outA, 0), 1);
  nameAt(outA, 'slot2.sav', 'latin1');
  assert.equal(host.fs_find_next_file(a, outA, 0), 0, 'A exhausts first');
  assert.equal(host.fs_find_close(a), 1, 'A closes before W final entry');
  assert.equal(vfs.findHandles.size, 1);
  assert(vfs.findHandles.has(w), 'closing A preserves the W handle');

  assert.equal(host.fs_find_next_file(w, outW, 1), 1);
  nameAt(outW, 'profile2.dat', 'utf16le');
  assert.equal(host.fs_find_next_file(w, outW, 1), 0, 'W exhausts');
  assert.equal(host.fs_find_next_file(w, outW, 1), 0, 'W stays exhausted');
  assert.equal(host.fs_find_close(w), 1);
  assert.equal(vfs.findHandles.size, 0, 'both search handles are released');
  assert.equal(loads, 0, 'enumeration is metadata-only');
} finally {
  // Keep the fixture clean even when an assertion fails midway through it.
  for (const handle of vfs.findHandles.keys()) host.fs_find_close(handle);
}
console.log('PASS filesystem A/W save-search handle isolation, final entry, exhaustion and cleanup');
