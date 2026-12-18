#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { buildVersionPe, describe } = require('../tools/pe-version');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-pe-version-'));
try {
  // Independent version-resource bytes: header, UTF-16 key, padding, then
  // signature, structure version, file MS/LS, product MS/LS and seven DWORDs.
  // Field order: https://learn.microsoft.com/en-us/windows/win32/api/verrsrc/ns-verrsrc-vs_fixedfileinfo
  const cases = [
    ['bd04effe00000100000000007b000000000000007b000000', '0.0.0.123', '0.0.0.123'],
    ['bd04effe0000010002000100040003000600050008000700', '1.2.3.4', '5.6.7.8'],
    ['bd04effe00000100ffffffff010000800000fffffefffdff', '65535.65535.32768.1', '65535.0.65533.65534'],
  ];
  for (const [index, [fixedHex, fileVersion, productVersion]] of cases.entries()) {
    const blob = Buffer.concat([
      Buffer.from('5c0034000000', 'hex'),
      Buffer.from('VS_VERSION_INFO\0', 'utf16le'),
      Buffer.alloc(2),
      Buffer.from(fixedHex, 'hex'),
      Buffer.alloc(28),
    ]);
    assert.equal(blob.length, 92);
    const file = path.join(dir, `version-${index}.exe`);
    fs.writeFileSync(file, buildVersionPe(blob));
    const actual = describe(file);
    assert.equal(actual.fileVersion, fileVersion);
    assert.equal(actual.productVersion, productVersion);
    assert.deepEqual(actual.strings, {});

    const cli = spawnSync(process.execPath,
      [path.resolve(__dirname, '../tools/pe-version.js'), file, '--json'],
      { encoding: 'utf8' });
    assert.equal(cli.status, 0, cli.stderr);
    const [json] = JSON.parse(cli.stdout);
    assert.equal(json.fileVersion, fileVersion);
    assert.equal(json.productVersion, productVersion);
  }
  console.log('PASS pe-version fixed file/product fields: 3 independent resources, library and CLI');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
