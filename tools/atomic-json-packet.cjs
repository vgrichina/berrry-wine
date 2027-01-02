'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {publishJSON} = require('./atomic-json-channel.cjs');

// Reuse the maintained immutable publisher. These caller packets use numeric
// filenames and arbitrary JSON bodies, unlike the CLI's embedded string IDs.
function createPacketReader(directory) {
  const consumed = new Set();
  let failed = false;
  return id => {
    assert(!failed, 'packet reader permanently closed');
    try {
      assert(Number.isSafeInteger(id) && id >= 0, 'invalid packet ID');
      assert(!consumed.has(id), 'duplicate packet ID');
      const packet = JSON.parse(fs.readFileSync(path.join(directory, id + '.json'), 'utf8'));
      consumed.add(id);
      return packet;
    } catch (error) {
      failed = true;
      throw error;
    }
  };
}

module.exports = {publishJSON, createPacketReader};
