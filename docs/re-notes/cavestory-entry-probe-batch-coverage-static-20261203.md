# Cave Story entry-probe batch coverage, 2026-12-03

The missing tuple at4328→4329 is unresolved coverage, not evidence of a failed
jump or observer defect. `step1` completes one CLI batch, not one movement call.
There is no entry-per-batch guarantee. No further execution occurred here.
This static original-game analysis serves Windows98 WebAssembly emulator
compatibility only; no input capture from the real user is involved.

Evidence: `scratch/runs/20261203-cavestory-entry-probe-batch-coverage-static/`.
The [fresh-press note](cavestory-original-supported-fresh-jump-20261203.md)
remains the runtime authority. Its78 artifact pins,563919 bytes, all match on
readback; result SHA256 is
`5214599a3b43242661c7df55be27b4269457491b936cff5f18aeb3456dc3d5db`.
`audit.json` supplies exact sizes/hashes for references and reviewed sources.

## Proven source contract

- `lib/value-probe.js:198–255`: arm installs contiguous count slots and the
  probe mask. `set_count` calls `dbg_recompute`; nonzero `hit_count_n` enables
  debug, chain and tier guards (`src/13-exports.wat:3205–3242,3286–3308`). The
  mask alone does not arm debug; the actual arm path installs counts first.
- `run` checks EIP zero, completes any decoded-stream continuation, services
  flush/input wake, checks budget, decrements it, then checks yield_flag.
  Watchpoints and breakpoints precede counters. Only after these gates does
  the exact-EIP slot loop increment a count and synchronously call
  `host_log_eip(-256-slot)` (`13-exports:598–716`). Thus a halt on the incoming
  address before that loop supplies no probe tuple. A breakpoint there halts
  before counting; its skip-once resume can subsequently reach the counter.
- The probe is **before** page lookup/decode and execution (`13-exports:894–911`),
  on both cache-hit and cache-miss paths. Decode/CFG discovery itself does not
  emit probe hits. A tuple describes pre-execution state, not completion of
  that block or an interior store. Blocking-yield checks below counters can
  even prevent dispatch after a counted observation.
- Warm chains do not explain an omitted dispatched entry under this arm:
  `04-cache:2081,2202` guards cached chain/branch transfers;
  `05-alu:1570–1657` guards both adjacent Jcc fall-through and resolved targets.
  They return to the run desk when counts are armed. Existing uop enter paths
  test the live tier guard (`07d-uop-engine:4870–4881,5140–5148`), so arming
  counts also prevents a previously installed multi-block program hiding
  its internal entries. This establishes the normal guarded path, not an
  independent proof that every possible emulator path is defect-free.
- A dispatched exact callable entry at4156c0 on the observed main instance,
  with this arm intact and no earlier halt, must reach its slot callback
  before executing. It need not occur in any particular batch. Arbitrary
  interior instruction addresses are not guaranteed entries: registering a
  count does not itself split/recompile a block (`set_count`; decoder
  `fuse_stop`, `07-decoder:1392–1412`). Prefer actual call/branch targets and
  call-return landings for brackets.
- The synchronous CLI hook calls `onTag` (`test/run.js:5519–5526`). It copies
  registers/values once, updates histograms and global sequence, retaining the
  first N tuples across resets/rearms. The historical observed22/cap128/
  suppressed0 rules out cap exhaustion for these records. It does not extend
  this main-instance observer to cooperative instances, Workers or children.
  No tuple contains an immutable invocation or thread identity.

`test/run.js:8645–8663` gives `step n` n batch credits. Completion is acknowledged
by `finishPreviousControlBatch` at the next loop boundary (8099–8113,8967),
not on a function return. An ordinary runnable main slice uses `run(BATCH_SIZE)`
(11848); scheduling may include other slices or skip a suspended main instance.
Budget, yields, waits and debug exits can end slices independently of guest
call depth. A batch can therefore park at an internal basic-block boundary
inside4156c0, including in a callee. The 256-step decoded-stream continuation
is finished within the same `run`, not leaked as a host-visible mid-instruction
resume (`13-exports:611–633`). This does not guarantee completion of the guest
function before returning to JS.

Maintained `test-value-probe-ordered.cjs` covers JS recording, caps and main
hook wiring with authored callbacks; it does not prove game coverage.
`test-eip-entry-observer.js` has optional authored cold/warm CALL/RET module
controls for the trace observer. Neither test was executed here.

## Historical applicability and exact unknown

