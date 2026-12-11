'use strict';

// Mandatory unit-tier entry: the small extracted closure supplements, rather
// than replaces, real public x86 callbacks in the whole production module.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {run: publicRun} = require('./test-enumthreadwindows-creator');
const {compileSrcWasm} = require('./compile-src');

async function run() {
  require('./test-enumwindows-callback-result.cjs').run();
  const file=process.argv.find(a=>a.endsWith('.wasm')) || process.env.WINE_TEST_WASM;
  await publicRun({bytes:file ? fs.readFileSync(file) : compileSrcWasm()});
  // Independently compiled negative control: falsely report success after a
  // callback's FALSE. The same public callback/BOOL oracle must reject it.
  // This changes no source file and does not change window selection or stop.
  let matches=0;
  const broken=compileSrcWasm((name,source)=>{
    if(name!=='09a5b-handlers-window-late.wat')return source;
    const from='(call $enum_child_finish (i32.eq (global.get $enum_child_mode) (i32.const 2)))';
    assert.equal(source.split(from).length,2,'unique FALSE completion');matches++;
    return source.replace(from,'(call $enum_child_finish (i32.const 1))');
  });
  assert.equal(matches,1);
  let rejected;
  try {await publicRun({bytes:broken,report:false});}catch(error){rejected=error;}
  assert(rejected?.summary,'negative control must reach public assertions');
  const failures=rejected.summary.failures;
  assert(failures.some(f=>f.name==='EnumWindows callback FALSE stop=1'));
  assert(failures.some(f=>f.name.startsWith('EnumWindows callback supplied last error')));
  assert(failures.every(f=>/FALSE|callback supplied last error/.test(f.name)),JSON.stringify(failures));
  console.log(JSON.stringify({control:'false-success',sha256:crypto.createHash('sha256').update(broken).digest('hex'),
    passed:rejected.summary.passed,rejected:failures.map(f=>f.name)}));
  console.log('EnumWindows mandatory public controls PASS; false-success negative control rejected '+failures.length+' cases');
  let errorMatches=0;
  const clobberedError=compileSrcWasm((name,source)=>{
    if(name!=='09a5b-handlers-window-late.wat')return source;
    const from='(func $enum_child_finish (param $result i32)\n    (local $frame i32)';
    assert.equal(source.split(from).length,2,'unique enumeration completion');errorMatches++;
    return source.replace(from,from+'\n    (global.set $last_error (i32.const 0))');
  });
  assert.equal(errorMatches,1);rejected=null;
  try {await publicRun({bytes:clobberedError,report:false});}catch(error){rejected=error;}
  assert(rejected?.summary,'error-clobber control must reach public assertions');
  assert.equal(rejected.summary.failures.length,3);
  assert(rejected.summary.failures.every(f=>/callback supplied (last error|error)/.test(f.name)));
  console.log(JSON.stringify({control:'error-clobber',sha256:crypto.createHash('sha256').update(clobberedError).digest('hex'),
    passed:rejected.summary.passed,rejected:rejected.summary.failures.map(f=>f.name)}));
  console.log('EnumWindows callback error-clobber negative control rejected 3 cases');
}
if(require.main===module)run().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={run};
