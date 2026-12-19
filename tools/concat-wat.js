#!/usr/bin/env node
// Emit build/combined.wat from the src/main.watx include list — literally the
// same list the real compile resolves, since the shipped wasm IS main.watx's
// (include ...) closure. A shell glob would be a second source of truth, and
// when it disagreed every function index in combined.wat would shift relative
// to the shipped module, so tools that map index->name (func-index.js) would
// start naming the wrong function.
//
// The source parts carry NO `(module ...)` wrapper of their own (Milestone 2.2
// of docs/watx-migration-plan.md): every src/*.wat fragment balances its own
// parentheses so it can be parsed independently, and tools/check-wat-fragments.js
// gates that. lib/compile-wat.js consumes bare top-level module fields directly,
// but the standard-WAT consumers of combined.wat (wat2wasm, check-parens,
// func-index, grep-for-structure) want a complete module, so the wrapper is
// added HERE, around the concatenation.
'use strict';

const fs = require('fs');
const path = require('path');
const { WAT_FILES } = require('../lib/wat-manifest');

const ROOT = path.join(__dirname, '..');
// Only this human-tool intermediate moves; compilation still reads main.watx.
// Relative opt-in paths resolve from the repository root, not the caller's cwd.
const outputPath = process.env.WINE_COMBINED_WAT;
if (outputPath !== undefined && (!outputPath.trim() || outputPath.includes('\0')))
  throw new Error('WINE_COMBINED_WAT must be a nonempty path without NUL bytes');
const OUT = path.resolve(ROOT, outputPath ?? 'build/combined.wat');
const skipOutput = process.env.WINE_SKIP_COMBINED_WAT;
if (skipOutput !== undefined && skipOutput !== '0' && skipOutput !== '1')
  throw new Error('WINE_SKIP_COMBINED_WAT must be 0 or 1');

// Reuse bounded buffers; never retain source snapshots or a temporary output.
async function* chunks() {
  yield Buffer.from('(module\n');
  for (const file of WAT_FILES) {
    // Streams keep these reads visible to build-read-counter.js as well.
    yield* fs.createReadStream(path.join(ROOT, 'src', file), { highWaterMark: 64 * 1024 });
  }
  yield Buffer.from(')\n');
}

// Refuse symlinks (including dangling ones) and nonregular outputs. NONBLOCK
// lets fstat reject a FIFO without waiting for its other end. Never truncate
// before checking the opened descriptor; never follow a foreign target.
function openOutput(flags) {
  const fd = fs.openSync(OUT, flags | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  if (!fs.fstatSync(fd).isFile()) {
    fs.closeSync(fd);
    throw new Error('combined.wat output must be a regular file');
  }
  return fd;
}

async function identical() {
  let fd;
  try { fd = openOutput(fs.constants.O_RDONLY); }
  catch (e) { if (e.code === 'ENOENT') return false; throw e; }
  try {
    const buffer = Buffer.allocUnsafe(64 * 1024);
    for await (const chunk of chunks()) {
      let offset = 0;
      while (offset < chunk.length) {
        const n = fs.readSync(fd, buffer, offset, chunk.length - offset, null);
        if (!n) return false;
        offset += n;
      }
      if (!chunk.equals(buffer.subarray(0, chunk.length))) return false;
    }
    return fs.readSync(fd, buffer, 0, 1, null) === 0;
  } finally { fs.closeSync(fd); }
}

async function main() {
  if (skipOutput === '1') {
    console.log(`Skipped optional combined WAT: ${path.relative(ROOT, OUT)} not refreshed ` +
      '(WINE_SKIP_COMBINED_WAT=1; existing text may be stale; use compiler facts)');
    return;
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const same = await identical();
  if (!same) {
    const out = openOutput(fs.constants.O_WRONLY | fs.constants.O_CREAT);
    try {
      fs.ftruncateSync(out, 0);
      for await (const chunk of chunks()) {
        let offset = 0;
        while (offset < chunk.length)
          offset += fs.writeSync(out, chunk, offset, chunk.length - offset);
      }
    } finally { fs.closeSync(out); }
  }
  console.log(`${same ? 'Unchanged' : 'Wrote'} ${path.relative(ROOT, OUT)} from ${WAT_FILES.length} parts ` +
    `(src/main.watx include order, (module ...) wrapper added here)`);
}
main();
