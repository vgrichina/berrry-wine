'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const cp = require('node:child_process'), assert = require('node:assert/strict');
const helper = path.resolve(__dirname, '../tools/recovery-publication-paths.cjs');
const {publicationPaths} = require(helper);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'recovery-paths-'));
try {
  const run = path.join(temp, "run ' newline\n$()`"), unrelated = path.join(temp, 'unrelated');
  fs.mkdirSync(run); fs.mkdirSync(unrelated);
  const name = 'evidence-archive-recovery.json';
  fs.writeFileSync(path.join(run, name), '{"pass":true,"recipes":[1,2]}\n');
  fs.writeFileSync(path.join(unrelated, name), '{"pass":false}\n');
  const body = `const a=require('node:assert/strict'),P=require(process.argv[1]).publicationPaths(process.argv[2]);
    a.deepEqual(P.readJSON('evidence-archive-recovery.json'),{pass:true,recipes:[1,2]});
    a.equal(P.file('nested/proof.json'),require('node:path').join(process.argv[2],'nested/proof.json'));
    a.throws(()=>P.readJSON('missing.json'),{code:'ENOENT'});`;
  for (const cwd of [unrelated, os.tmpdir()]) {
    const r = cp.spawnSync(process.execPath, ['-e', body, helper, run], {cwd, encoding: 'utf8'});
    assert.equal(r.status, 0, r.stderr); assert.equal(r.signal, null);
  }
  assert.throws(() => publicationPaths('relative'));
  assert.throws(() => publicationPaths(run + '/../run'));
  for (const name of ['', '/absolute', '../escape', 'a/../escape', 'a//b', './x', 'a\\..\\x', 'a\0b'])
    assert.throws(() => publicationPaths(run).file(name));
  assert.throws(() => publicationPaths(run).readJSON('missing.json'), {code:'ENOENT'});
  console.log('PASS explicit publication run paths from unrelated cwd, hostile names, decoy and missing evidence');
} finally { fs.rmSync(temp, {recursive:true, force:true}); }
