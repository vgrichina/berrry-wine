'use strict';

// Host-only, single-writer diagnostics. Never used to drive recorder behavior.
// Every slot is atomically invalidated before replacement and published last.
// Readers make one bounded pass; concurrent replacements are reported as loss.
const CAPACITY = 128, WIDTH = 12, HEADER = 4, LIMIT = 0x7ffffffe;
const STAGES = ['', 'crossing', 'native-call', 'scan', 'scan-search', 'scan-wait',
  'diff-copy', 'mem-buffer', 'buffered-write', 'snapshot', 'snapshot-copy',
  'mark', 'boundary-hash-write', 'finish', 'full-hash', 'guest-hash',
  'page-hashes-write', 'final-copy-write', 'end-close'];
const PHASES = ['', 'enter', 'complete', 'throw'];
const KINDS = ['', 'import', 'export', 'instantiate'];

function create(sigs) {
  const buffer = new SharedArrayBuffer((HEADER + (CAPACITY + 3) * WIDTH) * 4);
  const words = new Int32Array(buffer);
  const descriptor = { version: 1, buffer, capacity: CAPACITY,
    imports: sigs.funcImports.map(x => x.name), exports: sigs.exports.map(x => x.name),
    scanner: null, workerCount: 0 };
  let current = null, sequence = 0;
  const fixed = n => HEADER + (CAPACITY + n) * WIDTH;
  const put = (at, t, phase, publication = t ? t.sequence : 0) => {
    Atomics.store(words, at, -1);
    if (!t) { Atomics.store(words, at, 0); return; }
    const values = [t.stage, phase, t.crossing, t.kind, t.name, t.instance,
      t.detail, t.parent ? t.parent.sequence : 0, t.sequence];
    for (let k = 0; k < values.length; k++) Atomics.store(words, at + 1 + k, values[k]);
    Atomics.store(words, at, publication);
  };
  const event = (t, phase) => {
    if (sequence === LIMIT) { Atomics.store(words, 2, 1); return; }
    const seq = ++sequence;
    const entry = { ...t, sequence: seq };
    put(HEADER + ((seq - 1) % CAPACITY) * WIDTH, entry, phase);
    if (t.stage === 1 && phase === 1) put(fixed(1), entry, phase);
    if (t.stage === 1 && phase !== 1) put(fixed(2), entry, phase);
    Atomics.store(words, 0, seq);
  };
  return {
    descriptor,
    begin(stage, detail = 0, kind = '', name = -1, instance = -1) {
      const t = { stage: STAGES.indexOf(stage), detail, parent: current,
        sequence: Math.min(sequence + 1, LIMIT), crossing: current ? current.crossing : 0,
        kind: current ? current.kind : 0, name: current ? current.name : -1,
        instance: current ? current.instance : -1 };
      if (stage === 'crossing') {
        t.crossing = t.sequence; t.kind = KINDS.indexOf(kind); t.name = name; t.instance = instance;
      }
      event(t, 1); current = t; put(fixed(0), current, 1, sequence);
      return t;
    },
    end(t, phase = 'complete') {
      // A recorder operation can throw before its nested stage closes (for
      // example a synchronous file write). Close those abandoned children
      // before restoring the caller, preserving their actual failure phase.
      while (current && current !== t) {
        event(current, PHASES.indexOf('throw'));
        current = current.parent;
      }
      event(t, PHASES.indexOf(phase));
      // Publication guard stays monotonic even when an older parent resumes.
      // Reusing its entry sequence as the guard would permit an ABA read.
      current = t.parent; put(fixed(0), current, 1, sequence);
    },
  };
}

// Transfer the descriptor with postMessage/workerData (do not JSON serialize
// its SABs). The scanner is the recorder's existing control buffer, read only.
function read(descriptor, after = 0) {
  if (!Number.isSafeInteger(after) || after < 0) throw new RangeError('progress cursor');
  if (descriptor.version !== 1 || descriptor.capacity !== CAPACITY ||
      !(descriptor.buffer instanceof SharedArrayBuffer) ||
      descriptor.buffer.byteLength !== (HEADER + (CAPACITY + 3) * WIDTH) * 4)
    throw new TypeError('recorder progress descriptor');
  const words = new Int32Array(descriptor.buffer), sequence = Atomics.load(words, 0);
  let unavailable = 0;
  const get = (at, expected) => {
    const seq = Atomics.load(words, at);
    if (seq <= 0 || (expected !== undefined && seq !== expected)) {
      if (seq < 0 || expected !== undefined) unavailable++;
      return null;
    }
    const v = [];
    for (let k = 1; k <= 9; k++) v.push(Atomics.load(words, at + k));
    if (Atomics.load(words, at) !== seq) { unavailable++; return null; }
    const [stage, phase, crossing, kind, id, instance, detail, parent, entrySequence] = v;
    return { sequence: entrySequence, stage: STAGES[stage], phase: PHASES[phase], crossing,
      kind: KINDS[kind], name: kind === 1 ? descriptor.imports[id] : kind === 2 ? descriptor.exports[id] : null,
      instance, detail, parent };
  };
  const first = Math.max(1, sequence - CAPACITY + 1), records = [];
  for (let seq = Math.max(first, after + 1); seq <= sequence; seq++) {
    const entry = get(HEADER + ((seq - 1) % CAPACITY) * WIDTH, seq);
    if (entry) records.push(entry);
  }
  const current = get(HEADER + CAPACITY * WIDTH);
  const lastCrossingEntered = get(HEADER + (CAPACITY + 1) * WIDTH);
  const lastCrossingCompleted = get(HEADER + (CAPACITY + 2) * WIDTH);
  let scanner = null;
  if (descriptor.scanner) {
    const ctl = new Int32Array(descriptor.scanner, 0, 4);
    const generation = Atomics.load(ctl, 0), done = Atomics.load(ctl, 1);
    scanner = { generation, done, workers: descriptor.workerCount,
      generationChanged: generation !== Atomics.load(ctl, 0) };
  }
  return { sequence, capacity: CAPACITY, overwritten: Math.max(0, first - 1),
    lostSinceCursor: Math.max(0, first - after - 1), unavailable,
    exhausted: Atomics.load(words, 2) !== 0, current, lastCrossingEntered,
    lastCrossingCompleted, scanner, records };
}

module.exports = { create, read };
