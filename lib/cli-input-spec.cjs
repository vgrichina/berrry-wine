'use strict';

const fs = require('node:fs');
const MAX_INPUT_BYTES = 8 * 1024 * 1024;

// Transport only: the CLI's schedule parser owns all syntax and ordering.
// `args` is the runner's already combined argv + WINE_RUN_EXTRA_ARGS list,
// so inline options retain its first-occurrence precedence. `io` is a test seam.
function loadInputSpec(args, io = fs) {
  const files = args.filter(a => a === '--input-file' || a.startsWith('--input-file='));
  if (!files.length) {
    const inline = args.find(a => a.startsWith('--input='));
    return inline === undefined ? null : inline.slice('--input='.length);
  }
  if (files.length !== 1 || !files[0].startsWith('--input-file=') ||
      files[0].length === '--input-file='.length)
    throw new Error('--input-file requires one nonempty path, supplied once');
  if (args.some(a => a === '--input' || a.startsWith('--input=')))
    throw new Error('--input-file cannot be combined with --input');
  const filename = files[0].slice('--input-file='.length);
  const check = stat => {
    if (!stat.isFile()) throw new Error('--input-file requires a regular file');
    if (!Number.isFinite(stat.size) || stat.size > MAX_INPUT_BYTES)
      throw new Error(`--input-file exceeds ${MAX_INPUT_BYTES} bytes`);
  };
  check(io.statSync(filename));
  // Recheck the opened object. NONBLOCK also keeps a file replaced by a FIFO
  // between stat and open from waiting for a writer on Linux.
  const fd = io.openSync(filename, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK || 0));
  try {
    check(io.fstatSync(fd));
    const chunks = []; let size = 0;
    for (;;) {
      const chunk = Buffer.alloc(Math.min(64 * 1024, MAX_INPUT_BYTES + 1 - size));
      const count = io.readSync(fd, chunk, 0, chunk.length, null);
      if (!count) break;
      size += count;
      if (size > MAX_INPUT_BYTES) throw new Error(`--input-file exceeds ${MAX_INPUT_BYTES} bytes`);
      chunks.push(chunk.subarray(0, count));
    }
    check(io.fstatSync(fd));
    return Buffer.concat(chunks, size).toString('utf8');
  } finally {
    io.closeSync(fd);
  }
}

module.exports = { loadInputSpec, MAX_INPUT_BYTES };
