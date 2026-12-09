#!/usr/bin/env node

'use strict';

// Two classic <script> tags share one global lexical scope, so a top-level
// `const api` in one lib/ file and a top-level `const api` in another is a
// SyntaxError -- and not a quiet one: the browser refuses to evaluate the
// second script and the whole page dies before anything renders. Node never
// sees it, because require() gives every file its own module scope.
//
// This actually happened: lib/mobile-keyboard.js shipped a `const api` next to
// the one lib/dll-registry.js has had for months, and every unit test still
// passed. The page-level invariant needs a page-level test.

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

// The page no longer spells its lib/ scripts as literal tags: it lists them in
// WINE_RUNTIME_SCRIPTS and wineLoadVersionedScripts() document.write()s one
// classic <script src> per entry (so they still share one global scope). Take
// that list from the same parser the cache-version gate uses, plus any lib/
// script still written as a literal tag.
const { pageScripts } = require('./browser-runtime-scripts');
assert.ok(/document\.write\(sources\.map\(function\(source\) \{\s*return '<script src="'/.test(html),
  'index.html should load WINE_RUNTIME_SCRIPTS as classic <script> tags');
const sources = pageScripts.filter(src => src.startsWith('lib/'));  // vendor bundles are their own scope
const tag = /<script\s+src="([^"?]+)[^"]*"/g;
let m;
while ((m = tag.exec(html))) {
  if (m[1].startsWith('lib/') && !sources.includes(m[1])) sources.push(m[1]);
}
assert.ok(sources.length > 5, 'index.html should load the lib/ scripts as plain <script> tags');

// Only column-0 declarations are module-global; anything indented is inside a
// function, block, or IIFE and cannot collide.
const DECL = /^(?:const|let|class|function|async function)\s+([A-Za-z_$][\w$]*)/;

const owner = new Map();
const clashes = [];
for (const src of sources) {
  const file = path.join(ROOT, src);
  if (!fs.existsSync(file)) continue;
  const text = fs.readFileSync(file, 'utf8');
  // A file whose whole body is one IIFE (lib/shared-heap.js) declares nothing
  // global even though its body is written at column 0.
  const body = text.replace(/^(?:\s*\/\/[^\n]*\n|\s*\/\*[\s\S]*?\*\/)*/, '')
    .replace(/^\s*(['"])use strict\1;?/, '').trim();
  if (/^\(function\s*\(\)\s*\{[\s\S]*\}\)\(\);?$/.test(body) &&
      !/^\}\)\(\);?$/m.test(body.slice(0, body.lastIndexOf('})')))) continue;
  const seen = new Set();
  for (const line of text.split('\n')) {
    const d = DECL.exec(line);
    if (!d) continue;
    const name = d[1];
    if (seen.has(name)) continue;              // function overloads/redeclares within a file
    seen.add(name);
    if (owner.has(name)) clashes.push(`${name}: ${owner.get(name)} and ${src}`);
    else owner.set(name, src);
  }
}

assert.deepStrictEqual(clashes, [],
  'two page scripts declare the same global; the second one will not evaluate at all');

console.log(`PASS  ${sources.length} page scripts declare no colliding globals`);
