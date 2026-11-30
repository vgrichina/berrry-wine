#!/usr/bin/env node
'use strict';
// tl;dr: print, for each FILE:NAME producer given, the sha256 the callback
// ownership census scans from the source now and the sha256 the review chain
// (callback-ownership-revisions.json + callback-ownership-reviews/*.json)
// currently expects. A new feature or merge review uses the second as its
// baseSHA256 and the first as its sha256.
//
//   node tools/callback-review-anchor.js 'src/07d-uop-engine.wat:$uop_fast'
const fs = require('fs');
const path = require('path');
const census = require('./callback-ownership-census');

const ROOT = path.resolve(__dirname, '..');
const ids = process.argv.slice(2);
if (!ids.length) {
  console.error("usage: callback-review-anchor.js 'FILE:NAME' ...");
  process.exit(2);
}
const sources = census.sourceFiles(ROOT).map(file => ({ file, src: fs.readFileSync(path.join(ROOT, file), 'utf8') }));
const entries = census.scanSources(sources);
const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'callback-ownership-census.json'), 'utf8'));
const reviews = census.loadReviews();
const key = e => `${e.file}:${e.name}`;
let missing = 0;
for (const id of ids) {
  const now = entries.find(e => key(e) === id);
  const reviewed = reviews.revisions.find(r => key(r) === id) ||
    [...base.entries, ...(reviews.additions || [])].find(e => key(e) === id);
  if (!now) missing++;
  console.log(`${id}\n  source   ${now ? now.sha256 : '(not found)'}\n  reviewed ${reviewed ? reviewed.sha256 : '(none)'}`);
}
process.exitCode = missing ? 1 : 0;
