'use strict';

const fs = require('node:fs');
const Module = require('node:module');

// Deliberately retain comments and strings. False positives are recorded rather
// than risking removal of real code (e.g. /*.wat inside a // comment). This is a
// conservative literal inventory, not a proof covering computed require calls.
function literalRequires(source) {
  return [...source.matchAll(/\brequire\s*\(\s*(['"])([^'"\\\r\n]+)\1\s*\)/g)]
    .map(match => match[2]);
}

function literalClosure(roots) {
  const files = new Set(), edges = [], unresolved = [];
  function visit(file) {
    file = fs.realpathSync(file);
    if (files.has(file)) return;
    files.add(file);
    if (!/\.(?:c?js|mjs)$/.test(file)) return;
    const resolve = Module.createRequire(file).resolve;
    for (const specifier of literalRequires(fs.readFileSync(file, 'utf8'))) {
      if (Module.isBuiltin(specifier)) continue;
      let target;
      try { target = resolve(specifier); }
      catch (error) {
        if (error.code !== 'MODULE_NOT_FOUND') throw error;
        unresolved.push({from: file, specifier});
        continue;
      }
      edges.push({from: file, to: target, specifier});
      visit(target);
    }
  }
  roots.forEach(visit);
  return {files: [...files], edges, unresolved};
}

module.exports = {literalRequires, literalClosure};
