'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {literalRequires, literalClosure} = require('./literal-require-closure.cjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'literal-closure-'));
try {
  const source = "// inspect src/*.wat without treating this as a block\n" +
    "const owner = require('./owner');\n/* real comment */\nrequire('./tail');\n";
  assert.deepEqual(literalRequires(source), ['./owner', './tail']);
  fs.writeFileSync(path.join(dir, 'entry.cjs'), source);
  fs.writeFileSync(path.join(dir, 'owner.js'), "require('./leaf.json');require('./entry.cjs');");
  fs.writeFileSync(path.join(dir, 'leaf.json'), '{}');
  fs.writeFileSync(path.join(dir, 'tail.js'), "require('node:fs');");
  const closure = literalClosure([path.join(dir, 'entry.cjs')]);
  assert.equal(closure.files.length, 4);
  assert.deepEqual(closure.unresolved, []);
  // Exercise the real CLI closure, without executing the CLI or scanning trees.
  const actual = literalClosure([path.resolve(__dirname, '../test/run.js')]);
  assert(actual.files.includes(path.resolve(__dirname, '../test/cli-wave-callback-owner.js')));
  console.log(JSON.stringify({pass: true, commentCase: true, cliWaveOwner: true,
    actualFiles: actual.files.length, unresolved: actual.unresolved}));
} finally {
  fs.rmSync(dir, {recursive: true, force: true});
}
