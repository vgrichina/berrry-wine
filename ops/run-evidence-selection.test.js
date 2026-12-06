'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {inspect} = require('./check-run-evidence');

const valid = {candidateId: 'fixture', startedAt: '2026-12-06T06:16:22Z', outcome: 'passed'};
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'run-evidence-selection-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const runs = path.join(root, 'scratch/runs');
  fs.mkdirSync(runs, {recursive: true});
  const write = (id, raw = valid) => {
    const dir = path.join(runs, id);
    fs.mkdirSync(dir, {recursive: true});
    fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(raw));
    return dir;
  };
  const cli = (...args) => spawnSync(process.execPath,
    [path.join(__dirname, 'check-run-evidence.js'), root, ...args], {encoding: 'utf8', timeout: 5000});
  return {root, runs, write, cli};
}

test('selection neither enumerates runs nor opens malformed or unreadable unselected records', t => {
  const {root, runs, write} = fixture(t);
  const selected = write('chosen');
  const malformed = path.join(write('a-malformed'), 'result.json');
  const unreadable = path.join(write('z-unreadable'), 'result.json');
  fs.writeFileSync(malformed, '{broken');
  const read = fs.readFileSync, readdir = fs.readdirSync, opened = [];
  t.mock.method(fs, 'readFileSync', (file, ...args) => {
    opened.push(file);
    if (file === unreadable) throw Object.assign(new Error('fixture unreadable'), {code: 'EACCES'});
    return read(file, ...args);
  });
  t.mock.method(fs, 'readdirSync', (dir, ...args) => {
    assert.notEqual(dir, runs, 'scoped check must not list retained runs');
    return readdir(dir, ...args);
  });
  const report = inspect(root, {run: 'chosen'});
  assert.deepEqual(report.records.map(r => r.id), ['chosen']);
  assert.deepEqual(opened, [path.join(selected, 'result.json')]);
  assert.deepEqual([report.errors, report.missing, report.invalid], [[], [], []]);
  fs.readdirSync.mock.restore();
  assert.throws(() => inspect(root), SyntaxError, 'default still checks malformed records');
  fs.writeFileSync(malformed, JSON.stringify(valid));
  assert.throws(() => inspect(root), {code: 'EACCES'}, 'default still opens unreadable records');
});

test('selected schema and artifact diagnostics remain visible and inspection is read-only', t => {
  const {root, runs, write, cli} = fixture(t);
  const raw = {candidateId: 7, startedAt: 'bad', outcome: 'bad', verification: 'bad',
    screenshot: '../other/image.png', screenshots: ['linked.png'], diagrams: ['missing.svg'],
    gameplayScreenshots: ['gone/frame.png'], artifacts: {log: 'missing.log'},
    evidence: ['/outside.log'], build: {sourceManifest: 'missing-manifest.json', dirtyPatch: 'missing.patch'}};
  const dir = write('chosen', raw), file = path.join(dir, 'result.json');
  const bytes = fs.readFileSync(file);
  fs.writeFileSync(path.join(runs, 'outside.png'), 'outside');
  fs.symlinkSync('../outside.png', path.join(dir, 'linked.png'));
  fs.symlinkSync('../../gone', path.join(dir, 'gone'));
  const report = inspect(root, {run: 'chosen'});
  assert.equal(report.invalid[0].problems.length, 4);
  assert.deepEqual(report.errors.map(e => e.path), ['../other/image.png', 'linked.png', 'gone/frame.png', '/outside.log']);
  assert.deepEqual(report.missing.map(e => e.path), ['missing.svg', 'missing.log', 'missing-manifest.json', 'missing.patch']);
  const result = cli('--run=chosen');
  assert.equal(result.status, 1, result.stderr);
  const output = JSON.parse(result.stdout);
  assert.deepEqual(output, {runs: 1, errors: report.errors, missing: report.missing, invalid: report.invalid});
  assert.deepEqual(fs.readFileSync(file), bytes);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['gone', 'linked.png', 'result.json']);
  fs.writeFileSync(file, JSON.stringify({candidateId: 'fixture'}));
  assert.equal(cli('--run=chosen').status, 0, 'schema warnings keep existing exit semantics');
  fs.writeFileSync(file, '{broken');
  const malformed = cli('--run=chosen');
  assert.equal(malformed.status, 1);
  assert.equal(malformed.stdout, '');
  assert.match(malformed.stderr, /JSON|property name/i);
});

