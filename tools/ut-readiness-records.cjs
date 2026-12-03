'use strict';
// Emulated guest observations for Windows 98 game compatibility only.
// This module reads copied ValueProbe data; it never reads/calls a guest.
const { parseSpec, parseExpr } = require('../lib/value-probe');

const FIELDS = Object.freeze({
  selection: ['function', 'state', 'object'],
  before: ['frame', 'node', 'object', 'property', 'offset', 'mask', 'destination', 'dword', 'rhs'],
  after: ['frame', 'node', 'object', 'property', 'offset', 'mask', 'destination', 'dword'],
});
const u32 = n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;
const positive = n => Number.isSafeInteger(n) && n > 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const IDENTITY = ['frame', 'node', 'object', 'property', 'offset', 'mask', 'destination'];
const MISSING = Object.freeze([
  'ValueProbe has no immutable invocation-pairing token; invocation pairing cannot be justified by this primitive.',
  'Loaded selected Function/state and property name/class/ownership/inheritance require independent current validation.',
  'Role declarations do not establish loaded-byte identity, decoded entry coverage, true-path execution or object lifetime.',
  'Matching values, including an unchanged true bit, do not prove a particular store executed.',
  'Unobserved entries and disarm intervals have no completeness or absence guarantee.',
]);

function validateConfig(config) {
  if (!config || !positive(config.generation)) throw new Error('config requires a positive generation');
  if (!same(Object.keys(config.roles || {}).sort(), Object.keys(FIELDS).sort()))
    throw new Error('config requires exactly selection, before and after roles');
  for (const key of ['function', 'state', 'object', 'property'])
    if (!u32(config.expected?.[key]) || !config.expected[key]) throw new Error('config expected.' + key + ' requires nonzero u32');
  const seen = new Set();
  for (const [role, fields] of Object.entries(FIELDS)) {
    const r = config.roles?.[role];
    if (!r || typeof r.spec !== 'string' || r.spec.length > 4096 ||
        !/^(?:0x)?[0-9a-f]{1,8}@/i.test(r.spec) || !Number.isInteger(r.slot) || r.slot < 0 || r.slot > 15 ||
        !Number.isInteger(r.probe) || r.probe < 0 || r.probe > 15)
      throw new Error('invalid role: ' + role);
    if (seen.has(r.slot)) throw new Error('roles require distinct slots');
    seen.add(r.slot);
    const p = parseSpec(r.spec);
    const expressions = r.spec.slice(r.spec.indexOf('@') + 1).split('|');
    if (!p.addr || expressions.length !== fields.length || expressions.some(e => e.length > 512))
      throw new Error('invalid role tuple: ' + role);
    if (Object.values(config.roles).filter(x => x.probe === r.probe).length !== 1)
      throw new Error('roles require distinct probe indices');
    if (role === 'selection') continue;
    const expr = Object.fromEntries(fields.map((f, i) => [f, expressions[i]]));
    const ast = Object.fromEntries(fields.map((f, i) => [f, p.exprs[i]]));
    // Validate observable structure, without certifying the original site's ABI.
    for (const [field, expected] of Object.entries({
      node: `[${expr.frame}+4]`, object: `[${expr.frame}+8]`,
      offset: `[${expr.property}+0x48]`, mask: `[${expr.property}+0x5c]`,
      dword: `[${expr.destination}]`,
    })) if (!same(ast[field], parseExpr(expected)))
      throw new Error(`${role}.${field} must observe ${expected} as a full u32 load`);
  }
}

