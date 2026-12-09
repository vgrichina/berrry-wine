'use strict';

// Shared idiom for evidence and candidate harnesses run by the test tiers.
//
// evidenceDir(NAME): the directory named by $NAME is where the harness WRITES
// its run record (normally an ignored scratch/runs/<id>). It is output, not an
// input, so an unset variable is no reason not to run the checks: the record
// then goes to a fresh temporary directory, named on stderr.
//
// requireInputs({NAME: 'what it is'}) / requireArgs({name: 'what it is'}): inputs the harness cannot run without
// (a historical or admitted module, a sealed binding, an external fixture
// root). When any is unset, print a leading SKIP line naming it and exit 0,
// which test/skip-exit.js turns into the runner's SKIP status 77. An input
// that is set but wrong still reaches the harness's own assertions and fails.

const fs = require('fs');
const os = require('os');
const path = require('path');

function evidenceDir(name) {
  const named = process.env[name];
  if (named) {
    fs.mkdirSync(named, { recursive: true });
    return named;
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `wa-${name.toLowerCase().replace(/_/g, '-')}-`));
  console.error(`${name} unset: evidence written to ${dir}`);
  return dir;
}

function requireInputs(inputs) {
  const missing = Object.entries(inputs).filter(([name]) => !process.env[name]);
  if (!missing.length) return;
  console.log('SKIP  ' + missing.map(([name, what]) => `${name} unset (${what})`).join('; '));
  process.exit(0);
}

// The same for harnesses whose inputs are --name=value arguments.
function requireArgs(args) {
  const given = name => process.argv.some(a => a.startsWith('--' + name + '=') && a.length > name.length + 3);
  const missing = Object.entries(args).filter(([name]) => !given(name));
  if (!missing.length) return;
  console.log('SKIP  ' + missing.map(([name, what]) => `--${name} not given (${what})`).join('; '));
  process.exit(0);
}

// Candidate harnesses that never compile take a prebuilt module from
// $WA_TEST_WASM. Unset, that is this checkout's build/wine-assembly.wasm (the
// idiom most WA_TEST_WASM tests already use); set in the environment so child
// processes and Workers see the same module. A missing build is a FAIL.
function defaultTestWasm() {
  if (!process.env.WA_TEST_WASM)
    process.env.WA_TEST_WASM = path.join(__dirname, '..', 'build', 'wine-assembly.wasm');
  return process.env.WA_TEST_WASM;
}

module.exports = { evidenceDir, requireInputs, requireArgs, defaultTestWasm };
