'use strict';

// The handback sequence of a DOS run: every session step in a guest-second
// window, as `cs:ip -> what ended it -> cs:ip`, so a round trip that costs a
// dozen handbacks (a DPMI host reflecting INT 21h through VCPI DE0C, say) can
// be read step by step instead of guessed from the totals.
//
//   node tools/toyvm/dos-app-run.js --app=dos_jazz --guest-seconds=7 \
//     --hook=tools/toyvm/handback-seq.js --seq-from=6 --seq-len=200
//
// Each line: the step's result ('int' a serviced interrupt or VCPI entry,
// 'ran' a slice), where it started, the handback kind the slice counted (none
// for a serviced step), the dispatches it ran, and where it left the guest.
// Paged slices that went to paging-exec.js are marked `oracle`. Read-only: it
// wraps session.step and reads counters, it changes nothing the guest sees.

const { exitKindName } = require('./dos-loop');
const isa = require('./isa');

function attach({ s, now, arg }) {
  const from = Number(arg('seq-from', 0)), len = Number(arg('seq-len', 200));
  const lines = [];
  const orig = s.step.bind(s);
  const hex = n => (n >>> 0).toString(16);
  s.step = () => {
    if (lines.length >= len || now() < from) return orig();
    const vm = s.vm;
    const before = new Map(s.exitCounts);
    const at = `${hex(vm.get('cs'))}:${hex(vm.get('gip'))}`;
    const d0 = s.dispatched, o0 = s.pagedOracle || 0;
    const ex = vm.exports, w0 = ex.pg_wint ? [ex.pg_wint(), ex.pg_wexc(), ex.pg_wiret()] : [0, 0, 0];
    const r = orig();
    // Deliveries the module made itself in this slice: INT n, faults, IRETs.
    const w = ex.pg_wint ? [ex.pg_wint() - w0[0], ex.pg_wexc() - w0[1], ex.pg_wiret() - w0[2]] : [0, 0, 0];
    // CONT's refusals, as the slice left them (dos-loop clears ifarm after).
    const why = `steps ${vm.raw('steps')} smc ${vm.raw('smc')} irqpend ${vm.raw('irqpend')} flags ${hex(vm.raw('flags'))}`;
    let kind = '';
    for (const [k, n] of s.exitCounts) if (n !== (before.get(k) || 0)) kind = exitKindName(k);
    const oracle = (s.pagedOracle || 0) !== o0 ? ' oracle' : '';
    // Where it left: the module's address space, and whether the jump table
    // holds a head for that cs:ip in that space at that base (a miss is why
    // an `early` exit handed back).
    const e = vm.exports, cs = vm.get('cs'), gip = vm.get('gip') >>> 0;
    const jspace = e.get_jspace ? e.get_jspace() : 0;
    const slot = isa.jhash(cs, gip) * 4, jt = s.cache.jtab;
    const jcs = ((cs & 0xffff) | (jspace << 16)) | 0;
    const hit = jt[slot] === (gip | 0) && jt[slot + 1] === jcs && jt[slot + 3] === (e.get_csb() | 0);
    const held = jt[slot] === (gip | 0) ? ` (slot holds space ${jt[slot + 1] >>> 16} base ${hex(jt[slot + 3])})` : '';
    lines.push(`${r} ${at} [${kind || '-'}${oracle}] ${s.dispatched - d0} -> ${hex(cs)}:${hex(gip)}`
      + ` space ${jspace} jtab ${hit ? 'hit' : 'miss' + held} ${why} wasm int/exc/iret ${w.join('/')}`);
    return r;
  };
  return {
    step: async () => {},
    report: () => { for (const l of lines) console.log(l); return { lines }; },
  };
}

module.exports = { attach };
