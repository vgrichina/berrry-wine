'use strict';

// CLI experiment flags, per-instance setup and worker inheritance live together.
// Add a flag here with its application below; run.js only supplies the runtime.
const { reportExperiments } = require('./runner-experiment-report');

// 07e-uop-compiler.wat's decline reasons, by code ($uop_decline_count).
const UOP_REASONS = [null, 'scan-limit', 'overlap', 'head-unsupported', 'no-backedge', 'loop-too-big',
  'seam-ambiguous', 'long-block', 'unreached-block', 'demand-no-fixpoint', 'branch-mid-block',
  'dead-flags-consumed', 'dead-cf', 'cf-no-recipe', 'cf-kind', 'dead-flags-rec', 'rec-no-recipe', 'rec-kind',
  'dead-flags-jcc', 'kind', 'too-many-windows', 'label', 'arg', 'too-many-temps', 'program-too-big',
  'ranges-full', 'scratch-overflow', 'call-indirect', 'mmx-declined', 'mmx-form', 'stack-fwd'];

function createRunnerExperiments({ hasFlag, getArg, env = process.env, log = console.log,
  appPolicy = () => null }) {
  // appPolicy() is the --app registry entry (or null), read lazily because
  // run.js resolves it after building this object. An app opts out of a
  // default-on tier with `uop: false` in lib/apps.js.
  // --trace-loopmatch[=0xEIP]: at decode time, dump the emitted op sequence of
  // every self-loop block (or just the one at 0xEIP). Prints the block's entry,
  // op count and each (handler index, operand) -- the input the Design A matcher
  // in src/07b-loop-match.wat actually sees. See docs/loop-idiom-superops-design.md
  const TRACE_LOOPMATCH = hasFlag('trace-loopmatch') || getArg('trace-loopmatch', null) !== null;
  const TRACE_LOOPMATCH_EIP = (() => {
    const v = getArg('trace-loopmatch', null);
    return v && v !== 'true' ? (parseInt(v, 16) | 0) : 0;
  })();
  // The decode-time trace has no channel but log_i32, which lib/host-imports.js
  // gates on DBG_INV. Asking for the flag is asking for the output.
  if (TRACE_LOOPMATCH) env.DBG_INV = '1';
  // LUT_RUN is independently enabled by default; COPY_RUN remains disabled.
  // The broad legacy switch controls both, while the family switches allow a
  // useful LUT A/B without opting into COPY's historical Storm divergence.
  const LOOP_SUPEROPS = hasFlag('loop-superops');
  const NO_LOOP_SUPEROPS = hasFlag('no-loop-superops');
  const LUT_SUPEROPS = hasFlag('lut-superops');
  const NO_LUT_SUPEROPS = hasFlag('no-lut-superops');
  const COPY_SUPEROPS_ARG = hasFlag('copy-superops');
  const NO_COPY_SUPEROPS = hasFlag('no-copy-superops');
  // --block-exec: run every eligible basic block through the per-block executor
  // (H458) instead of dispatching its ops one at a time. Default OFF, decode
  // time, so it steers only blocks decoded after it is applied — which is why it
  // is set before the first batch and on every per-thread instance.
  // --block-exec-stats prints installs/declines/runs and the native-vs-fallback
  // op split at exit; that split is the migration meter, not a curiosity.
  // docs/block-executor-design.md.
  // --tree-fold named the second half of the same machine and is now an alias.
  // One round of deprecation: it still works, and it says so.
  const TREE_FOLD_ALIAS = hasFlag('tree-fold');
  if (TREE_FOLD_ALIAS) {
    log('[deprecated] --tree-fold is now --block-exec: the self-loop fold '
      + 'and the block executor are one descriptor format and one handler. '
      + 'Passing --block-exec instead does exactly this.');
  }
  const BLOCK_EXEC = hasFlag('block-exec') || TREE_FOLD_ALIAS;
  // The micro-op tier (src/07d-uop-engine.wat + 07e-uop-compiler.wat), ON by
  // default since 2026-09-28; --no-uop (or `uop: false` on the app) turns it
  // off, and --uop is accepted and a no-op. A branch target entered 256 times
  // is handed to the x86 -> micro-op lowering; a loop it accepts runs as a
  // program until it leaves. Every guest thread's instance gets it too
  // (recordInherited), each compiling into its own arena, since a program
  // names its instance's registers. docs/uop-tier-design.md.
  const uopWanted = () => !hasFlag('no-uop') && (appPolicy() || {}).uop !== false;
  // --aggressive-stack (or `aggressiveStack: true` on the app): the tier also
  // elides a push and the pop that takes it back when nothing between can
  // observe the slot, forwarding exact ESP/EBP-relative accesses to the
  // push's temp (07e $uc_sp_block). Opt-in: an elided slot is not in guest
  // memory while the pair is open. docs/uop-tier-design.md.
  const aggrWanted = () => uopWanted() && (hasFlag('aggressive-stack') || (appPolicy() || {}).aggressiveStack === true);
  // mul/imul r/m32 (F7 /4 /5, 07e kind 25) on by default since 2026-12-10;
  // --no-uop-muldiv or `uopMuldiv: false` turns it off. div/idiv (/6 /7,
  // kind 26) stays opt-in: --uop-muldiv-mask=3 (bit 0 mul/imul, bit 1
  // div/idiv). A divide that would fault leaves the program at the div,
  // threaded code raises. docs/uop-tier-design.md §36.
  const muldivWanted = () => uopWanted() && !hasFlag('no-uop-muldiv') && (appPolicy() || {}).uopMuldiv !== false;
  // --uop-muldiv-mask=N: bit 0 mul/imul, bit 1 div/idiv; bare --uop-muldiv
  // (the old opt-in) still means both
  const muldivMask = () => (muldivWanted() ? +getArg('uop-muldiv-mask', hasFlag('uop-muldiv') ? 3 : 1) : 0);
  // bswap r32 and shld/shrd r32,r32,imm8 (07e kinds 36/37; on by default,
  // --no-uop-intx or `uopIntx: false`). docs/uop-tier-design.md §36.
  const intxWanted = () => uopWanted() && !hasFlag('no-uop-intx') && (appPolicy() || {}).uopIntx !== false;
  // Opt-in tier widenings, each its own A/B arm (07e):
  //   --uop-icall   call [reg+disp] / call [reg] / call reg (FF /2) with a
  //                 guarded inline cache of the target the slot held at
  //                 compile time; a mismatch leaves at the call.
  //   --uop-iat     call [abs] into a guest DLL, the same guard; a target in
  //                 the thunk zone stays an exit.
  const icallWanted = () => uopWanted() && (hasFlag('uop-icall') || (appPolicy() || {}).uopIcall === true);
  const iatWanted = () => uopWanted() && (hasFlag('uop-iat') || (appPolicy() || {}).uopIat === true);
  // SSE (07e kind 34), on by default since 2026-12-12 (docs/uop-tier-design.md
  // §43): each XMM instruction one 07d op calling the 06c handler the
  // threaded decoder picks, a memory form proved in a window first.
  // --no-uop-sse (or `uopSse: false` on the app) turns it off; --uop-sse is
  // accepted and changes nothing. The hot forms are 07d ops of their own
  // (120-142, the 06c arm inline, no handler call) unless --no-uop-sse-native
  // (`uopSseNative: false`). Compile-time per instance, so inherited.
  const sseWanted = () => uopWanted() && !hasFlag('no-uop-sse') && (appPolicy() || {}).uopSse !== false;
  const sseNativeWanted = () => sseWanted() && !hasFlag('no-uop-sse-native') && (appPolicy() || {}).uopSseNative !== false;
  const WIDEN = [['set_uop_icall', icallWanted], ['set_uop_iat', iatWanted]];
  // Call-indirect retry (docs/uop-tier-design.md §46, on by default since
  // 2026-12-13): a head that would decline call-indirect recompiles once with
  // the inline cache forced on for it, [esp+disp] slots included.
  // --no-uop-icall-retry or `uopIcallRetry: false` on the app turns it off;
  // --uop-icall-retry is accepted and changes nothing.
  const icallRetryWanted = () => uopWanted() && !hasFlag('no-uop-icall-retry') &&
    (appPolicy() || {}).uopIcallRetry !== false;
  // MMX (07e kind 27, on by default; --no-uop-mmx or `uopMmx: false` on the
  // app turns it off): MMX instructions lowered into the program over the
  // per-thread $MMX_FILE instead of declining the head. --uop-mmx=decline
  // (set_uop_mmx 2) refuses every MMX instruction as reason 28, the tier as
  // it was from d1c848083 to 2026-12-10: the A/B control.
  const mmxWanted = () => uopWanted() && !hasFlag('no-uop-mmx') && (appPolicy() || {}).uopMmx !== false;
  const mmxMode = () => (mmxWanted() ? (getArg('uop-mmx', null) === 'decline' ? 2 : 1) : 0);
  // REP MOVS/STOS as bulk COPY/FILL ops (07e kind 30, 07d 82/83; on by
  // default, --no-uop-rep turns it off and the tier declines such heads).
  const repWanted = () => uopWanted() && !hasFlag('no-uop-rep') && (appPolicy() || {}).uopRep !== false;
  // x87 (07e kind 32, 07d X87M/X87MS/X87R; on by default, --no-uop-x87 or
  // `uopX87: false` turns it off, with the ES/CS/SS/DS prefixes and FWAIT).
  const uopX87Wanted = () => uopWanted() && !hasFlag('no-uop-x87') && (appPolicy() || {}).uopX87 !== false;
  // --no-uop-x87-native: every x87 form as an 88-90 service op, none as a
  // native 07d 91-107 op in $uop_fast (A/B and fallback coverage).
  const uopX87NativeWanted = () => !hasFlag('no-uop-x87-native');
  // LEAVE (07e kind 33; on by default, --no-uop-leave or `uopLeave: false`).
  const uopLeaveWanted = () => uopWanted() && !hasFlag('no-uop-leave') && (appPolicy() || {}).uopLeave !== false;
  // Trace heads (on by default; --no-uop-trace-heads or `uopTraceHeads: false`
  // on the app turns them off; --uop-trace-heads=MIN,MAX[,CHAINED] sets the limits,
  // CHAINED the floor of a trace holding a RET or chaining call edge, default 3): a hot
  // head with no back edge is lowered as a forward trace -- straight-line
  // code, both arms of a branch, calls and rets to an in-region call -- of
  // MIN..MAX instructions (default 8..160) instead of declined as no-backedge
  // (07e $uc_form_trace). The hotness gate is still --block-exec-walk-k.
  const UOP_TRACE_ARG = getArg('uop-trace-heads', null);
  const traceWanted = () => uopWanted() && !hasFlag('no-uop-trace-heads') &&
    (appPolicy() || {}).uopTraceHeads !== false;
  const TRACE_LIMITS = (() => {
    const [mn = '0', mx = '0', ch = '0'] = (UOP_TRACE_ARG && UOP_TRACE_ARG !== 'true' ? UOP_TRACE_ARG : '').split(',');
    return [parseInt(mn, 10) || 0, parseInt(mx, 10) || 0, parseInt(ch, 10) || 0];
  })();
  // --uop-poor-work=N: the x86 instructions per entry a trace program must
  // average to escape the poor-program retirement (07d $uop_poor_check,
  // default 16; docs/uop-tier-design.md §21.1). A huge N restores the
  // blocks-only rule for traces.
  const UOP_POOR_WORK = getArg('uop-poor-work', null);
  // --no-uop-trace-cut: traces leave only through a branch again (07e
  // $uc_trace_cut; docs/uop-tier-design.md §21.3). On by default; it only
  // acts under --branch-clock.
  const NO_UOP_TRACE_CUT = hasFlag('no-uop-trace-cut');
  // --no-uop-mcopy: runs of dword mov pairs stay one LD/ST per instruction
  // instead of one MCOPY (07e $uc_mcopy_on; docs/uop-tier-design.md §21.4).
  const NO_UOP_MCOPY = hasFlag('no-uop-mcopy');
  // --no-uop-volatile: 07d's volatile-code table off -- programs lower code
  // the guest keeps patching again (A/B; $uop_vol_note).
  const NO_UOP_VOLATILE = hasFlag('no-uop-volatile');
  // --no-uop-hot-sticky: a foreign head resets a hot-table slot on sight again
  // instead of wearing its count down (07c $bx_hot_sticky; §21.5).
  const NO_UOP_HOT_STICKY = hasFlag('no-uop-hot-sticky');
  // --uop-hot-age=N: halve every sticky hot count each N hot-table bumps
  // (07c $bx_hot_age; 0 = never, the section-21.5 behaviour; §22).
  const UOP_HOT_AGE = getArg('uop-hot-age', null);
  // --uop-evict=N: a full uop arena evicts cold programs with a CLOCK cursor
  // instead of flushing all (07d $uop_place; N = enters since the cursor's
  // last pass that keep a program; 0 = the full flush).
  const UOP_EVICT = getArg('uop-evict', null);
  // --uop-desk-bump: $run's desk counts indirect jmp/call targets, API returns
  // and batch starts toward the hot gate as well (04 $uop_desk_bump; off by
  // default, docs/uop-tier-design.md section 37.8).
  const UOP_DESK_BUMP = hasFlag('uop-desk-bump');
  // --uop-icg-mega=N: an --uop-icall/--uop-iat site whose guard has failed N
  // times is megamorphic: programs failing there are killed and recompiled
  // without its inline cache (07d $uop_icg_mega, default 32; 0 = never; §23).
  const UOP_ICG_MEGA = getArg('uop-icg-mega', null);
  // --uop-icg-respec=N: a site past that bar is re-specialized (program
  // killed, fails reset, recompiled around the slot's new target) up to N
  // times before it is refused (07d $uop_icg_respec, default 0; §46).
  const UOP_ICG_RESPEC = getArg('uop-icg-respec', null);
  // --uop-evict-strikes=N[:BLOCKS[:REGIME]]: once an arena has evicted REGIME
  // programs since its last flush-all (default 2048), a program the eviction
  // cursor takes before it ran BLOCKS blocks (default 4096) is a strike on its
  // head; at N strikes the head stays threaded (07d $uop_strike, default 2;
  // 0 = off; uop-tier-design section 50).
  const UOP_EVICT_STRIKES = getArg('uop-evict-strikes', null);
  const strikeArgs = () => String(UOP_EVICT_STRIKES).split(':').map(Number);
  const strikeRegime = () => {
    if (UOP_EVICT_STRIKES !== null) return strikeArgs()[2];
    const value = hasFlag('no-app-uop-gate') ? undefined : appPolicy()?.uopGate?.strikeRegime;
    return Number.isInteger(value) ? value : undefined;
  };
  // --no-uop-retry-ladder / --uop-retry-ladder=N: what 07e $uc_lower_head
  // tries after a failed calls-followed attempt (a mask: 1 cut only the
  // icall sites, 2 halve the span first, 4 keep a call head's own call in
  // the nocall retry, 8 halve on loop-too-big too; 0 the pre-section-24
  // order). The wasm default is 15 since 2026-12-12 (§43); a bare
  // --uop-retry-ladder means 15. docs/uop-tier-design.md §24.
  // --uop-opt=MASK: the stacked optimizer passes (07d $uop_opt; bits in
  // docs/design/uop-optimizer-pipeline.md §10.1), each its own bit, default 0.
  // High bits: 0x10000 V2c, 0x20000/0x40000 C3r/C3e, 0x80000 X87N, 0x100000
  // X87CB, 0x200000 call chaining (never without 0x400000 call-target heads).
  // Hex (0x1ff) or decimal. Compile-time per instance, so inherited.
  const UOP_OPT = (() => { const v = getArg('uop-opt', null); return v === null || v === 'true' ? null : Number(v) >>> 0; })();
  const uopOptWanted = () => uopWanted() && UOP_OPT !== null;
  // --uop-opt2=MASK: the second mask word (07d $uop_opt2: 0x1 CHKF, 0x2 SEAMS,
  // 0x4 COARSE opt-in). Same contract as --uop-opt.
  const UOP_OPT2 = (() => { const v = getArg('uop-opt2', null); return v === null || v === 'true' ? null : Number(v) >>> 0; })();
  const uopOpt2Wanted = () => uopWanted() && UOP_OPT2 !== null;
  // --uop-xrange=LO:HI (hex): --uop-census exits into [LO,HI) count apart
  // (07d set_uop_xrange), e.g. a pacing busy-wait a window should leave out
  // --uop-heads=LO:HI (hex): debug, main instance compiles only heads in
  // [LO,HI) (07d set_uop_heads) -- bisect which program moves a batch stop.
  const UOP_HEADS = (() => { const v = getArg('uop-heads', null); if (!v || v === 'true') return null;
    const [lo, hi] = v.split(':').map(t => Number(t) >>> 0); return [lo, hi]; })();
  const UOP_XRANGE = (() => { const v = getArg('uop-xrange', null); if (!v || v === 'true') return null;
    const [lo, hi] = v.split(':').map(t => Number(t) >>> 0); return [lo, hi]; })();
  const UOP_RETRY_LADDER = hasFlag('no-uop-retry-ladder') ? 0
    : (() => { const v = getArg('uop-retry-ladder', null); return v === null ? null : v === 'true' ? 15 : Number(v) | 0; })();
  // --uop-census: log every head's verdict (installed / declined + reason),
  // every poor retirement and code-write kill with the program's counts, every
  // flush, and the live programs at exit. The records go through log_i32, so
  // this turns DBG_INV on; read them with tools/uop-census.js.
  const UOP_CENSUS = hasFlag('uop-census');
  // --uop-win-census: classify every uop window proof and re-guard by the
  // memory it landed on, and read the VirtualAlloc backing's contiguity at
  // exit (test/runner-win-census.js). Main instance only.
  const UOP_WIN_CENSUS = hasFlag('uop-win-census');
  // --uop-x87-census: the x87 forms that reach 07d's $uop_x87 service path
  // (every x87 op the native $uop_fast arms do not take), by form. Main
  // instance only.
  const UOP_X87_CENSUS = hasFlag('uop-x87-census');
  // --uop-reguard-span=BYTES: how far a uop re-guard may grow its window
  // around the page it missed on (07d $uop_reguard_wide; default 64KB, 4096 =
  // the old one-page window). Every instance: each thread re-guards its own.
  const UOP_REGUARD_SPAN = getArg('uop-reguard-span', null);
  // --uop-reguard-lazy: a re-guard widens only when the slot is walking
  // (07d $uop_rg_walking); otherwise it proves its one page. Every instance.
  // --uop-reguard-lazy=sparse: only for pages outside the direct window.
  const UOP_REGUARD_LAZY = getArg('uop-reguard-lazy', null) === 'sparse' ? 2 : hasFlag('uop-reguard-lazy') ? 1 : 0;
  // --no-fpu-direct: 06 $fpu_exec_mem's direct-f64 memory forms off (A/B)
  const NO_FPU_DIRECT = hasFlag('no-fpu-direct');
  // --x87-double (or `x87Double: true` on the app): Mode B, INEXACT by design,
  // opt-in only. FLD m80 / FILD m64 / FRSTOR round to f64 and x87 register
  // moves copy the f64 without the exactness test (06 $fpu_ext never set by
  // x87 code). Guest-visible, so it stays in the snapshot fingerprint
  // (docs/uop-tier-design.md §49).
  const x87DoubleWanted = () => hasFlag('x87-double') || (appPolicy() || {}).x87Double === true;
  // --uop-r2-window=LO:HI: R2 (0x800) keeps contexts only in the LO..HI-1th
  // program that would keep them, in compile order -- to bisect a diff.
  const UOP_R2_WINDOW = getArg('uop-r2-window', null);
  if (UOP_CENSUS) env.DBG_INV = '1';
  // --branch-clock: one guest-clock block per executed x86 branch, not per
  // threaded block cut ($branch_clock in 05-alu). Pass it to BOTH arms of any
  // A/B whose tier re-decodes code, or the arms run on different clocks.
  const BRANCH_CLOCK = hasFlag('branch-clock');
  // --code-write-legacy: the A/B arm for the store filter's old answer, "code
  // page bit OR inside the sparse generated-code min..max span" (04-cache
  // $code_write_legacy). Default is page-exact over the whole guest space.
  const CODE_WRITE_LEGACY = hasFlag('code-write-legacy');
  // --smc-same-block (or `smcSameBlock: true` on the app): decoder checkpoints
  // so a store that rewrites a later instruction of its own running block is
  // seen at once (04-cache $smc_same_block). Opt-in; costs a dispatch per store.
  const smcWanted = () => hasFlag('smc-same-block') || (appPolicy() || {}).smcSameBlock === true;
  // --sse-fast (or `sseFast: true` on the app): dedicated threaded handlers
  // for the SSE2 double-runtime register forms (06c 502-511), decode-time.
  const sseFastWanted = () => hasFlag('sse-fast') || (appPolicy() || {}).sseFast === true;
  // --no-delphi-fold: the Delphi System RTTI/LStr helpers (_LStrClr, _LStrAsg,
  // _FinalizeRecord, _FinalizeArray, _CopyRecord) run as their guest bodies
  // instead of handler 395 (10-helpers-delphi-fold.wat). On by default;
  // decode-time, so set before the first decode and on every thread.
  const NO_DELPHI_FOLD = hasFlag('no-delphi-fold');
  // --gm-fold=MASK: the Game Maker runner part of that fold (bit 0 the
  // variable-list scan, 1 the instance-table reads, 2 _FinalizeArray over
  // records, 3 the line collision scan, 4 the point collision scan, 5 the
  // collision-event pass, 6 the object-filter instance loop, 7 the GML
  // evaluator, 8 script record copies, 9 single-string record arrays).
  // Default 0x7F on every thread. Bits 8 and 9 are execution-time gates.
  const GM_FOLD = getArg('gm-fold', null);
  // --gml-diff: the GM 8 GML evaluator's differential test (bit 7 of
  // --gm-fold; 10-helpers-gml-eval.wat): each call its plan accepts runs as
  // the guest body and is compared with the plan at the return.
  const GML_DIFF = hasFlag('gml-diff');
  // --no-uop-nobump: turn off the page index's no-bump mark (01-header
  // PAGE_INDEX_NOBUMP) -- heads with a settled uop verdict stop counting
  // toward hotness and taken Jccs into them keep the inline fast path.
  const NO_UOP_NOBUMP = hasFlag('no-uop-nobump');
  let uopOn = false;
  const BLOCK_EXEC_STATS = hasFlag('block-exec-stats');
  // --block-chain: patch a taken direct branch's own operand word with the
  // resolved threaded-code address of its target, so every later transfer skips
  // $branch_end and $page_resolve. Default OFF; the `chain:` line at exit is the
  // counter pair the round's gate is stated against.
  // docs/block-chaining-design.md.
  // Round 19 removed the mutual exclusion with --block-exec: a chain slot holds
  // a chunk selector plus an offset inside one of the loaded page's two chunks,
  // not a delta from its own address, so a slot inside a descriptor's copied
  // terminator names its target exactly as one in the threaded stream does.
  // Both flags together is the configuration section 8 of the design doc
  // measures, and the `chain:` line's pool columns are that measurement.
  const BLOCK_CHAIN = hasFlag('block-chain');
  const BLOCK_EXEC_MIN_UOPS = parseInt(getArg('block-exec-min-uops', '0'), 10) || 0;
  // Debug ceiling. With the floor it makes the installer a one-size sieve, which
  // is how a --block-exec divergence gets bisected to a block shape.
  const BLOCK_EXEC_MAX_UOPS = parseInt(getArg('block-exec-max-uops', '0'), 10) || 0;
  const BLOCK_EXEC_TRACE = hasFlag('trace-block-exec');
  // --no-block-exec-regions: arm the one-block executor but not the multi-block
  // matcher. The two halves ride the same switch, so this is the only way to
  // attribute an app-scale change to one of them.
  const NO_BLOCK_EXEC_REGIONS = hasFlag('no-block-exec-regions');
  // --block-exec-region-max=N: the largest multi-block region the matcher may
  // install. This is the bisect knob for a divergence — a picture that differs
  // at 16 and matches at 2 names the size at which the descriptor stops being
  // right, which "regions on/off" cannot.
  const BLOCK_EXEC_REGION_MAX = parseInt(getArg('block-exec-region-max', '0'), 10) || 0;
  // --block-exec-walk-k=N / --block-exec-walk-budget=N: the two discovery knobs
  // of the round-10 CFG walker. K is how many times a block has to be branched
  // to before its region is looked for; the budget is how many blocks one such
  // look may decode. Together they are the whole decode-time cost of the
  // multi-block matcher, which is what the round-9 measurement blamed for a 2.6%
  // loss on Quake II, so they are flags rather than constants.
  const BLOCK_EXEC_WALK_K = parseInt(getArg('block-exec-walk-k', '0'), 10) || 0;
  const BLOCK_EXEC_WALK_BUDGET = parseInt(getArg('block-exec-walk-budget', '0'), 10) || 0;
  // Round 11's decode-time load/op split. ON whenever the executor is on, so the
  // only switch is the negative one -- this is the A/B partner, not an opt-in.
  const NO_BLOCK_EXEC_SPLIT = hasFlag('no-block-exec-split');
  // Round 12's x87 widening (design doc section 17). Also ON whenever the
  // executor is on, so this too is only a negative switch: it restores round 11's
  // behaviour of declining any block that holds an H188-H190, which is the
  // `before` arm of section 17's coverage table.
  // Round 12 lever A. OFF by default -- see section 17.5 of
  // docs/block-executor-design.md; ONE is the meaningful value here.
  const BLOCK_EXEC_X87 = hasFlag('block-exec-x87');
  // Round 16 (section 26): x87 inside a REGION MEMBER. A sub-lever of the one
  // above and ON whenever it is, so ZERO is the meaningful value here --
  // --no-block-exec-x87-regions restores round 15's one-block-only behaviour and
  // is the A/B partner every section-26 table is taken against.
  const NO_BLOCK_EXEC_X87_REGIONS = hasFlag('no-block-exec-x87-regions');
  const NO_BLOCK_EXEC_CARRY = hasFlag('no-block-exec-carry');
  const NO_BLOCK_EXEC_RMW = hasFlag('no-block-exec-rmw');
  // Round 16's one-block leaf entry point (H463, section 25). ON by default
  // inside an armed executor, so ZERO is the meaningful value: --no-block-exec-leaf
  // sends every one-block install back through the merged H458.
  const NO_BLOCK_EXEC_LEAF = hasFlag('no-block-exec-leaf');
  // Round 17's fallback-carrying leaf (H464, section 27). ON by default inside an
  // armed executor, so ZERO is the meaningful value: --no-block-exec-leaf-fb
  // sends every fallback-carrying one-block install back through H458 and
  // reproduces round 16 exactly on this build.
  const NO_BLOCK_EXEC_LEAF_FB = hasFlag('no-block-exec-leaf-fb');
  // Round 18 (design doc section 28): let a region member end in an unmodelled
  // terminator and side-exit into threaded execution there. ON within the
  // executor; this flag is the arm that reproduces round 17 exactly.
  const NO_BLOCK_EXEC_TAIL_EXITS = hasFlag('no-block-exec-tail-exits');
  // Round 17, section 27.2: headroom (in bytes) a ONE-BLOCK install must leave
  // in the per-page descriptor chunk, so a region install gets first refusal on
  // the page's last bytes. 0 (the module default) is round 16's admission test.
  const PAGE_DESC_RG_RESERVE = (() => {
    const v = getArg('page-desc-rg-reserve');
    return v == null ? null : parseInt(v, 10);
  })();
  const NO_AOE_FILL = hasFlag('no-aoe-fill');
  const NO_AOE_SPAN = hasFlag('no-aoe-span');
  // Flags of folds deleted 2026-12-10 (x87 H449..H453, MMX copy64/fill64 and
  // the probe-before-fold contract): measured no win anywhere, so the code is
  // gone. A stale flag fails loudly rather than silently A/B-ing a build
  // against itself.
  for (const flag of ['x87-folds', 'x87-fusion', 'no-x87-fusion', 'x87-fuse-debug',
    'no-fold-probe', 'no-x87-island-predecode', 'no-mmx-fill-superops']) {
    if (hasFlag(flag) || getArg(flag, null) !== null) {
      throw new Error(`--${flag} is retired: the x87/MMX line folds it steered were deleted (2026-12-10)`);
    }
  }
  // --no-sib-fusion: decode indexed SIB memory operands as the unfused
  // compute_ea_sib + consumer pair. On by default in the module; this is the
  // A/B partner, so a fusion's op-count delta and its wall-clock effect can be
  // measured on one build. See docs/interpreter-dispatch-perf.md -- fewer
  // dispatches has measured ZERO more than once, so the flag is not optional.
  const NO_SIB_FUSION = hasFlag('no-sib-fusion');
  // --no-stack-fusion: PUSH/POP runs and their CALL/RET decoded one op per
  // instruction again (07-decoder.wat $try_emit_stack_run), the same-build A/B.
  const NO_STACK_FUSION = hasFlag('no-stack-fusion');
  const NO_JUMP_TABLE = hasFlag('no-jump-table');
  const NO_RLE_RUN = hasFlag('no-rle-run');
  // Prototype folds under measurement, both off unless asked for.
  const ALU8_SIB = hasFlag('alu8-sib');
  const IMPLODE_CMP_RUN = hasFlag('implode-cmp-run');
  // --no-fold=NAME[,NAME...]: turn off any exact threaded fold by name, for the
  // fold-vs-uop-tier A/B of docs/uop-tier-design.md section 18. Folds with a
  // setter of their own map to it; the ones that had no switch share one mask
  // (07-decoder.wat $fold_off_mask). An unknown name is an error, not a no-op:
  // a typo would otherwise be an A/B of a build against itself.
  const FOLD_SETTERS = {
    'rle-run': 'set_rle_run',
    'aoe-fill': 'set_loop_aoe_fill_emit', 'aoe-span': 'set_loop_aoe_span_emit',
  };
  const FOLD_BITS = {
    'colorkey8': 0x08, 'xlat-stosb': 0x80,
  };
  const NO_FOLDS = (getArg('no-fold', '') || '').split(',').filter(Boolean);
  for (const n of NO_FOLDS) {
    if (!FOLD_SETTERS[n] && !FOLD_BITS[n]) {
      throw new Error(`--no-fold=${n}: unknown fold; known: ${[...Object.keys(FOLD_SETTERS), ...Object.keys(FOLD_BITS)].join(',')}`);
    }
  }
  const FOLD_OFF_MASK = NO_FOLDS.reduce((m, n) => m | (FOLD_BITS[n] || 0), 0);
  const FOLD_OFF_SETTERS = NO_FOLDS.map(n => FOLD_SETTERS[n]).filter(Boolean);
  // --loopmatch-stats: print the self-loop/match counts at exit.
  const LOOPMATCH_STATS = hasFlag('loopmatch-stats');
  // --tree-fold: the general decode-time integer-expression fold, H448.
  // docs/tree-fold-design-a.md. OFF by default, so this is the only way to turn
  // it on -- and, like every other decode-time gate, it has to reach every
  // per-thread instance or the A/B measures two different decoders.
  // --tree-fold-min-ops=N lowers or raises the interior-op floor (default 4).
  // --tree-fold-max-ops=N lowers or raises the ceiling (default 160, clamped in
  // WAT to the structural limit; see $TREE_FOLD_UOPS_LIMIT). The default is not
  // a throughput guess -- tools/bench-loops.js tree_len8..tree_len160 found no
  // crossover at any length -- so this exists to A/B a SHORTER cap, e.g. to ask
  // what one app's long bodies are actually contributing.
  const TREE_FOLD = BLOCK_EXEC;
  // --trace-tree-fold: dump every lowered TREE_FOLD block's classified micro-op
  // list (entry EIP, terminator, per-uop kind/dst/src/imm/handler/b) through the
  // decode-time log_i32 channel. Consumed by tools/tree-shape-census.js, which
  // joins it against a --hot-block-dump to weight each shape by hit count.
  // Implies --tree-fold, since only a lowered block writes the descriptor.
  const TRACE_TREE_FOLD = hasFlag('trace-tree-fold');
  if (TRACE_TREE_FOLD) env.DBG_INV = '1';
  const TREE_FOLD_MIN_OPS = (() => {
    const v = getArg('tree-fold-min-ops', null);
    return v === null ? null : (parseInt(v, 10) | 0);
  })();
  const TREE_FOLD_MAX_OPS = (() => {
    const v = getArg('tree-fold-max-ops', null);
    return v === null ? null : (parseInt(v, 10) | 0);
  })();

  function recordInherited(inheritWasm, { copySuperops: COPY_SUPEROPS, verbose: VERBOSE }) {
    if (TRACE_LOOPMATCH) inheritWasm('set_loop_trace', 1, TRACE_LOOPMATCH_EIP);
    if (LOOP_SUPEROPS) inheritWasm('set_loop_emit', 1);
    if (NO_LOOP_SUPEROPS) inheritWasm('set_loop_emit', 0);
    if (LUT_SUPEROPS) inheritWasm('set_loop_lut_emit', 1);
    if (NO_LUT_SUPEROPS) inheritWasm('set_loop_lut_emit', 0);
    if (COPY_SUPEROPS) inheritWasm('set_loop_copy_emit', 1);
    if (NO_COPY_SUPEROPS) inheritWasm('set_loop_copy_emit', 0);
    if (BLOCK_CHAIN) inheritWasm('set_block_chain', 1);
    if (BLOCK_CHAIN || VERBOSE) inheritWasm('set_branch_end_stats', 1);
    if (BLOCK_EXEC) inheritWasm('set_block_exec', 1);
    if (BLOCK_EXEC_MIN_UOPS) inheritWasm('set_block_exec_min_uops', BLOCK_EXEC_MIN_UOPS);
    if (BLOCK_EXEC_MAX_UOPS) inheritWasm('set_block_exec_max_uops', BLOCK_EXEC_MAX_UOPS);
    if (BLOCK_EXEC_TRACE) inheritWasm('set_block_exec_trace', 1);
    if (NO_BLOCK_EXEC_REGIONS) inheritWasm('set_block_exec_regions', 0);
    else if (BLOCK_EXEC_REGION_MAX) inheritWasm('set_block_exec_regions', BLOCK_EXEC_REGION_MAX);
    if (BLOCK_EXEC_WALK_K) inheritWasm('set_block_exec_walk_k', BLOCK_EXEC_WALK_K);
    if (BLOCK_EXEC_WALK_BUDGET) inheritWasm('set_block_exec_walk_budget', BLOCK_EXEC_WALK_BUDGET);
    if (NO_BLOCK_EXEC_SPLIT) inheritWasm('set_block_exec_split', 0);
    if (BLOCK_EXEC_X87) inheritWasm('set_block_exec_x87', 1);
    if (NO_BLOCK_EXEC_X87_REGIONS) inheritWasm('set_block_exec_x87_regions', 0);
    if (NO_BLOCK_EXEC_CARRY) inheritWasm('set_block_exec_carry', 0);
    if (NO_BLOCK_EXEC_RMW) inheritWasm('set_block_exec_rmw', 0);
    if (NO_BLOCK_EXEC_LEAF) inheritWasm('set_block_exec_leaf', 0);
    if (NO_BLOCK_EXEC_LEAF_FB) inheritWasm('set_block_exec_leaf_fb', 0);
    if (NO_BLOCK_EXEC_TAIL_EXITS) inheritWasm('set_block_exec_tail_exits', 0);
    if (PAGE_DESC_RG_RESERVE != null) {
      inheritWasm('set_page_desc_rg_reserve', PAGE_DESC_RG_RESERVE);
    }
    if (NO_AOE_FILL) inheritWasm('set_loop_aoe_fill_emit', 0);
    if (NO_AOE_SPAN) inheritWasm('set_loop_aoe_span_emit', 0);
    if (NO_SIB_FUSION) inheritWasm('set_sib_fusion', 0);
    if (NO_STACK_FUSION) inheritWasm('set_stack_fusion', 0);
    if (NO_JUMP_TABLE) inheritWasm('set_jump_table', 0);
    if (NO_RLE_RUN) inheritWasm('set_rle_run', 0);
    if (ALU8_SIB) inheritWasm('set_alu8_sib', 1);
    if (IMPLODE_CMP_RUN) inheritWasm('set_implode_cmp_run', 1);
    for (const s of FOLD_OFF_SETTERS) inheritWasm(s, 0);
    if (FOLD_OFF_MASK) inheritWasm('set_fold_off_mask', FOLD_OFF_MASK);
    if (BRANCH_CLOCK) inheritWasm('set_branch_clock', 1);
    if (CODE_WRITE_LEGACY) inheritWasm('set_code_write_legacy', 1);
    if (smcWanted()) inheritWasm('set_smc_same_block', 1);
    if (sseFastWanted()) inheritWasm('set_sse_fast', 1);
    if (NO_DELPHI_FOLD) inheritWasm('set_delphi_fold', 0);
    if (GM_FOLD !== null) inheritWasm('set_gm_fold', Number(GM_FOLD) | 0);
    if (GML_DIFF) inheritWasm('set_gml_diff', 1);
    if (uopWanted()) inheritWasm('set_uop', 1);
    if (NO_UOP_NOBUMP) inheritWasm('set_uop_nobump', 0);
    if (aggrWanted()) inheritWasm('set_aggressive_stack', 1);
    inheritWasm('set_uop_trace_heads', traceWanted() ? 1 : 0);
    inheritWasm('set_uop_mmx', mmxMode());
    inheritWasm('set_uop_rep', repWanted() ? 1 : 0);
    inheritWasm('set_uop_x87', uopX87Wanted() ? 1 : 0);
    inheritWasm('set_uop_x87_native', uopX87NativeWanted() ? 1 : 0);
    inheritWasm('set_uop_leave', uopLeaveWanted() ? 1 : 0);
    if (hasFlag('uop-qsort') || hasFlag('no-uop-qsort')) inheritWasm('set_uop_qsort', hasFlag('no-uop-qsort') ? 0 : 1);
    inheritWasm('set_uop_muldiv', muldivMask());
    inheritWasm('set_uop_intx', intxWanted() ? 1 : 0);
    for (const [setter, wanted] of WIDEN) if (wanted()) inheritWasm(setter, 1);
    inheritWasm('set_uop_icall_retry', icallRetryWanted() ? 1 : 0);
    inheritWasm('set_uop_sse', sseWanted() ? 1 : 0);
    inheritWasm('set_uop_sse_native', sseNativeWanted() ? (hasFlag('no-uop-sse-packed') ? 2 : 1) : 0);
    if (traceWanted()) {
      if (TRACE_LIMITS.some(Boolean)) inheritWasm('set_uop_trace_limits', ...TRACE_LIMITS);
    }
    if (UOP_CENSUS) inheritWasm('set_uop_census', 1);
    if (UOP_POOR_WORK !== null) inheritWasm('set_uop_poor_work', Number(UOP_POOR_WORK) | 0);
    if (NO_UOP_TRACE_CUT) inheritWasm('set_uop_trace_cut', 0);
    if (NO_UOP_MCOPY) inheritWasm('set_uop_mcopy', 0);
    if (NO_UOP_VOLATILE) inheritWasm('set_uop_volatile', 0);
    if (NO_UOP_HOT_STICKY) inheritWasm('set_uop_hot_sticky', 0);
    if (UOP_HOT_AGE !== null) inheritWasm('set_uop_hot_age', Number(UOP_HOT_AGE) | 0);
    if (UOP_EVICT !== null) inheritWasm('set_uop_evict', Number(UOP_EVICT) | 0);
    if (UOP_DESK_BUMP) inheritWasm('set_uop_desk_bump', 1);
    if (UOP_ICG_MEGA !== null) inheritWasm('set_uop_icg_mega', Number(UOP_ICG_MEGA) | 0);
    if (UOP_ICG_RESPEC !== null) inheritWasm('set_uop_icg_respec', Number(UOP_ICG_RESPEC) | 0);
    if (UOP_EVICT_STRIKES !== null) {
      inheritWasm('set_uop_evict_strikes', strikeArgs()[0] | 0);
      if (strikeArgs()[1]) inheritWasm('set_uop_strike_blocks', strikeArgs()[1] | 0);
    }
    const regime = strikeRegime();
    if (regime >= 0) inheritWasm('set_uop_strike_regime', regime | 0);
    if (UOP_RETRY_LADDER !== null) inheritWasm('set_uop_retry_ladder', UOP_RETRY_LADDER);
    if (uopOptWanted()) inheritWasm('set_uop_opt', UOP_OPT);
    if (uopOpt2Wanted()) inheritWasm('set_uop_opt2', UOP_OPT2);
    if (UOP_REGUARD_SPAN !== null) inheritWasm('set_uop_reguard_span', Number(UOP_REGUARD_SPAN) | 0);
    if (UOP_REGUARD_LAZY) inheritWasm('set_uop_reguard_lazy', UOP_REGUARD_LAZY);
    if (NO_FPU_DIRECT) inheritWasm('set_fpu_direct', 0);
    if (x87DoubleWanted()) inheritWasm('set_x87_double', 1);
    if (TREE_FOLD || TRACE_TREE_FOLD) inheritWasm('set_tree_fold', 1);
    if (TRACE_TREE_FOLD) inheritWasm('set_tree_trace', 1);
    // The thresholds too: a guest thread decodes in its own instance, so a cap
    // set only on the main instance leaves the workers folding by a different
    // rule and the --threads arm of an A/B compares two decoders.
    if (TREE_FOLD_MIN_OPS !== null) inheritWasm('set_tree_fold_min_ops', TREE_FOLD_MIN_OPS);
    if (TREE_FOLD_MAX_OPS !== null) inheritWasm('set_tree_fold_max_ops', TREE_FOLD_MAX_OPS);

  }

  function visitMain(available, set, { copySuperops: COPY_SUPEROPS, ctx = null }) {
    let enablesUop = false;
    if (BRANCH_CLOCK && available('set_branch_clock')) set('set_branch_clock', 1);
    if (CODE_WRITE_LEGACY && available('set_code_write_legacy')) set('set_code_write_legacy', 1);
    if (smcWanted() && available('set_smc_same_block')) set('set_smc_same_block', 1);
    if (sseFastWanted() && available('set_sse_fast')) set('set_sse_fast', 1);
    if (NO_DELPHI_FOLD && available('set_delphi_fold')) set('set_delphi_fold', 0);
    if (NO_FPU_DIRECT && available('set_fpu_direct')) set('set_fpu_direct', 0);
    if (x87DoubleWanted() && available('set_x87_double')) set('set_x87_double', 1);
    if (GM_FOLD !== null && available('set_gm_fold')) set('set_gm_fold', Number(GM_FOLD) | 0);
    if (GML_DIFF && available('set_gml_diff')) set('set_gml_diff', 1);
    if (NO_UOP_NOBUMP && available('set_uop_nobump')) set('set_uop_nobump', 0);
    if (uopWanted() && available('set_uop') && ctx) {
      if (UOP_CENSUS && available('set_uop_census')) set('set_uop_census', 1);
      set('set_uop', 1);
      if (UOP_WIN_CENSUS && available('set_uop_win_census')) set('set_uop_win_census', 1);
      if (UOP_X87_CENSUS && available('set_uop_x87_census')) set('set_uop_x87_census', 1);
      if (UOP_REGUARD_SPAN !== null && available('set_uop_reguard_span')) set('set_uop_reguard_span', Number(UOP_REGUARD_SPAN) | 0);
      if (UOP_REGUARD_LAZY && available('set_uop_reguard_lazy')) set('set_uop_reguard_lazy', UOP_REGUARD_LAZY);
      // main instance only: a diagnostic, not a policy a thread inherits
      if (UOP_R2_WINDOW !== null && available('set_uop_r2_window')) {
        const [lo, hi] = UOP_R2_WINDOW.split(':').map(Number);
        set('set_uop_r2_window', lo >>> 0, hi >>> 0);
      }
      if (UOP_POOR_WORK !== null && available('set_uop_poor_work')) set('set_uop_poor_work', Number(UOP_POOR_WORK) | 0);
      if (NO_UOP_TRACE_CUT && available('set_uop_trace_cut')) set('set_uop_trace_cut', 0);
      if (NO_UOP_MCOPY && available('set_uop_mcopy')) set('set_uop_mcopy', 0);
      if (NO_UOP_VOLATILE && available('set_uop_volatile')) set('set_uop_volatile', 0);
      if (NO_UOP_HOT_STICKY && available('set_uop_hot_sticky')) set('set_uop_hot_sticky', 0);
      if (UOP_HOT_AGE !== null && available('set_uop_hot_age')) set('set_uop_hot_age', Number(UOP_HOT_AGE) | 0);
      if (UOP_EVICT !== null && available('set_uop_evict')) set('set_uop_evict', Number(UOP_EVICT) | 0);
      if (UOP_DESK_BUMP && available('set_uop_desk_bump')) set('set_uop_desk_bump', 1);
      // --uop-qsort / --no-uop-qsort: the msvcr70 qsort driver (op 396,
      // 10-helpers-qsort-fold.wat); main instance only, like the tier itself
      if ((hasFlag('uop-qsort') || hasFlag('no-uop-qsort')) && available('set_uop_qsort'))
        set('set_uop_qsort', hasFlag('no-uop-qsort') ? 0 : 1);
      if (UOP_ICG_MEGA !== null && available('set_uop_icg_mega')) set('set_uop_icg_mega', Number(UOP_ICG_MEGA) | 0);
      if (UOP_ICG_RESPEC !== null && available('set_uop_icg_respec')) set('set_uop_icg_respec', Number(UOP_ICG_RESPEC) | 0);
      if (UOP_EVICT_STRIKES !== null && available('set_uop_evict_strikes')) {
        set('set_uop_evict_strikes', strikeArgs()[0] | 0);
        if (strikeArgs()[1]) set('set_uop_strike_blocks', strikeArgs()[1] | 0);
      }
      const regime = strikeRegime();
      if (regime >= 0 && available('set_uop_strike_regime')) set('set_uop_strike_regime', regime | 0);
      if (UOP_RETRY_LADDER !== null && available('set_uop_retry_ladder')) set('set_uop_retry_ladder', UOP_RETRY_LADDER);
      if (uopOptWanted() && available('set_uop_opt')) set('set_uop_opt', UOP_OPT);
      if (uopOpt2Wanted() && available('set_uop_opt2')) set('set_uop_opt2', UOP_OPT2);
      if (UOP_XRANGE && available('set_uop_xrange')) set('set_uop_xrange', UOP_XRANGE[0], UOP_XRANGE[1]);
      if (UOP_HEADS && available('set_uop_heads')) set('set_uop_heads', UOP_HEADS[0], UOP_HEADS[1]);
      if (aggrWanted() && available('set_aggressive_stack')) set('set_aggressive_stack', 1);
      for (const [setter, wanted] of WIDEN) if (wanted() && available(setter)) set(setter, 1);
      if (available('set_uop_icall_retry')) set('set_uop_icall_retry', icallRetryWanted() ? 1 : 0);
      if (available('set_uop_sse')) set('set_uop_sse', sseWanted() ? 1 : 0);
      if (available('set_uop_sse_native')) set('set_uop_sse_native', sseNativeWanted() ? (hasFlag('no-uop-sse-packed') ? 2 : 1) : 0);
      if (available('set_uop_trace_heads')) set('set_uop_trace_heads', traceWanted() ? 1 : 0);
      if (available('set_uop_mmx')) set('set_uop_mmx', mmxMode());
      if (available('set_uop_rep')) set('set_uop_rep', repWanted() ? 1 : 0);
      if (available('set_uop_x87')) set('set_uop_x87', uopX87Wanted() ? 1 : 0);
      if (available('set_uop_x87_native')) set('set_uop_x87_native', uopX87NativeWanted() ? 1 : 0);
      if (available('set_uop_leave')) set('set_uop_leave', uopLeaveWanted() ? 1 : 0);
      if (available('set_uop_muldiv')) set('set_uop_muldiv', muldivMask());
      if (available('set_uop_intx')) set('set_uop_intx', intxWanted() ? 1 : 0);
      if (traceWanted() && available('set_uop_trace_limits')) {
        if (TRACE_LIMITS.some(Boolean)) set('set_uop_trace_limits', ...TRACE_LIMITS);
      }
      enablesUop = true;
    }
    if (TRACE_LOOPMATCH && available('set_loop_trace')) {
      set('set_loop_trace', 1, TRACE_LOOPMATCH_EIP);
    }
    if (LOOP_SUPEROPS && available('set_loop_emit')) {
      set('set_loop_emit', 1);
    }
    if (NO_LOOP_SUPEROPS && available('set_loop_emit')) {
      set('set_loop_emit', 0);
    }
    if (LUT_SUPEROPS && available('set_loop_lut_emit')) {
      set('set_loop_lut_emit', 1);
    }
    if (NO_LUT_SUPEROPS && available('set_loop_lut_emit')) {
      set('set_loop_lut_emit', 0);
    }
    if (COPY_SUPEROPS && available('set_loop_copy_emit')) {
      set('set_loop_copy_emit', 1);
    }
    if (NO_COPY_SUPEROPS && available('set_loop_copy_emit')) {
      set('set_loop_copy_emit', 0);
    }
    if (BLOCK_CHAIN && available('set_block_chain')) {
      set('set_block_chain', 1);
    }
    if (BLOCK_EXEC && available('set_block_exec')) {
      set('set_block_exec', 1);
    }
    if (BLOCK_EXEC_MIN_UOPS && available('set_block_exec_min_uops')) {
      set('set_block_exec_min_uops', BLOCK_EXEC_MIN_UOPS);
    }
    if (BLOCK_EXEC_MAX_UOPS && available('set_block_exec_max_uops')) {
      set('set_block_exec_max_uops', BLOCK_EXEC_MAX_UOPS);
    }
    if (BLOCK_EXEC_TRACE && available('set_block_exec_trace')) {
      set('set_block_exec_trace', 1);
    }
    if (NO_BLOCK_EXEC_REGIONS && available('set_block_exec_regions')) {
      set('set_block_exec_regions', 0);
    } else if (BLOCK_EXEC_REGION_MAX && available('set_block_exec_regions')) {
      set('set_block_exec_regions', BLOCK_EXEC_REGION_MAX);
    }
    if (BLOCK_EXEC_WALK_K && available('set_block_exec_walk_k')) {
      set('set_block_exec_walk_k', BLOCK_EXEC_WALK_K);
    }
    if (BLOCK_EXEC_WALK_BUDGET && available('set_block_exec_walk_budget')) {
      set('set_block_exec_walk_budget', BLOCK_EXEC_WALK_BUDGET);
    }
    if (NO_BLOCK_EXEC_SPLIT && available('set_block_exec_split')) {
      set('set_block_exec_split', 0);
    }
    if (BLOCK_EXEC_X87 && available('set_block_exec_x87')) {
      set('set_block_exec_x87', 1);
    }
    if (NO_BLOCK_EXEC_X87_REGIONS && available('set_block_exec_x87_regions')) {
      set('set_block_exec_x87_regions', 0);
    }
    if (NO_BLOCK_EXEC_CARRY && available('set_block_exec_carry')) {
      set('set_block_exec_carry', 0);
    }
    if (NO_BLOCK_EXEC_RMW && available('set_block_exec_rmw')) {
      set('set_block_exec_rmw', 0);
    }
    if (NO_BLOCK_EXEC_LEAF && available('set_block_exec_leaf')) {
      set('set_block_exec_leaf', 0);
    }
    if (NO_BLOCK_EXEC_LEAF_FB && available('set_block_exec_leaf_fb')) {
      set('set_block_exec_leaf_fb', 0);
    }
    if (NO_BLOCK_EXEC_TAIL_EXITS && available('set_block_exec_tail_exits')) {
      set('set_block_exec_tail_exits', 0);
    }
    if (PAGE_DESC_RG_RESERVE != null && available('set_page_desc_rg_reserve')) {
      set('set_page_desc_rg_reserve', PAGE_DESC_RG_RESERVE);
    }
    if (NO_AOE_FILL && available('set_loop_aoe_fill_emit')) {
      set('set_loop_aoe_fill_emit', 0);
    }
    if (NO_AOE_SPAN && available('set_loop_aoe_span_emit')) {
      set('set_loop_aoe_span_emit', 0);
    }
    // Per-instance, not once: worker threads are separate WASM instances over
    // one shared memory, so a mut global set only on the main instance leaves
    // every worker decoding with the other setting and makes the A/B meaningless.
    if (NO_SIB_FUSION && available('set_sib_fusion')) {
      set('set_sib_fusion', 0);
    }
    if (NO_STACK_FUSION && available('set_stack_fusion')) {
      set('set_stack_fusion', 0);
    }
    if (NO_JUMP_TABLE && available('set_jump_table')) {
      set('set_jump_table', 0);
    }
    if (NO_RLE_RUN && available('set_rle_run')) {
      set('set_rle_run', 0);
    }
    if (ALU8_SIB && available('set_alu8_sib')) set('set_alu8_sib', 1);
    if (IMPLODE_CMP_RUN && available('set_implode_cmp_run')) set('set_implode_cmp_run', 1);
    for (const s of FOLD_OFF_SETTERS) {
      if (!available(s)) throw new Error(`--no-fold: this module has no ${s}`);
      set(s, 0);
    }
    if (FOLD_OFF_MASK) set('set_fold_off_mask', FOLD_OFF_MASK);
    if ((TREE_FOLD || TRACE_TREE_FOLD) && available('set_tree_fold')) {
      set('set_tree_fold', 1);
    }
    if (TRACE_TREE_FOLD && available('set_tree_trace')) {
      set('set_tree_trace', 1);
    }
    // The floor applies whether or not the fold is armed: with it off, the
    // matcher still counts what it WOULD have taken, and that census is only
    // meaningful if both arms use the same threshold.
    if (TREE_FOLD_MIN_OPS !== null && available('set_tree_fold_min_ops')) {
      set('set_tree_fold_min_ops', TREE_FOLD_MIN_OPS);
    }
    if (TREE_FOLD_MAX_OPS !== null && available('set_tree_fold_max_ops')) {
      set('set_tree_fold_max_ops', TREE_FOLD_MAX_OPS);
    }
    return enablesUop;
  }

  function applyMain(instance, options) {
    const enabled = visitMain(name => typeof instance.exports[name] === 'function',
      (name, ...args) => instance.exports[name](...args), options);
    if (enabled) uopOn = true;
  }

  async function applyMainOwned(owner, options) {
    // One policy and order for both routes. Planning never enters the guest;
    // only the selected owner applies commands, sequentially, after validation.
    const calls = [];
    const enabled = visitMain(name => owner.supports(name),
      (name, ...args) => {
        if (!owner.supports(name)) throw new Error('missing required experiment export: ' + name);
        calls.push([name, ...args]);
      }, options);
    for (const [name, ...args] of calls) await owner.call(name, ...args);
    if (enabled) uopOn = true;
  }

  function report(instance, threadManager, verbose, log = console.log) {
    if (uopOn) {
      const x = instance.exports;
      if (UOP_CENSUS && x.uop_census_dump) x.uop_census_dump();
      const st = (k) => x.uop_stats(k) >>> 0;
      const cs = (k) => x.uop_cstat(k) >>> 0;
      const why = UOP_REASONS.map((name, k) => [name, k && x.uop_decline_count(k) >>> 0])
        .filter(([, n]) => n).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => `${k}=${n}`).join(' ');
      log(`uop: installs=${st(2)} kills=${st(3)} retired-poor=${st(7)} enters=${st(4)} ` +
        `blocks=${st(5)} head-exits=${st(6)} evicted=${st(23)} ${x.uop_strike_dead ? `struck=${x.uop_strike_dead() >>> 0} ` : ''}reguards=${st(1)} rg-pages=${st(14)} rg-nonadj=${st(15)} ${UOP_REGUARD_LAZY && x.uop_rg_lazy_one ? `rg-lazy-one=${x.uop_rg_lazy_one() >>> 0} ` : ''}win-kept=${st(9)} win-reset=${st(10)} gen=${st(8)} | compiled=${cs(0)} declined=${cs(1)} ` +
        `insns=${cs(2)} uops=${cs(3)} flushes=${cs(4)}` + (x.uop_mx_svcs ? ` mx-svc=${x.uop_mx_svcs() >>> 0}` : '') + (traceWanted() ? ` traces=${cs(26)}` : '') + (why ? `\n  declines: ${why}` : ''));
      // $uop_cstat 32..36: the retry ladder (07e $uc_lower_head, section 24)
      if (x.get_uop_retry_ladder) log(`uop ladder: mask=${x.get_uop_retry_ladder()} retried=${cs(32)} ok-halved=${cs(33)} ` +
        `ok-icut=${cs(34)} ok-nocall-head=${cs(35)} ok-nocall=${cs(36)}`);
      // $uop_cstat 39..43: what formation cost -- compiles begun, scans
      // ($uc_attempt1 runs), the instructions they decoded, scans that failed,
      // lock-busy skips
      log(`uop form: compiles=${cs(39)} scans=${cs(40)} scan-insns=${cs(41)} scan-fails=${cs(42)} ` +
        `busy=${cs(43)}`);
      if (muldivWanted() || icallWanted() || iatWanted()) {
        // $uop_cstat 27..30 are what the compiler kept; $uop_stats 16..20 what
        // those programs did at run time. The failing sites are the four
        // call EIPs whose guards failed most ($uop_icg_note).
        const sites = [0, 1, 2, 3].map((k) => [x.uop_icg_site(k) >>> 0, x.uop_icg_site(4 + k) >>> 0])
          .filter(([, n]) => n).map(([a, n]) => `0x${a.toString(16)}=${n}`).join(' ');
        log(`uop widen: muldiv-insns=${cs(27)} div-exits=${st(16)} | icall-sites=${cs(28)} pass=${st(17)} fail=${st(18)} | ` +
          `iat-sites=${cs(29)} pass=${st(19)} fail=${st(20)} | rejected=${cs(30)} | ` +
          `mega-sites=${st(21)} mega-kills=${st(22)} mega-refused=${cs(31)}` +
          (x.get_uop_icall_retry ? ` | icall-retry=${x.get_uop_icall_retry()} retried=${cs(44)} ok=${cs(45)}` : '') +
          (x.uop_icg_respecs ? ` respec=${x.get_uop_icg_respec()} respecs=${x.uop_icg_respecs() >>> 0}` : '') +
          (sites ? `\n  guard-fail sites: ${sites}` : ''));
      }
      // $uop_cstat 37: kind-34 sites kept; uop_sse_svcs: window-miss services
      if (sseWanted() && x.uop_sse_svcs) log(`uop sse: sites=${cs(37)} native=${cs(38)} miss-services=${x.uop_sse_svcs() >>> 0}`);
      // The --uop-opt ledger (07d uop_opt_stat): printed for every arm,
      // control included, so arms compare line for line. variants /
      // variant-hits / megamorphic are S1's (0x200); c2-copies / c2-programs
      // C2's (0x400): peeled iterations, programs that have any; r2-contexts /
      // r2-programs R2's (0x800): call-site contexts, programs that kept any.
      // v2c-fused: FNSTSW AX + SAHF pairs lowered as one XSWSAHF (0x10000);
      // c3-edge-recs: Jcc block-end records moved onto one edge or dropped
      // (0x40000); c3-fused-recs: records whose SUB/AND went into the op (0x20000);
      // ppf-fused: push/pop pairs lowered as one PUSH32 / POP32 (0x20000000).
      if (x.uop_opt_stat) {
        const os = (k) => x.uop_opt_stat(k) >>> 0;
        log(`uop opt: mask=0x${(x.get_uop_opt ? x.get_uop_opt() >>> 0 : 0).toString(16)} enters=${st(4)} ` +
          `exits=${st(4)} head-exits=${st(6)} charged-blocks=${st(5)} service-calls=${os(2)} ` +
          `loads-deleted=${os(7)} stores-deleted=0 folds=${os(7)} fold-dwords=${os(10)} jcc-folded=${os(8)} ` +
          `variants=${os(11)} variant-hits=${os(13)} megamorphic=${os(12)} icg-megamorphic=${st(21)} lock-sites=${os(4)} sahf-sites=${os(5)} ret-exits=${os(6)} ` +
          `c2-copies=${os(14)} c2-programs=${os(15)} r2-contexts=${os(16)} r2-programs=${os(17)} ` +
          `sahf-jcc=${os(18)} m1-loads=${os(19)} ret-dyn=${os(20)} ret-chain=${os(21)} v2c-fused=${os(22)} c3-edge-recs=${os(23)} c3-fused-recs=${os(24)} x87cb-sites=${os(25)} m2-fwd=${os(26)} m2-carry=${os(27)} ppf-fused=${os(28)} fs-programs=${os(9)} seams-skipped=${os(1)} decline-hits=${os(3)} stamp-drops=${os(0)}`);
      }
      // --uop-opt2 (07d $uop_opt2): CHK+branch pairs fused, forward pairs unchecked
      if (x.uop_opt2_stat) log(`uop opt2: mask=0x${(x.get_uop_opt2() >>> 0).toString(16)} chkf=${x.uop_opt2_stat(0) >>> 0} coarse=${x.uop_opt2_stat(1) >>> 0} chkrec=${x.uop_opt2_stat(2) >>> 0} chkh=${x.uop_opt2_stat(3) >>> 0}` +
        // 0x20 PALF: palette spans the services completed (07d uop_palette_stats)
        (x.uop_palette_stats ? ` palette-span32=${x.uop_palette_stats(0) >>> 0} palette-counted=${x.uop_palette_stats(1) >>> 0}` : ''));
      // --uop-opt 0x200000 call chaining (07d uop_call_stat): sites placed,
      // chains taken, the FF /2 site cache, ICHK refusals
      if (x.uop_call_stat) {
        const cl = (k) => x.uop_call_stat(k) >>> 0;
        log(`uop call: exitc-sites=${cl(6)} exiti-sites=${cl(7)} chains=${cl(0)} call-exits=${cl(5)} ` +
          `pic-hits=${cl(1)} pic-fills=${cl(2)} pic-miss=${cl(3)} ichk-refused=${cl(4)}`);
      }
      // --uop-opt 0x2000000 TLB (07d uop_tlb_stat): 64KB blocks remembered by
      // re-guards, window misses served from them inline, re-guards left
      // --uop-opt 0x10000000 DFOLD (07d uop_dfold_stat): Delphi helper
      // records compiled, helpers run inside programs, entries left at the
      // head check (epoch, recorder, a zero return address), helper declines
      if (x.uop_dfold_stat) log(`uop dfold: records=${x.uop_dfold_stat(3) >>> 0} runs=${x.uop_dfold_stat(0) >>> 0} ` +
        `head-outs=${x.uop_dfold_stat(1) >>> 0} declines=${x.uop_dfold_stat(2) >>> 0}`);
      if (x.uop_tlb_stat) log(`uop tlb: fills=${x.uop_tlb_stat(0) >>> 0} hits=${x.uop_tlb_stat(1) >>> 0} reguards=${x.uop_tlb_stat(2) >>> 0}`);
      // --uop-census: program exits by class (07d XTAG, 07e $uc_xclass);
      // +16 the exit lands inside --uop-xrange, +32 a program exists there
      if (x.uop_xcls) {
        const XN = ['side', 'exitc', 'exiti', 'call-tgt', 'at-E8', 'at-FF/2', 'at-RET', 'exitr', 'dfold',
          'budget', 'at-FF/4', 'at-push', 'head', 'unsup', 'deopt', 'k15'];
        const parts = [];
        for (let k = 0; k < 16; k++) {
          const a = x.uop_xcls(k) >>> 0, r = x.uop_xcls(k + 16) >>> 0, p = x.uop_xcls(k + 32) >>> 0;
          if (a || r) parts.push(`${XN[k]}=${a}${r ? `/in-range=${r}` : ''}${p ? `/has-prog=${p}` : ''}`);
        }
        if (parts.length) log(`uop xcls: ${parts.join(' ')}`);
      }
      if (UOP_R2_WINDOW !== null && x.uop_r2_last_head) log(`uop r2 window: last head 0x${(x.uop_r2_last_head() >>> 0).toString(16)}`);
      if (x.get_uop_volatile_stats) log(`uop volatile: dwords=${x.get_uop_volatile_stats(0) >>> 0} cut-insns=${x.get_uop_volatile_stats(1) >>> 0}`);
      if (x.get_uop_nobump_skips) log(`uop nobump: skips=${x.get_uop_nobump_skips() >>> 0}`);
      if (x.uop_hot_decays) log(`uop hot: decays=${x.uop_hot_decays() >>> 0}` +
        (x.uop_hot_halvings ? ` halvings=${x.uop_hot_halvings() >>> 0}` : ''));
      if (UOP_WIN_CENSUS) require('./runner-win-census').reportWinCensus(instance, log);
      if (UOP_X87_CENSUS && x.uop_x87_hist) {
        const rows = [];
        for (let k = 0; k < 576; k++) {
          const n = x.uop_x87_hist(k) >>> 0;
          if (!n) continue;
          const name = k < 512
            ? `reg ${(0xD8 + (k >> 6)).toString(16)}/${(k >> 3) & 7} st${k & 7}`
            : `mem ${(0xD8 + ((k - 512) >> 3)).toString(16)}/${(k - 512) & 7}`;
          rows.push([name, n]);
        }
        rows.sort((a, b) => b[1] - a[1]);
        const tot = rows.reduce((t, r) => t + r[1], 0);
        log(`uop x87 census: service ops=${x.uop_x87_ops ? x.uop_x87_ops() >>> 0 : '?'} counted=${tot}`);
        for (const [name, n] of rows) log(`  ${name.padEnd(14)} ${String(n).padStart(11)} ${(100 * n / (tot || 1)).toFixed(2)}%`);
      }
      if (aggrWanted()) {
        // $uop_cstat 6..25: the aggressive-stack counters of every program
        // kept (07e $uc_sp_block). plain = pairs the conservative "nothing
        // between" rule would also elide; rescued = the rest of the elided.
        const sp = (k) => cs(6 + k);
        log(`uop stack: pushes=${sp(0)} matched=${sp(1)} elided=${sp(2)} plain=${sp(3)} rescued=${sp(4)} ` +
          `(other-slot=${sp(5)} fwd-read=${sp(6)} fwd-write=${sp(7)}) fwd-loads=${sp(8)} fwd-stores=${sp(9)} | ` +
          `materialized: unknown-addr=${sp(11)} ebp-unknown=${sp(12)} partial/rmw=${sp(13)} esp-write=${sp(14)} ` +
          `released=${sp(15)} call/ret=${sp(16)} list-full=${sp(17)} | unmatched-pops=${sp(18)} spills=${sp(19)}`);
      }
      // Each guest thread's instance has its own arena and counters, listed
      // while the thread is alive: read directly from a cooperative thread's
      // instance, or from the counters a --threads worker sends with each
      // slice result (guest-worker.js).
      for (const [handle, thread] of (threadManager && threadManager.threads) || []) {
        const tx = thread.instance && thread.instance.exports;
        const c = tx && tx.uop_stats ? [2, 3, 4, 5].map(k => tx.uop_stats(k) >>> 0) : thread.uop;
        if (!c) continue;
        // A cooperative thread's census goes out through its own log_i32,
        // tagged with its thread id by run.js.
        if (UOP_CENSUS && tx && tx.uop_census_dump) tx.uop_census_dump();
        const where = tx && tx.uop_arena ? `arena=0x${(tx.uop_arena() >>> 0).toString(16)}` : 'worker';
        // tid= is what the census records are tagged with (`[i32 TN]`), and
        // tools/uop-census.js --thread takes either it or this handle.
        log(`uop[thread 0x${(handle >>> 0).toString(16)}]: tid=${thread.tid | 0} ${where} ` +
          `installs=${c[0]} kills=${c[1]} enters=${c[2]} blocks=${c[3]}` +
          (tx && tx.uop_strike_dead ? ` code=${tx.uop_stats(26) >>> 0}/${tx.uop_layout(1) >>> 0} evicted=${tx.uop_stats(23) >>> 0} struck=${tx.uop_strike_dead() >>> 0}` : '') +
          (tx && tx.test_arena_get ? ` cache=${(tx.test_arena_get(0) - tx.test_arena_get(2)) >>> 0}/${(tx.test_arena_get(1) - tx.test_arena_get(2)) >>> 0}` : '') +
          (tx && tx.uop_mx_svcs ? ` mx-svc=${tx.uop_mx_svcs() >>> 0}` : '') +
          (tx && tx.uop_decline_count ? ' declines: ' + UOP_REASONS.map((name, k) => [name, k && tx.uop_decline_count(k) >>> 0])
            .filter(([, n]) => n).map(([k, n]) => `${k}=${n}`).join(' ') : ''));
      }
    }
    reportExperiments({ BLOCK_EXEC, BLOCK_EXEC_STATS, BLOCK_CHAIN, TRACE_LOOPMATCH, LOOPMATCH_STATS, VERBOSE: verbose }, instance, threadManager, log);
  }

  return { traceLoopmatch: TRACE_LOOPMATCH, uopCensus: UOP_CENSUS, copySuperopsRequested: COPY_SUPEROPS_ARG,
    noCopySuperops: NO_COPY_SUPEROPS, recordInherited, applyMain, applyMainOwned, report };
}

module.exports = { createRunnerExperiments };