function consumeReadinessRecords(input, config) {
  validateConfig(config);
  const issues = [];
  const rec = input?.recording ?? input;
  const out = { status: 'UNKNOWN', invocationPairing: 'UNKNOWN', storeExecuted: 'UNKNOWN',
    timer: 'UNKNOWN', countdown: 'UNKNOWN', guestExecutionQualification: 'UNKNOWN',
    // Preserve reported evidence even when validation fails. These are copied
    // input claims, not validated counters or proof of observer completeness.
    recordingMetadata: JSON.parse(JSON.stringify({ limit: rec?.limit, observed: rec?.observed,
      suppressed: rec?.suppressed, generation: rec?.generation,
      retained: Array.isArray(rec?.records) ? rec.records.length : null })),
    missingPremises: [...MISSING], issues, observations: [], candidates: [] };
  if (!rec || !Array.isArray(rec.records) || rec.records.length > 256) {
    issues.push('missing recording or more than 256 records; input refused without truncation');
    return out;
  }
  if (!Number.isInteger(rec.limit) || rec.limit < 1 || rec.limit > 256 || rec.records.length > rec.limit ||
      !Number.isSafeInteger(rec.observed) || rec.observed < rec.records.length ||
      !Number.isSafeInteger(rec.suppressed) || rec.suppressed < 0 ||
      rec.suppressed !== rec.observed - rec.records.length ||
      rec.records.length !== Math.min(rec.limit, rec.observed)) issues.push('inconsistent recording counters/budget');
  if (rec.suppressed !== 0) issues.push('suppressed observations: retained prefix is incomplete');
  if (rec.generation !== config.generation) issues.push('reset/rearm or unexpected final generation');
  if (!rec.records.length) issues.push('no retained observations; absence is not evidence');
  for (const [i, r] of rec.records.entries()) {
    const errors = [];
    if (!r || r.sequence !== i + 1) issues.push(`record ${i}: missing, duplicate or reordered sequence`);
    if (r?.generation !== config.generation) issues.push(`record ${i}: reset/rearm or unexpected generation`);
    const matches = Object.entries(config.roles).filter(([, p]) => r && r.spec === p.spec &&
      r.slot === p.slot && r.probe === p.probe && r.addr === '0x' + parseSpec(p.spec).addr.toString(16) &&
      r.eip === parseSpec(p.spec).addr);
    const role = matches.length === 1 ? matches[0][0] : null;
    const tuple = {};
    if (!role) errors.push('unvalidated role/site/spec/slot/probe/EIP identity');
    else {
      const fields = FIELDS[role];
      if (!Array.isArray(r.values) || r.values.length !== fields.length) errors.push('missing/extra tuple values');
      for (const [k, field] of fields.entries()) {
        const v = r.values?.[k];
        tuple[field] = v?.status === 'ok' && u32(v.value) ? v.value : null;
        if (tuple[field] === null) errors.push(field + ': unreadable, missing or non-u32 observation');
      }
      if (role === 'selection') {
        for (const key of FIELDS.selection)
          if (tuple[key] !== config.expected[key]) errors.push('selected ' + key + ' identity mismatch');
      } else {
        for (const [field, key] of [['node', 'function'], ['object', 'object'], ['property', 'property']])
          if (tuple[field] !== config.expected[key]) errors.push(field + ' identity mismatch');
        if (!tuple.frame) errors.push('null/unreadable frame');
        if (tuple.mask === null || tuple.mask === 0 || ((tuple.mask & (tuple.mask - 1)) >>> 0) !== 0)
          errors.push('mask is not a nonzero single-bit u32 BoolProperty mask');
        const end = tuple.object + tuple.offset;
        if (tuple.object === null || tuple.offset === null || end > 0xfffffffc || end !== tuple.destination)
          errors.push('destination != object + offset or full DWORD range wraps');
        if (role === 'before' && tuple.rhs !== 1) errors.push('RHS true value not observed');
      }
    }
    out.observations.push({ index: i, sequence: r?.sequence ?? null, generation: r?.generation ?? null,
      role, tuple, errors, status: 'UNKNOWN',
      // Copy the actual bounded producer payload, including unreadable markers.
      record: r == null ? null : JSON.parse(JSON.stringify(r)) });
  }
  const obs = out.observations;
  const before = obs.filter(o => o.role === 'before');
  const after = obs.filter(o => o.role === 'after');
  const selections = obs.filter(o => o.role === 'selection');
  for (const b of before) {
    const compatible = after.filter(a => a.index > b.index && a.generation === b.generation &&
      !b.errors.length && !a.errors.length && IDENTITY.every(k => b.tuple[k] === a.tuple[k]));
    const selected = selections.filter(s => s.index < b.index && s.generation === b.generation && !s.errors.length);
    const pairs = compatible.length ? compatible : [null];
    const alternatives = [];
    for (const a of pairs) {
      const reasons = [...issues, ...b.errors];
      if (obs.some(o => o.index < (a?.index ?? b.index) &&
          o.index >= (selected[0]?.index ?? b.index) && o.errors.length))
        reasons.push('invalid/unreadable observation within candidate interval');
      if (!a) reasons.push('no later readable same-generation/frame/node/object/property/offset/mask/destination observation');
      if (!selected.length) reasons.push('no prior validated selected Function/state/object observation');
      const competing = a ? before.filter(x => x.index < a.index && !x.errors.length &&
        x.generation === a.generation && IDENTITY.every(k => x.tuple[k] === a.tuple[k])) : [];
      const nested = a && before.some(x => x !== b && x.generation === b.generation &&
        x.index > (selected[0]?.index ?? -1) && x.index < a.index);
      const ambiguity = [];
      if (compatible.length > 1 || competing.length > 1) ambiguity.push('multiple compatible before/after observations; no invocation token');
      if (selected.length > 1) ambiguity.push('repeated selected identity; no selection-to-invocation binding');
      if (nested) ambiguity.push('nested/interleaved before observations; stack pairing is not justified');
      if (a && obs.some(x => x.generation === b.generation && x.index > (selected[0]?.index ?? b.index) &&
          x.index < a.index && (x.role === 'after' || (x.role === 'selection' && x.index > b.index))))
        ambiguity.push('intervening return/selection observation; unmatched identities cannot establish an invocation boundary');
      const checks = a ? {
        expectedAfter: (b.tuple.dword | b.tuple.mask) >>> 0,
        trueBitAfter: ((a.tuple.dword & b.tuple.mask) >>> 0) === b.tuple.mask,
        neighborsPreserved: ((a.tuple.dword & ~b.tuple.mask) >>> 0) === ((b.tuple.dword & ~b.tuple.mask) >>> 0),
        matchesTrueAssignment: a.tuple.dword === ((b.tuple.dword | b.tuple.mask) >>> 0),
        unchanged: a.tuple.dword === b.tuple.dword,
      } : null;
      if (checks && !checks.matchesTrueAssignment) reasons.push('DWORDs do not match true-assignment arithmetic');
      if (checks && !checks.neighborsPreserved) reasons.push('neighboring bits changed');
      const status = reasons.length ? 'UNKNOWN' : ambiguity.length ? 'ambiguous' : 'paired-candidate';
      alternatives.push({ beforeIndex: b.index, afterIndex: a?.index ?? null,
        selectionIndices: selected.map(s => s.index), status, reasons: [...reasons, ...ambiguity], checks,
        invocationPairing: 'UNKNOWN', storeExecuted: 'UNKNOWN' });
    }
    // At most one candidate group per before record (<=256). Alternatives
    // retain every identity-compatible edge, never choose a stack/call token.
    out.candidates.push(alternatives.length === 1 ? alternatives[0] : {
      beforeIndex: b.index, afterIndex: null, selectionIndices: selected.map(s => s.index),
      status: alternatives.some(a => a.status === 'UNKNOWN') ? 'UNKNOWN' : 'ambiguous',
      reasons: [...new Set(alternatives.flatMap(a => a.reasons))], checks: null,
      alternatives, invocationPairing: 'UNKNOWN', storeExecuted: 'UNKNOWN',
    });
  }
  for (const o of obs) {
    const edges = out.candidates.filter(c => c.beforeIndex === o.index || c.afterIndex === o.index ||
      c.alternatives?.some(a => a.afterIndex === o.index) || c.selectionIndices.includes(o.index));
    if (!edges.length) o.errors.push('unmatched observation');
    if (o.errors.length || issues.length || !edges.length) continue;
    o.status = edges.every(e => e.status === 'paired-candidate') ? 'paired-candidate' :
      edges.some(e => e.status === 'ambiguous') ? 'ambiguous' : 'UNKNOWN';
  }
  return out;
}

module.exports = { consumeReadinessRecords, FIELDS };

if (require.main === module) {
  try {
    const fs = require('node:fs');
    if (process.argv.length !== 4) throw new Error('usage: node tools/ut-readiness-records.cjs REPORT.json ROLES.json');
    const read = (file, max) => {
      if (fs.statSync(file).size > max) throw new Error('input file exceeds bounded JSON size');
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    };
    console.log(JSON.stringify(consumeReadinessRecords(read(process.argv[2], 1024 * 1024), read(process.argv[3], 65536)), null, 2));
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
