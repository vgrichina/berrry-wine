'use strict';
// The historical runner and 13-exports.wat that tools/maelstrom-head-yield-observer.cjs
// pins (RUNNER / EXPORTS) are archived, byte-exact, in tracked evidence. The
// tests used to demand them as argv paths, so a bare run (CI) died on
// readFileSync(undefined) (issue #43). Explicit paths still win; the tool
// itself verifies both SHA-256 pins either way.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const EVIDENCE = path.join(__dirname, '..', '..', 'docs', 're-notes', 'maelstrom-breakpoint-boundary-audit-20261024');
const archived = name => zlib.gunzipSync(fs.readFileSync(path.join(EVIDENCE, name + '.gz'))).toString('utf8');

module.exports = function pinnedInputs(argv = process.argv) {
  return {
    runner: argv[2] ? fs.readFileSync(argv[2], 'utf8') : archived('historical-runner.js'),
    exportsSource: argv[3] ? fs.readFileSync(argv[3], 'utf8') : archived('historical-13-exports.wat'),
  };
};
