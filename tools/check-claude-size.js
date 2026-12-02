#!/usr/bin/env node
'use strict';

// CLAUDE.md is an index every agent reads in full, so it stays small, and every
// relative link in it must point at a file that exists (details live in docs/).

const fs = require('fs');
const path = require('path');
const MAX_BYTES = 8192;

function checkSize(file = path.resolve(__dirname, '../CLAUDE.md')) {
  const bytes = fs.readFileSync(file).length;
  if (bytes > MAX_BYTES) {
    throw new Error(`CLAUDE.md is ${bytes} bytes (limit ${MAX_BYTES}); add details to docs/ instead.`);
  }
  return bytes;
}

// Relative markdown links ([text](path) or [text](path#anchor)) that do not exist.
function missingLinks(file = path.resolve(__dirname, '../CLAUDE.md')) {
  const dir = path.dirname(file);
  const missing = [];
  for (const m of fs.readFileSync(file, 'utf8').matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = m[1].split('#')[0];
    if (!target || /^[a-z]+:/i.test(target)) continue;
    if (!fs.existsSync(path.resolve(dir, target))) missing.push(m[1]);
  }
  return missing;
}

if (require.main === module) {
  try {
    const bytes = checkSize(process.argv[2]);
    const missing = missingLinks(process.argv[2]);
    if (missing.length) throw new Error(`CLAUDE.md links to missing files: ${missing.join(', ')}`);
    console.info(`CLAUDE.md size: ${bytes}/${MAX_BYTES} bytes, links OK`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { checkSize, missingLinks, MAX_BYTES };
