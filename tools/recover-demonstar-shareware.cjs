#!/usr/bin/env node
'use strict';
// Opaque validation/copying only. Install using the original normal UI first.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const ROOT = path.resolve(__dirname, '..');
const inventory = require('../lib/demonstar-shareware-files.json');
const INSTALL_ROOT = path.join(ROOT, 'test/binaries/candidates/demonstar-shareware-404/installed');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
function files() { return [inventory.exe, ...inventory.files]; }
function relative(row) {
  const name = row.vfsPath.replace(/^c:\\/i, '').split('\\');
  if (name.length !== 3 || name[0] !== 'program files' || name[1] !== 'demonstar_shareware' ||
      !/^[a-z0-9_.-]+$/.test(name[2]) || name[2] === '.' || name[2] === '..') throw Error('unsafe installed path');
  return path.join(...name);
}
function verify(root) {
  const rows = [];
  for (const row of files()) {
    const file = path.join(root, relative(row));
    if (!fs.lstatSync(file).isFile()) throw Error('regular installed file required: ' + file);
    const bytes = fs.readFileSync(file);
    if (bytes.length !== row.size || hash(bytes) !== row.sha256) throw Error('installed identity mismatch: ' + row.vfsPath);
    rows.push({ path: row.vfsPath, bytes: bytes.length, sha256: row.sha256 });
  }
  return rows;
}
function recover(from, to = INSTALL_ROOT) {
  // Validate the entire ordinary installed export before touching destinations.
  const rows = verify(from);
  for (const row of files()) {
    const dest = path.join(to, relative(row));
    if (fs.existsSync(dest)) {
      const b = fs.readFileSync(dest);
      if (b.length !== row.size || hash(b) !== row.sha256) throw Error('preserve existing file: ' + dest);
    }
  }
  for (const row of files()) {
    const dest = path.join(to, relative(row));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (!fs.existsSync(dest)) fs.copyFileSync(path.join(from, relative(row)), dest, fs.constants.COPYFILE_EXCL);
  }
  verify(to);
  return rows;
}
function verifyInstaller(file) {
  const bytes = fs.readFileSync(file);
  if (bytes.length !== inventory.installer.bytes || hash(bytes) !== inventory.installer.sha256)
    throw Error('original installer identity mismatch');
  return { bytes: bytes.length, sha256: inventory.installer.sha256 };
}
async function exportBrowser(browserURL, pageURL, to = INSTALL_ROOT) {
  const url = new URL(browserURL), target = new URL(pageURL);
  if (!['127.0.0.1','localhost'].includes(url.hostname) || url.protocol !== 'http:' ||
      !['127.0.0.1','localhost'].includes(target.hostname) || target.protocol !== 'http:')
    throw Error('explicit local browser and page URLs required');
  const browser = await require('puppeteer').connect({ browserURL, protocolTimeout: 15000 });
  try {
    const page = (await browser.pages()).find(p => p.url() === pageURL);
    if (!page) throw Error('exact owned page absent');
    // Only public installed VFS file bytes. Never guest memory or registry/save state.
    const buffers = [];
    for (const row of files()) {
      const bytes = await page.evaluate(async p => {
        const vfs = window.wine?._helpCtx?.vfs;
        if (!vfs) throw Error('normal installed VFS required');
        await vfs.materialize(p);
        const entry = vfs.files.get(vfs._normPath(p));
        if (!entry) throw Error('normal installed file required');
        return Array.from(entry.data);
      }, row.vfsPath);
      const data = Buffer.from(bytes);
      if (data.length !== row.size || hash(data) !== row.sha256) throw Error('installed identity mismatch: '+row.vfsPath);
      buffers.push(data);
    }
    for (let i=0;i<buffers.length;i++) {
      const dest=path.join(to,relative(files()[i]));
      if (fs.existsSync(dest) && !fs.readFileSync(dest).equals(buffers[i])) throw Error('preserve existing file: '+dest);
    }
    for (let i=0;i<buffers.length;i++) {
      const dest=path.join(to,relative(files()[i]));
      fs.mkdirSync(path.dirname(dest),{recursive:true});
      if (!fs.existsSync(dest)) fs.writeFileSync(dest,buffers[i],{flag:'wx'});
    }
    return verify(to);
  } finally { browser.disconnect(); }
}
if (require.main === module) {
  (async () => {
  try {
    const args = process.argv.slice(2);
    if (args.length === 1 && args[0] === '--check') console.log(JSON.stringify({ files: verify(INSTALL_ROOT) }, null, 2));
    else if (args.length === 1 && args[0].startsWith('--installer='))
      console.log(JSON.stringify(verifyInstaller(path.resolve(args[0].slice(12)))));
    else if (args.length === 1 && args[0].startsWith('--from-export='))
      console.log(JSON.stringify({ files: recover(path.resolve(args[0].slice(14))) }, null, 2));
    else if (args.length === 2 && args[0].startsWith('--browser-url=') && args[1].startsWith('--page-url='))
      console.log(JSON.stringify({ files: await exportBrowser(args[0].slice(14), args[1].slice(11)) }, null, 2));
    else throw Error('Usage: --check | --installer=FILE | --from-export=DIR (normal installed VFS export, never extracted payload)');
  } catch (e) { console.error(e.message); process.exitCode = 1; }
  })();
}
module.exports = { verify, recover, verifyInstaller, relative, exportBrowser };
