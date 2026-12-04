#!/usr/bin/env node
'use strict';
const { readSnapshotMetadata } = require('../lib/snapshot/metadata');

const args = process.argv.slice(2);
if (args.length !== 1 || args[0].startsWith('--')) {
  console.error('usage: node tools/snapshot-metadata.js FILE.wasnap');
  process.exitCode = 2;
} else {
  try {
    console.log(JSON.stringify(readSnapshotMetadata(args[0]), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
