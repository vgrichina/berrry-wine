#!/usr/bin/env node
'use strict';
// Every host-side `X.load_pe(n)` must treat a negative return as a failure.
//
//   node tools/check-load-pe-callers.js [--fix] [--list] [files...]
//
// load_pe returns the entry point or a small negative failure code (see
// loadPeFailureReason in lib/process-boot.js). lib/process-boot.js routes its
// own calls through checkLoadPeEntry, which throws the named
// "PE loader rejected image (load_pe N): reason" error. Tests and tools that
// call the export directly used to write `assert(e.load_pe(n))` or a bare
// `e.load_pe(n);`, and both pass on -9 just as on an entry point: the test
// then runs an image that was never loaded (issue #43).
//
// A call site is accepted when its value is
//   - passed straight to checkLoadPeEntry(...),
//   - compared (`>= 0`, `< 0`, `>>> 0 === entry`, assert.equal(x, entry)...),
//   - assigned to a name that a sign test or checkLoadPeEntry then reads,
//   - or returned by a wrapper (`return ex.load_pe(n)`), whose caller checks.
// --fix wraps every other site in checkLoadPeEntry(...) and adds the require.
// Calls inside string literals and template text (Worker sources, browser
// page scripts) are code for another realm and are reported, not rewritten;
// files that drive a browser page are skipped for the same reason.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SCAN_DIRS = ['test', 'tools', 'lib'];
const EXT = /\.(c?js)$/;
const SKIP_FILE = /(^|\/)(node_modules|watx-src)\//;
const BROWSER = /require\(['"](puppeteer|playwright)[^'"]*['"]\)/;