test('invalid, missing and escaping selections fail clearly before record inspection', t => {
  const {root, runs, write, cli} = fixture(t);
  write('chosen');
  for (const run of ['', '.', '..', '../chosen', 'chosen/../chosen', '/absolute', 'x\\y', 'bad\0name']) {
    assert.throws(() => inspect(root, {run}), /Invalid run selector/);
  }
  for (const arg of ['--run=', '--run=../chosen', '--run=/absolute']) {
    const result = cli(arg);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Invalid run selector/);
    assert.equal(result.stdout, '');
  }
  assert.throws(() => inspect(root, {run: 'absent'}), /Cannot select run absent:.*ENOENT/);
  fs.mkdirSync(path.join(runs, 'empty'));
  assert.throws(() => inspect(root, {run: 'empty'}), /Cannot select run empty:.*ENOENT/);
  fs.writeFileSync(path.join(runs, 'file'), 'not a directory');
  assert.throws(() => inspect(root, {run: 'file'}), /real run directory/);
  fs.symlinkSync('chosen', path.join(runs, 'alias'));
  assert.throws(() => inspect(root, {run: 'alias'}), /not a symlink/);
  fs.symlinkSync(root, path.join(runs, 'escape'));
  assert.throws(() => inspect(root, {run: 'escape'}), /not a symlink/);
  const linked = path.join(runs, 'linked-result');
  fs.mkdirSync(linked);
  fs.symlinkSync('../chosen/result.json', path.join(linked, 'result.json'));
  assert.throws(() => inspect(root, {run: 'linked-result'}), /result.json resolves outside/);
  fs.mkdirSync(path.join(runs, 'directory-result/result.json'), {recursive: true});
  assert.throws(() => inspect(root, {run: 'directory-result'}), /result.json is not a file/);
  assert.match(cli('--run=absent').stderr, /Cannot select run absent/);
});

test('CLI refuses localization and duplicate or incomplete selectors without writing', t => {
  const {runs, write, cli} = fixture(t);
  const dir = write('chosen', {...valid, artifacts: ['../outside.txt']});
  fs.writeFileSync(path.join(runs, 'outside.txt'), 'retain');
  const before = fs.readFileSync(path.join(dir, 'result.json'));
  for (const args of [['--localize', '--run=chosen'], ['--run=chosen', '--localize'],
    ['--run=chosen', '--run=chosen'], ['--run']]) {
    const result = cli(...args);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /cannot be combined|exactly one --run=<id>/);
    assert.deepEqual(fs.readFileSync(path.join(dir, 'result.json')), before);
    assert.deepEqual(fs.readdirSync(dir), ['result.json']);
  }
});

test('default inspection and CLI retain sorted full-run reports and skip absent results', t => {
  const {root, runs, write, cli} = fixture(t);
  write('z-last', {...valid, artifacts: ['missing.txt']});
  write('a-first');
  fs.mkdirSync(path.join(runs, 'unfinished'));
  const report = inspect(root);
  assert.deepEqual(report.records.map(r => r.id), ['a-first', 'z-last']);
  assert.deepEqual(report.missing, [{run: 'z-last', path: 'missing.txt', reason: 'ENOENT'}]);
  const output = cli();
  assert.equal(output.status, 0, output.stderr);
  assert.deepEqual(JSON.parse(output.stdout), {runs: 2, errors: [], missing: report.missing, invalid: []});
  assert.equal(JSON.parse(cli('--run=a-first').stdout).runs, 1);
});
