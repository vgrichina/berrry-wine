#!/usr/bin/env node

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { desktopAssetPaths } = require('../tools/deploy-berrry');

const EXE = 'binaries/wep16/WEP2/RODENT.EXE';
const assets = desktopAssetPaths();
// The executable comes straight from the registry and ships everywhere.
assert(assets.has(EXE), `Rodent deploy is missing ${EXE}`);

// The DLLs are derived by reading the NE module table of the executable, which
// lives in the gitignored binaries/ tree (test/binaries/wep16/). Without it
// there is nothing to derive from.
if (!fs.existsSync(path.join(__dirname, '..', EXE))) {
  console.log(`SKIP gitignored ${EXE} is not on this box; its NE imports cannot be derived ` +
    '(registry entry checked)');
  process.exit(0);
}

for (const file of [
  'binaries/wep16/WEP2/FIELD100.DLL',
  'binaries/wep16/WEP2/VBRUN100.DLL',
  'binaries/wep16/WEP2/WEPUTIL.DLL',
]) {
  assert(assets.has(file), `Rodent deploy is missing ${file}`);
}

console.log('PASS  deploy derives Rodent\'s complete Win16 module set');
