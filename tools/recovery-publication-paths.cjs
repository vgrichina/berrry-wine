'use strict';
// Anchor local publication evidence to an explicit run, never process.cwd().
const fs = require('node:fs');
const path = require('node:path');
function publicationPaths(directory) {
  if (typeof directory !== 'string' || !path.isAbsolute(directory) ||
      path.normalize(directory) !== directory) throw Error('absolute normalized run directory required');
  function file(name) {
    if (typeof name !== 'string' || !name || path.isAbsolute(name) ||
        name.split(/[\\/]/).some(s => !s || s === '.' || s === '..') || name.includes('\0'))
      throw Error('relative evidence path required');
    return path.join(directory, name);
  }
  return {file, readJSON: name => JSON.parse(fs.readFileSync(file(name), 'utf8'))};
}
module.exports = {publicationPaths};
