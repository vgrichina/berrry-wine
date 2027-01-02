#!/usr/bin/env node
'use strict';

// Decides how much CI a push to main needs.
//
//   node tools/ci-scope.js BASE HEAD   prints docs_only=true|false (and appends
//                                      it to $GITHUB_OUTPUT)
//   node tools/ci-scope.js --list      prints the tests a docs-only push runs
//
// Docs-only means every path changed in BASE..HEAD is prose or recorded
// evidence. Anything unexpected (unknown base after a force push, an empty
// diff, git failing) answers false: when in doubt, run everything.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DOC_DATA = /\.(?:md|txt|json|log|asm|stderr|stdout|png|svg|csv)$/;
// Markdown in these trees is an input of code, a build gate or a fixture.
const CODE_TREES = /^(?:src|lib|test|tools|third_party|\.github)\//;

function isDocsPath(file) {
  if (file.startsWith('docs/')) return DOC_DATA.test(file);
  return file.endsWith('.md') && !CODE_TREES.test(file);
}

const isDocsOnly = (files) => files.length > 0 && files.every(isDocsPath);

function changedFiles(base, head) {
  // --no-renames: a file moved out of src/ must show its old path too.
  return execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', base, head],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] })
    .split('\0').filter(Boolean);
}

// Tools that read docs themselves: a test that names one depends on docs too.
function docsReadingTools(root) {
  return fs.readdirSync(path.join(root, 'tools'))
    .filter(name => name.endsWith('.js') && name !== 'ci-scope.js' && name !== 'run-core-tests.js')
    .filter(name => mentionsDocs(fs.readFileSync(path.join(root, 'tools', name), 'utf8')))
    .map(name => name.slice(0, -3));
}

// A string literal naming docs or a Markdown file, or a listing of the whole
// tree. Whole-line comments do not count: most tests cite their notes there.
function mentionsDocs(text) {
  const code = text.replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, '');
  return /['"`](?:\.\.?\/)*docs(?:\/[^'"`\n]*)?['"`]|\.md['"`]|['"`]ls-files['"`]/.test(code);
}

// A name match, so it over-selects; the nightly full run covers what it misses.
function selectDocsTests(files, root = ROOT) {
  const tools = docsReadingTools(root);
  return files.filter((file) => {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    return mentionsDocs(text) || tools.some(tool =>
      new RegExp(`[/'"\`]${tool.replace(/[.\\]/g, '\\$&')}(?:\\.js)?['"\`]`).test(text));
  });
}

function main(args) {
  if (args[0] === '--list') {
    const { validateTiers } = require('./test-tiers');
    for (const [tier, files] of Object.entries(validateTiers(ROOT).tiers)) {
      for (const file of selectDocsTests(files)) console.log(`${tier}\t${file}`);
    }
    return;
  }
  const [base, head] = args;
  let docsOnly = false;
  try {
    const files = changedFiles(base, head);
    docsOnly = isDocsOnly(files);
    const code = files.filter(file => !isDocsPath(file));
    console.log(`${files.length} changed path(s), ${code.length} not docs${code.length ? `: ${code.slice(0, 10).join(', ')}` : ''}`);
  } catch (err) {
    console.log(`cannot diff ${base}..${head}, running everything: ${String(err.message).split('\n')[0]}`);
  }
  console.log(`docs_only=${docsOnly}`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `docs_only=${docsOnly}\n`);
}

module.exports = { isDocsPath, isDocsOnly, selectDocsTests };
if (require.main === module) main(process.argv.slice(2));
