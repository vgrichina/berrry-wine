#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const path = require('node:path');
const { promisify } = require('node:util');

const args = process.argv.slice(2);
process.argv.push('--isolate');
const { createServer, ROOT } = require('../dev-server');

async function main() {
  const output = args.find(arg => !arg.startsWith('--'));
  const guest = args.find(arg => arg.startsWith('--smoke-app='));
  const executable = path.join(
    output ? path.resolve(output) : path.join(ROOT, 'build/macos'),
    'Berrry Wine.app/Contents/MacOS/BerrryWine',
  );
  const server = createServer({ quiet: true, noAgentInject: true });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    const { stdout } = await promisify(execFile)(executable, [
      '--smoke-test', `--local-url=${origin}`, ...(guest ? [guest] : []),
    ], { timeout: 40000 });
    const report = JSON.parse(stdout);
    assert.equal(report.origin, origin);
    assert.equal(report.emulatorModule, true, report.emulatorError);
    console.log(JSON.stringify(report));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