Canonical module still matches **2624624 bytes**, SHA256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
All seven reviewed WAT files match the152-input hashes in the retained
preparation manifest; ValueProbe matches its historical runtime pin.
The retained successful-build basis is cbbd50b95 plus its diff, as documented
in the fresh-press note; this task did not rebuild or independently recompile it.
Current `test/run.js` differs. In-memory recovery from preparation HEAD eb5b2c3
plus retained `source.diff.gz` reproduces the historical **789946-byte** file,
SHA256 `879d9651382288213e6804df5da4733fb6cddf912c0f36fcca53214d345edae7`.
Its hook, completion and main-budget spans match current source exactly.
Current step wiring adds optional command-progress tracking, absent from the
historical argv. `historical-cli-check.json` records that comparison; no source
snapshot was retained. Foreign source/test WIP is untouched.

The retained `brackets.jsonl` makes a useful distinction: **parked4328 already
has x262401/y294912/vx780/vy0**, exactly the same as parked4329. The preceding
4327→4328 batch moved and recorded sequences21/22 (x260790 and261621).
Thus no post-press position advance is demonstrated. H changes2→0x42 while
Q2/T0 remain at the parked cut. This is compatible with ordinary key handling
before a subsequent edge update; it does not prove where execution stopped.
Likewise an already-entered function continuing across a boundary or execution
outside the observed instance remains a hypothesis, not a finding.

Missing observations are parked EIP/ESP/EBP and halt reason/blocks for the
relevant main slices, plus ordered edge-update/conditional-path/return tuples.
Without them we cannot place4328/4329 relative to a new normal invocation or
prove whether a new edge reached the launch tests. No concrete observer defect
or production repair is established; no speculative regression is proposed as
though a defect had been reproduced.

## One finite next observation proposal

This requires separate authorization; it is not permission to step the closed
historical process. Use one fresh original route, unchanged prefix through4307,
then the same held20/release/step1 and **one** Zdown at4328. Verify original
identity/delta, historical module/observer bindings and the two release tuples.
Arm once at4307, ordered cap256 total/no reset or rearm, stop on cap, unreadable
state, mismatch, HP loss or closure. Retain every tuple, including multiple
same-batch hits. End after at most the eight post-press step1 batches through4336;
stop earlier once a complete launch-path/normal-return bracket is obtained.
No alternate press, route extension or timing sweep.

Use these nine source-supported slots (original VAs plus verified delta):

| Entry | Purpose and stack interpretation |
| --- | --- |
|4122e0|Edge updater entry; H/T/Q before update, ESP/[ESP] return context.|
|4104d5|Edge-updater CALL return landing; H/T/Q after update, ESP/[ESP] main caller context.|
|4156c0|Normal callable entry; A=[ESP+4], return=[ESP].|
|415bba|Actual jump target entering edge test; A=[EBP+8], caller=[EBP+4].|
|415bc7|Jcc fall-through after nonzero T&J; same normal-frame layout.|
|415be7|Accepted-support branch target; same layout.|
|415bf7|Successful exclusion-test target, **before** vy assignment; copy K=[EBP-0x28].|
|415c0e|Launch/bypass convergence; vy after launch store if that path completed.|
|416969|Actual normal CALL return landing; ESP points at argument A=[ESP], not at a normal return address.|

These are retained original disassembly brackets, not newly inferred map or
eligibility work. At each slot synchronously copy EIP, ESP, EBP, appropriate
stack context, C/F/M, x/y/vx/vy, H/T/Q/J/G, HP/recovery; include K only in normal
internal-frame tuples (stay within32 expressions). Store generation, spec,
slot, sequence and batch bracket; mark every unreadable value. Copy main
parked EIP/ESP/EBP, get_last_run_halt/get_last_run_blocks, count addresses/mask
where exposed and recording totals before/after each step. The last-run fields
cover the last slice only, not all slices or a fabricated whole-batch reason.
Do not silently treat a cooperative context as this main instance.

A coherent observed edge (release then H transition, nonzero T&J at normal
consumer) followed by415bc7→415be7→415bf7 and a subsequent convergence/return
with negative vy distinguishes reaching the launch path from entry-only
coverage. A hit at415bf7 alone is still pre-store. Intermediate/return tuples
without a new entry localize a coverage or preexisting-frame question; they do
not identify an invocation merely because ESP repeats. Missing path tuples
with parked EIP outside the function remain inconclusive. Require compatible
frame/return context and no intervening incompatible entries; if pairing or
instance coverage cannot be established, report exactly that gap and stop.

If a later observation demonstrates a real normal CALL executing after arm on
this same instance with a dispatchable4156c0 but no callback, that supplies a
concrete defect trigger. The focused proposed regression would then be an
authored CALL/conditional/store/RET fixture, cold and warm before late arming,
checking ordered entry/path/return callbacks across a budget split and an
ordinary yield. That conditional investigation is not an established defect
or a test run here.

No game/browser/WASM/build/test execution, Boat, download, copies, cleanup or
workers occurred. No locks, slots, children or watchers were started. Box ID,
state, expiry, creation/deletion and stop receipt are null. Only this note is
published; artifact hashes/readbacks and ownership release precede result.json,
written last. This assignment stops with historical launch UNKNOWN.
