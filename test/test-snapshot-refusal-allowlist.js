'use strict';
// test-snapshot-refusal-allowlist.js -- the only snapshot refusals are
// non-hermetic states (lib/snapshot/refusals.js ALLOWLIST). Unit tier, and a
// build gate (tools/build.sh step refusal-allowlist).
//
//   tl;dr
//   1. The allowlist is exactly the six non-hermetic environments: vlan room
//      wire, --real-ticks, external control-client input lease, a named
//      event held by a process outside the saved tree, a network wait
//      (yield 8), a wall-clock-deadline diagnostic observer.
//   2. Statically, over lib/**/*.js and test/run.js: every refusal-producing
//      region -- a part's `quiesce` hook, a backend's snapshotQuiesce(), the
//      registry's quiesce, the Worker's snapshotSave reply and the process
//      tree's save -- is tokenized (comments, strings and templates aware),
//      and every string or template literal in a value position (after
//      `return`, `=>`, a ternary `?`/`:`, `||`, `??`, or as `reason:`) must be
//      an argument of nonHermetic(key, ...), invariant(...), assertAllowed(...)
//      or an Error. Anything else is a refusal string outside the allowlist.
//   3. Every nonHermetic('key', ...) call anywhere names an allowlisted key.
//   It prints every allowlisted refusal it found (file:line key detail).
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ALLOWLIST, nonHermetic, keyOf, assertAllowed } = require('../lib/snapshot/refusals');

const ROOT = path.join(__dirname, '..');
const EXPECTED = ['control-lease', 'named-event-peer', 'network-wait', 'real-ticks', 'vlan-room', 'wall-clock-observer'];

// --- tokenizer -------------------------------------------------------------
// Tokens: { t: 'str'|'id'|'p'|'num', v, at }. Regex literals are rare in
// these regions; a '/' after a value token is division, else a regex.
function tokenize(src) {
  const out = [];
  let i = 0;
  const valueEnd = () => { const p = out[out.length - 1]; return p && (p.t === 'id' || p.t === 'num' || p.t === 'str' || p.v === ')' || p.v === ']' || p.v === '}'); };
  const template = () => {           // at a backtick; returns after the closing one
    const at = i; i++;
    let text = '';
    while (i < src.length && src[i] !== '`') {
      if (src[i] === '\\') { text += src.slice(i, i + 2); i += 2; continue; }
      if (src[i] === '$' && src[i + 1] === '{') {
        i += 2; let depth = 1; text += '${';
        while (i < src.length && depth) {
          const c = src[i];
          if (c === '`') { template(); continue; }
          if (c === '\'' || c === '"') { const q = c; i++; while (i < src.length && src[i] !== q) i += src[i] === '\\' ? 2 : 1; i++; continue; }
          if (c === '{') depth++; else if (c === '}') depth--;
          i++;
        }
        text += '}';
        continue;
      }
      text += src[i++];
    }
    i++;
    return { t: 'str', v: text, at };
  };
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2) + 2; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '\'' || c === '"') {
      const at = i; i++; let v = '';
      while (i < src.length && src[i] !== c) { if (src[i] === '\\') { v += src.slice(i, i + 2); i += 2; } else v += src[i++]; }
      i++; out.push({ t: 'str', v, at }); continue;
    }
    if (c === '`') { out.push(template()); continue; }
    if (c === '/' && !valueEnd()) {           // regex literal
      const at = i; i++; let cls = false;
      while (i < src.length && (cls || src[i] !== '/')) { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; i++; }
      i++; while (/[a-z]/.test(src[i] || '')) i++;
      out.push({ t: 'num', v: 'regex', at }); continue;
    }
    if (/[A-Za-z_$]/.test(c)) { const at = i; let v = ''; while (/[\w$]/.test(src[i] || '')) v += src[i++]; out.push({ t: 'id', v, at }); continue; }
    if (/[0-9]/.test(c)) { const at = i; while (/[\w.]/.test(src[i] || '')) i++; out.push({ t: 'num', v: 'n', at }); continue; }
    const three = src.slice(i, i + 3), two = src.slice(i, i + 2);
    const p = ['===', '!==', '...', '>>>', '**='].includes(three) ? three
      : ['=>', '||', '&&', '??', '?.', '==', '!=', '<=', '>=', '+=', '-=', '>>', '<<'].includes(two) ? two : c;
    out.push({ t: 'p', v: p, at: i }); i += p.length;
  }
  return out;
}

