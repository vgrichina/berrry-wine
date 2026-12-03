'use strict';

// Data preparation only. This does not launch a CLI, install a read guard,
// record runtime reads, discover app dependencies, or confer a source lease.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { SYSTEM_DATA_FILES } = require('../lib/process-boot');
const { BUNDLED_BITMAP_FONTS, fontMounts, optionalFontMounts } =
  require('../lib/font-substitutions');

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const DEFAULT_ROOT = path.resolve(__dirname, '..');

function relativePath(name) {
  if (typeof name !== 'string' || !name || /[\\\0:]/.test(name) || path.posix.isAbsolute(name))
    throw new Error(`invalid standard input path: ${name}`);
  const normalized = path.posix.normalize(name);
  if (normalized === '.' || normalized === '..' || normalized.startsWith('../'))
    throw new Error(`standard input escapes root: ${name}`);
  return normalized;
}

function inside(root, target) {
  const relative = path.relative(root, target);
  return relative !== '' && !path.isAbsolute(relative) &&
    relative !== '..' && !relative.startsWith('..' + path.sep);
}

// Refuse directory aliases. File symlinks are supported only within root;
// their link spelling and target identity are both retained.
function location(root, name) {
  name = relativePath(name);
  const absolute = path.join(root, name);
  for (let parent = path.dirname(absolute); parent !== root; parent = path.dirname(parent)) {
    if (fs.lstatSync(parent).isSymbolicLink())
      throw new Error(`directory symlink in standard input: ${name}`);
  }
  const stat = fs.lstatSync(absolute, { bigint: true });
  const realPath = fs.realpathSync(absolute);
  if (!inside(root, realPath)) throw new Error(`standard input target escapes root: ${name}`);
  return { absolute, realPath, link: stat.isSymbolicLink() ? fs.readlinkSync(absolute) : null,
    pathIdentity: statIdentity(stat) };
}

function statIdentity(stat) {
  return Object.fromEntries(['dev', 'ino', 'mode', 'size', 'mtimeNs', 'ctimeNs']
    .map(key => [key, String(stat[key])]));
}

function readInput(root, name) {
  const before = location(root, name);
  // Avoid blocking on a FIFO before the regular-file check below.
  const fd = fs.openSync(before.absolute, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd, { bigint: true });
    if (!stat.isFile()) throw new Error(`standard input is not a regular file: ${name}`);
    const bytes = fs.readFileSync(fd);
    const after = location(root, name);
    const end = fs.fstatSync(fd, { bigint: true });
    const current = fs.statSync(after.realPath, { bigint: true });
    if (!isDeepStrictEqual(before, after) ||
        !isDeepStrictEqual(statIdentity(stat), statIdentity(end)) ||
        !isDeepStrictEqual(statIdentity(stat), statIdentity(current)) ||
        BigInt(bytes.length) !== stat.size)
      throw new Error(`standard input changed during read: ${name}`);
    return { bytes, record: { path: relativePath(name), realPath: before.realPath,
      link: before.link, pathIdentity: before.pathIdentity,
      size: bytes.length, sha256: sha256(bytes), identity: statIdentity(stat) } };
  } finally { fs.closeSync(fd); }
}

function enumerateStandardInputs({ root = DEFAULT_ROOT, codePage = 0 } = {}) {
  root = fs.realpathSync(root);
  if (!Number.isInteger(codePage) || codePage < 0 || codePage > 65535)
    throw new Error('codePage must be an integer in 0..65535');
  const manifest = readInput(root, 'fonts/substitutions.json');
  const substitutions = JSON.parse(manifest.bytes.toString('utf8'));
  const paths = new Set(['fonts/substitutions.json']);
  const add = name => paths.add(relativePath(name));
  // Deliberately retain localOnly declarations even when absent. Hashing must
  // fail rather than silently admit a smaller set on a partial installation.
  for (const file of SYSTEM_DATA_FILES) add(file.url);
  for (const file of BUNDLED_BITMAP_FONTS) add('fonts/' + file);
  for (const mount of fontMounts(substitutions, { subset: true })) add('fonts/' + mount.file);
  const optionalProbes = [];
  const mounts = optionalFontMounts(substitutions, {
    codePage,
    isAvailable(file) {
      const name = relativePath('fonts/' + file);
      let present;
      try { location(root, name); present = true; }
      catch (error) {
        // Only actual absence is an unavailable optional candidate. Permissions,
        // escaping links, malformed paths and other failures are fatal.
        if (error.code !== 'ENOENT') throw error;
        present = false;
      }
      optionalProbes.push({ path: name, present });
      return present;
    },
  });
  for (const mount of mounts) add('fonts/' + mount.file);
  return { root, codePage, paths: [...paths].sort(), optionalProbes,
    manifest: manifest.record };
}

function hashStandardInputs(options) {
  const declared = enumerateStandardInputs(options);
  const files = declared.paths.map(name => readInput(declared.root, name).record);
  if (!isDeepStrictEqual(files.find(file => file.path === 'fonts/substitutions.json'), declared.manifest))
    throw new Error('font declarations changed during inventory');
  // Repeat selection too: optional candidate appearance can change what loads.
  if (!isDeepStrictEqual(declared, enumerateStandardInputs(declared)))
    throw new Error('standard input declarations changed during inventory');
  return { kind: 'runtime-standard-input-inventory-v1', ...declared, files };
}

function verifyStandardInputs(before) {
  if (!before || before.kind !== 'runtime-standard-input-inventory-v1')
    throw new Error('invalid standard input inventory');
  const after = hashStandardInputs({ root: before.root, codePage: before.codePage });
  if (!isDeepStrictEqual(before, after)) throw new Error('standard input inventory changed');
  return after;
}

module.exports = { enumerateStandardInputs, hashStandardInputs, verifyStandardInputs };
