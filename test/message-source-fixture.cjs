'use strict';

// Shared signature scaffolding for the message source-extraction fixtures.
// Bodies under test remain verbatim production functions. Every external seam
// uses its actual declaration, including host imports, rather than a second ABI.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {WAT_FILES} = require('../lib/wat-manifest');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const sources = new Map(WAT_FILES.map(file => {
  const name = 'src/' + file;
  return [name, fs.readFileSync(path.join(root, name), 'utf8')];
}));
function imports(functions, defined, overrides = {}) {
  const current = [...sources].map(([file, source]) => overrides[file] ?? source);
  return [...new Set([...functions.matchAll(/\(call \$([^\s()]+)/g)].map(m => m[1]))]
    .filter(name => !defined.has(name)).map(name => {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const declaration = new RegExp('\\(func \\$' + escaped + '(?=[\\s(])');
      const source = current.find(text => declaration.test(text));
      assert.ok(source, 'missing production signature for seam ' + name);
      const fn = sourceFunction(source, name);
      // Only leading param/result forms belong to the ABI; comments are inert.
      const header = fn.replace(/;;[^\n]*/g, '').match(/^\(func\s+\$[^\s()]+((?:\s*\((?:param|result)\b[^)]*\))*)/);
      assert.ok(header, 'unreadable production signature for seam ' + name);
      return `(import "seam" "${name}" (func $${name} ${header[1]}))`;
    }).join('\n');
}
function compileFixture(wat) {
  const result = compile(wat, new Map(), {mode:'production'});
  assert.ok(result.success && result.wasmBinary, 'source fixture compilation failed: ' + result.error);
  return result.wasmBinary;
}
module.exports = {imports, compileFixture};