// --- region extraction -----------------------------------------------------
// From token index s (the first token of a function value or a block), the
// index one past its end: a `{...}` block, `(...) => {...}`, `(...) => expr`
// (ends at a `,` `;` or closer at depth 0), or `function (...) {...}`.
const OPEN = { '(': ')', '[': ']', '{': '}' };
function matchClose(toks, s) {
  let depth = 0;
  for (let k = s; k < toks.length; k++) {
    const v = toks[k].t === 'p' ? toks[k].v : null;
    if (v && OPEN[v]) depth++;
    else if (v === ')' || v === ']' || v === '}') { depth--; if (!depth) return k + 1; }
  }
  return toks.length;
}
function valueEnd(toks, s) {
  let k = s;
  if (toks[k].v === 'async') k++;
  if (toks[k].v === 'function') { while (toks[k].v !== '{') k++; return matchClose(toks, k); }
  if (toks[k].v === '{') return matchClose(toks, k);
  if (toks[k].v === '(') k = matchClose(toks, k); else if (toks[k].t === 'id') k++;
  if (toks[k] && toks[k].v === '=>') {
    k++;
    if (toks[k].v === '{') return matchClose(toks, k);
    let depth = 0;
    for (; k < toks.length; k++) {
      const v = toks[k].t === 'p' ? toks[k].v : null;
      if (v && OPEN[v]) depth++;
      else if (v === ')' || v === ']' || v === '}') { if (!depth) return k; depth--; }
      else if ((v === ',' || v === ';') && !depth) return k;
    }
  }
  return k;
}
function regions(file, toks) {
  const out = [];
  for (let k = 0; k < toks.length; k++) {
    const a = toks[k], b = toks[k + 1], c = toks[k + 2];
    if (!b) break;
    // quiesce: <fn>   (a part hook)
    if (a.t === 'id' && a.v === 'quiesce' && b.v === ':' && c) out.push(['quiesce hook', k + 2, valueEnd(toks, k + 2)]);
    // const quiesce = ctx => ...   (the registry)
    else if (a.v === 'const' && b.v === 'quiesce' && c.v === '=') out.push(['registry quiesce', k + 3, valueEnd(toks, k + 3)]);
    // snapshotQuiesce() { ... }   (a backend method)
    else if (a.t === 'id' && a.v === 'snapshotQuiesce' && b.v === '(' && toks[k - 1] && toks[k - 1].v !== '.') {
      const close = matchClose(toks, k + 1);
      if (toks[close] && toks[close].v === '{') out.push(['snapshotQuiesce', close, matchClose(toks, close)]);
    }
    // if (msg.t === 'snapshotSave') { ... }   (the Worker's reply)
    else if (a.t === 'str' && a.v === 'snapshotSave' && toks[k - 1].v === '===' && b.v === ')' && c.v === '{')
      out.push(['Worker snapshotSave', k + 2, matchClose(toks, k + 2)]);
  }
  // The process tree's save (child reasons bubble through it).
  if (file.endsWith(path.join('snapshot', 'process-tree.js'))) {
    for (let k = 0; k + 3 < toks.length; k++)
      if (toks[k].v === 'const' && toks[k + 1].v === 'save' && toks[k + 2].v === '=') out.push(['tree save', k + 3, valueEnd(toks, k + 3)]);
  }
  return out;
}

// --- literal classification --------------------------------------------------
const WRAPPERS = new Set(['nonHermetic', 'invariant', 'invariantError', 'assertAllowed', 'Error', 'require', 'log', 'warn']);
const VALUE_BEFORE = new Set(['return', '=>', '?', '||', '??']);
function inWrapperCall(toks, s, k) {
  // Walk back from k to s: is k inside the argument list of a wrapper call?
  let depth = 0;
  for (let j = k - 1; j >= s; j--) {
    const v = toks[j].t === 'p' ? toks[j].v : null;
    if (v === ')' || v === ']' || v === '}') depth++;
    else if (v === '(' || v === '[' || v === '{') {
      if (depth) { depth--; continue; }
      if (v === '(' && toks[j - 1] && toks[j - 1].t === 'id' && WRAPPERS.has(toks[j - 1].v)) return toks[j - 1].v;
    }
  }
  return null;
}
function returnedLiterals(toks, s, e) {
  const bad = [];
  for (let k = s; k < e; k++) {
    const tok = toks[k];
    if (tok.t !== 'str') continue;
    const prev = toks[k - 1];
    let value = VALUE_BEFORE.has(prev.v);
    if (prev.v === ':') {
      // An object key's colon (`{ t: 'x'`, `, reason: 'x'`) is not a ternary,
      // except `reason:` / `error:`, which is exactly a refusal reply.
      const key = toks[k - 2], before = toks[k - 3];
      const objectKey = key && (key.t === 'id' || key.t === 'str') && before && (before.v === '{' || before.v === ',');
      value = !objectKey || key.v === 'reason';
    }
    if (!value) continue;
    if (inWrapperCall(toks, s, k)) continue;
    bad.push(tok);
  }
  return bad;
}