// Mark every offset that lies in a comment or a string/template text, so a
// call site in code can be told from one in a string that runs elsewhere.
function codeMask(s) {
  const text = new Uint8Array(s.length); // 1 = comment or string text
  const stack = [];                      // template ${ depths
  let i = 0, prev = '';
  const regexOk = () => prev === '' || /[(,=:[!&|?{};+\-*%<>~^]$/.test(prev) || /\b(return|typeof|case|in|of)$/.test(prev);
  while (i < s.length) {
    const c = s[i], n = s[i + 1];
    if (c === '/' && n === '/') { const e = s.indexOf('\n', i); const end = e < 0 ? s.length : e; text.fill(1, i, end); i = end; continue; }
    if (c === '/' && n === '*') { const e = s.indexOf('*/', i + 2); const end = e < 0 ? s.length : e + 2; text.fill(1, i, end); i = end; continue; }
    if (c === '\'' || c === '"') {
      let j = i + 1; while (j < s.length && s[j] !== c && s[j] !== '\n') j += s[j] === '\\' ? 2 : 1;
      text.fill(1, i, j + 1); i = j + 1; prev = 'x'; continue;
    }
    if (c === '`' || (c === '}' && stack.length && stack[stack.length - 1] === 0)) {
      if (c === '}') stack.pop();
      let j = i + 1;
      for (; j < s.length; j++) {
        if (s[j] === '\\') { j++; continue; }
        if (s[j] === '`') break;
        if (s[j] === '$' && s[j + 1] === '{') { stack.push(0); break; }
      }
      text.fill(1, i, j + 1);
      i = s[j] === '$' ? j + 2 : j + 1; prev = s[j] === '$' ? '{' : 'x'; continue;
    }
    if (c === '/' && regexOk()) {
      let j = i + 1, cls = false;
      for (; j < s.length && s[j] !== '\n'; j++) {
        if (s[j] === '\\') { j++; continue; }
        if (s[j] === '[') cls = true; else if (s[j] === ']') cls = false;
        else if (s[j] === '/' && !cls) break;
      }
      if (s[j] === '/') { text.fill(1, i, j + 1); i = j + 1; prev = 'x'; continue; }
    }
    if (stack.length) { if (c === '{') stack[stack.length - 1]++; else if (c === '}') stack[stack.length - 1]--; }
    if (!/\s/.test(c)) prev = /[\w$]/.test(c) ? (/[\w$]$/.test(prev) ? prev + c : c) : c;
    i++;
  }
  return text;
}

function closeParen(s, open, mask) {
  let d = 0;
  for (let i = open; i < s.length; i++) {
    if (mask[i]) continue;
    if (s[i] === '(') d++;
    else if (s[i] === ')' && --d === 0) return i;
  }
  return -1;
}

const CALL = /([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*|\[['"][\w$]+['"]\])*)\.load_pe\(/g;
const COMPARE_AFTER = /^\s*(?:(?:>>>|>>|\|)\s*0\s*)?(?:>=|<=|===|!==|==|!=|>|<)/;
const EQUAL_BEFORE = /(?:assert\.(?:strict)?(?:equal|Equal|notEqual|strictEqual|notStrictEqual|deepStrictEqual)|\bcheck|\beq|\bsame)\(\s*$/;

function sites(s) {
  const mask = codeMask(s);
  const out = [];
  let m;
  CALL.lastIndex = 0;
  while ((m = CALL.exec(s))) {
    const start = m.index, open = start + m[0].length - 1;
    const line = s.slice(0, start).split('\n').length;
    if (mask[start]) { out.push({ start, close: start, line, kind: 'text', text: m[0] }); continue; }
    const close = closeParen(s, open, mask);
    if (close < 0) continue;
    const before = s.slice(Math.max(0, start - 120), start);
    const after = s.slice(close + 1, close + 200);
    let kind;
    if (/checkLoadPeEntry\(\s*$/.test(before)) kind = 'checked';
    // A facade that returns the raw value hands the check to its caller.
    else if (/(?:\breturn\s+|=>\s*)$/.test(before)) kind = 'forwarded';
    else if (COMPARE_AFTER.test(after) || (EQUAL_BEFORE.test(before) && /^\s*(?:(?:>>>|\|)\s*0\s*)?,/.test(after))) kind = 'compared';
    else {
      const assign = /(?:\b(?:const|let|var)\s+)?([A-Za-z_$][\w$]*)\s*=\s*$/.exec(before);
      const tail = s.slice(close + 1, close + 600);
      if (assign && new RegExp(`(?:\\b${assign[1]}\\b\\s*(?:\\|\\s*0\\s*)?(?:<|>=|<=|>)\\s*0\\b|checkLoadPeEntry\\(\\s*${assign[1]}\\b|\\b${assign[1]}\\s*>>>\\s*0\\s*(?:===|!==|==|!=)|(?:assert\\.(?:strict)?(?:equal|Equal|strictEqual)|\\bcheck)\\([^;\\n]*\\b${assign[1]}\\b[^;\\n]*,\\s*0x)`).test(tail))
        kind = 'compared';
      else kind = 'unchecked';
    }
    out.push({ start, close, line, kind, text: s.slice(start, close + 1) });
  }
  return out;
}

function requireLine(file) {
  let rel = path.relative(path.dirname(file), path.join(ROOT, 'lib', 'process-boot.js')).replace(/\\/g, '/');
  if (!rel.startsWith('.')) rel = './' + rel;
  return `const { checkLoadPeEntry } = require('${rel.replace(/\.js$/, '')}');`;
}

function fix(file, s, list) {
  let out = s;
  for (const site of [...list].reverse()) {
    out = out.slice(0, site.start) + 'checkLoadPeEntry(' + out.slice(site.start, site.close + 1) + ')' + out.slice(site.close + 1);
  }
  if (!/\bcheckLoadPeEntry\b\s*[},=]/.test(s) && !/function\s+checkLoadPeEntry\b/.test(s)) {
    const lines = out.split('\n');
    let at = 0;
    if (lines[0].startsWith('#!')) at = 1;
    // After the header comment block and any 'use strict'.
    while (at < lines.length && /^\s*(\/\/|$|'use strict'|"use strict")/.test(lines[at])) at++;
    lines.splice(at, 0, requireLine(file));
    out = lines.join('\n');
  }
  return out;
}

function listFiles(args) {
  if (args.length) return args.map(f => path.resolve(f));
  const files = [];
  const walk = dir => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (SKIP_FILE.test(p + '/')) continue;
      if (ent.isDirectory()) walk(p);
      else if (EXT.test(ent.name)) files.push(p);
    }
  };
  for (const d of SCAN_DIRS) walk(path.join(ROOT, d));
  return files.sort();
}

function main() {
  const argv = process.argv.slice(2);
  const doFix = argv.includes('--fix');
  const doList = argv.includes('--list');
  const files = listFiles(argv.filter(a => !a.startsWith('--')));
  const self = path.join(ROOT, 'lib', 'process-boot.js');
  let bad = 0, fixed = 0, strings = 0;
  for (const file of files) {
    if (file === self || file === __filename) continue;
    const s = fs.readFileSync(file, 'utf8');
    if (!s.includes('load_pe(')) continue;
    const rel = path.relative(ROOT, file);
    const all = sites(s);
    const browser = BROWSER.test(s);
    const unchecked = all.filter(x => x.kind === 'unchecked');
    strings += all.filter(x => x.kind === 'text').length;
    if (doList) for (const x of all) console.log(`${rel}:${x.line} ${x.kind}${browser ? ' (browser driver)' : ''} ${x.text}`);
    if (!unchecked.length) continue;
    if (doFix) {
      fs.writeFileSync(file, fix(file, s, unchecked));
      fixed += unchecked.length;
      continue;
    }
    for (const x of unchecked) {
      console.error(`${rel}:${x.line}: ${x.text} treats a negative load_pe failure code as success; ` +
        'wrap it in checkLoadPeEntry (lib/process-boot.js) or compare it');
      bad++;
    }
  }
  if (doFix) console.log(`check-load-pe-callers: wrapped ${fixed} call sites`);
  else if (bad) { console.error(`check-load-pe-callers: ${bad} unchecked load_pe call sites`); process.exitCode = 1; }
  else console.log(`check-load-pe-callers: OK (${strings} call sites in strings, templates or comments not checked)`);
}

if (require.main === module) main();
module.exports = { sites, codeMask };