// --- scan --------------------------------------------------------------------
function jsFiles(dir) {
  const out = [];
  for (const n of fs.readdirSync(dir)) {
    const p = path.join(dir, n);
    if (fs.statSync(p).isDirectory()) out.push(...jsFiles(p));
    else if (n.endsWith('.js')) out.push(p);
  }
  return out;
}
const lineOf = (src, at) => src.slice(0, at).split('\n').length;

function scan() {
  const files = [...jsFiles(path.join(ROOT, 'lib')), path.join(ROOT, 'test', 'run.js')];
  const violations = [], found = [], keysUsed = [];
  let regionCount = 0;
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    if (!/quiesce|snapshotSave|nonHermetic/.test(src)) continue;
    const toks = tokenize(src);
    for (let k = 0; k + 2 < toks.length; k++) {
      if (toks[k].v === 'nonHermetic' && toks[k + 1].v === '(' && toks[k + 2].t === 'str' && toks[k - 1].v !== 'const' &&
          !(toks[k - 1].v === ',' || toks[k - 1].v === '{')) {
        keysUsed.push({ where: `${rel}:${lineOf(src, toks[k].at)}`, key: toks[k + 2].v,
          detail: toks[k + 4] && toks[k + 4].t === 'str' ? toks[k + 4].v : '(computed)' });
      }
    }
    for (const [kind, s, e] of regions(file, toks)) {
      regionCount++;
      for (const tok of returnedLiterals(toks, s, e))
        violations.push(`${rel}:${lineOf(src, tok.at)} (${kind}): refusal string outside the allowlist: '${tok.v.slice(0, 120)}'`);
    }
  }
  for (const u of keysUsed) {
    if (Object.prototype.hasOwnProperty.call(ALLOWLIST, u.key)) found.push(u);
    else violations.push(`${u.where}: nonHermetic('${u.key}') is not an allowlisted key`);
  }
  return { violations, found, regionCount, fileCount: files.length };
}

// --- self-test of the scanner on fixtures ------------------------------------
function selfTest() {
  const probe = src => {
    const toks = tokenize(src);
    return regions('x.js', toks).flatMap(([, s, e]) => returnedLiterals(toks, s, e).map(t => t.v));
  };
  assert.deepEqual(probe(`reg.register({ id: 'a', quiesce: () => x ? 'busy' : null, save });`), ['busy']);
  assert.deepEqual(probe(`reg.register({ quiesce: () => { if (a) return \`slot \${n} busy\`; return null; } });`), ['slot ${} busy']);
  assert.deepEqual(probe(`reg.register({ quiesce: () => x ? nonHermetic('vlan-room', 'room') : null });`), []);
  assert.deepEqual(probe(`class A { snapshotQuiesce() { if (this.x) invariant('stopped'); if (k === 'gpu') return null; return y || 'late'; } }`), ['late']);
  assert.deepEqual(probe(`if (msg.t === 'snapshotSave') { const busy = a ? 'one' : b ? nonHermetic('network-wait', 'two') : null;
    send({ t: 'snapshotSaved', seq, reason: busy }); send({ t: 'snapshotSaved', reason: 'three' }); }`), ['one', 'three']);
  assert.deepEqual(probe(`reg.register({ quiesce: () => { throw new Error('x'); }, save: () => 'not a refusal' });`), []);
}

// Returns the PASS line, or null after printing each violation. The build runs
// it from tools/check-wat-js-constants.js (no extra process); the unit tier
// runs this file.
function run({ verbose = true } = {}) {
selfTest();
assert.deepEqual(Object.keys(ALLOWLIST).sort(), EXPECTED, 'the allowlist is exactly the non-hermetic environments');
assert.equal(keyOf(nonHermetic('vlan-room', 'x')), 'vlan-room');
assert.equal(keyOf('child 7: ' + nonHermetic('real-ticks', 'x')), 'real-ticks', 'a bubbled reason keeps its key');
assert.throws(() => assertAllowed('p', 'p: busy'), /snapshot invariant/);
const { violations, found, regionCount, fileCount } = scan();
if (verbose) for (const f of found) console.log(`  allowlisted  ${f.key.padEnd(20)} ${f.where}  ${f.detail}`);
if (violations.length) {
  for (const v of violations) console.error(`FAIL ${v}`);
  console.error(`FAIL test-snapshot-refusal-allowlist: ${violations.length} refusal(s) outside the non-hermetic allowlist`);
  return null;
}
assert.ok(regionCount >= 10, `found ${regionCount} refusal regions: the scanner lost them`);
const keys = new Set(found.map(f => f.key));
for (const k of EXPECTED) assert.ok(keys.has(k), `allowlisted refusal '${k}' has no producer left: drop it from the allowlist`);
return `PASS test-snapshot-refusal-allowlist: ${regionCount} refusal regions in ${fileCount} files; ${found.length} refusals, all non-hermetic (${[...keys].sort().join(', ')})`;
}
module.exports = { run };
if (require.main === module) {
  const line = run();
  if (!line) process.exit(1);
  console.log(line);
}
