# UT348: main/cooperative entry observer coverage

Static diagnosis, 2026-12-02. Evidence:
`scratch/runs/20261202-ut348-main-observer-static-diagnosis/`.
**The previous zero samples cannot establish zero guest executions.** A maintained
synchronous block-entry trace exists for main and cooperative instances. Merely
adding main to the previous between-batch EIP sampler cannot make it exhaustive.
The live command, action and all gameplay consequences remain **UNKNOWN**.

This investigates emulated Windows input consumers only to determine compatibility
behavior needed by the Windows 98 emulator, never real-user input. Read with
[accepted input](ut348-ready-input-20261202.md),
[static command boundary](ut348-fire-command-static-20261202.md) and
[incomplete live observation](ut348-live-command-handoff-20261202.md).
The retained `runtime.cjs` was read only, never executed or edited. No old endpoint
was contacted and no route was retried. No game binary was read in this task.

## Why the previous observer is incomplete

Exact evidence in `scratch/runs/20261202-ut348-live-command-handoff/runtime.cjs`:

- Line 16 enumerates only `ctx.threadManager.threads`, then filters current EIP.
  Main is a separate `instance`/`exports`, not a member of that map
  (`lib/thread-manager.js:86–101`). Line 27 arms main **and** cooperative instances;
  arm coverage and read coverage therefore disagree.
- Lines 29–31 request single **batch** steps, then evaluate the sampler. The
  control implementation grants batch credits (`test/run.js:8606–8623`) and
  resolves them after completed batches (`8054–8076`), not at each guest entry.
  Eval receives main exports plus `ctx` at a between-batch boundary
  (`8174–8192`). Frozen mode does not imply an instruction-step debugger.
- Line 9 increments `bpHits` only for text containing ` BP hit at `. That is the
  cooperative ThreadManager notice (`lib/thread-manager.js:4356–4387`). Main's
  CLI notices instead say `*** BREAKPOINT hit` and require `breakAddrs`; main
  trace-at records require `traceAtAddrs` (`test/run.js:11903–11927`). Raw eval
  `exports.set_bp(...)` populates neither JS list. Thus no main BP notice was
  promised by this controller even if its raw main breakpoint halted.

The WASM primitive stores one per-instance breakpoint and recomputes debug guards
(`src/13-exports.wat:3248–3250`). At a matching run-loop entry it leaves EIP at
the target, sets halt reason 5 and `bp_skip_once`; the next run passes that
entry once (`683–698`). It is a resumable halt, not an immutable event queue.
ThreadManager reads/reports and rearms a cooperative hit after a slice, but
continues scheduling. Main is also run between cooperative slices
(`test/run.js:12261–12285`), **after** the ordinary main post-run trace-at check
(`11903–12040`). A hit can therefore be resumed before a control eval samples
it. Even a main trace-at record is not a universal hook for every main run call.
No assertion here identifies what happened in the closed original scope.

## Existing event observer and its precise coverage

`--trace-eip-range=LO-HI --trace-eip-detail` uses a synchronous host import at
each matching **block entry** (`src/13-exports.wat:871–877`), before that block's
normal execution. Read entry registers/memory inside this callback, rather
than waiting for `step` to return. The debug chain/tier guards bring block
entries back through this desk (`3188–3240`). Use an exact resolved callable
entry, `LO=HI=target`; a single address without `-HI` means an open upper bound
(`test/run.js:1718–1726`). This does not trace every interior x86 instruction.

Both maintained import closures are present when the flag is supplied:
main `h.log_eip` reads main registers and emits `[EIP]`
(`test/run.js:4159–4184`); cooperative `wh.log_eip` obtains that instance's
exports and emits `[EIP Tn]` (`6066–6099`). The snapshots are taken during the
import even though cooperative text is buffered until a later flush. Main-only
`--trace-eip-stream` does not change cooperative buffering. Preserve both
streams, trace window and drain/EOF status before interpreting absence.

**Arming must cover existing and future instances.** The current delayed
range arm and DLL-resolution rearm target only main (`11691–11693`,
`12159–12161`). ThreadManager's constructor records a range only if already
resolved (`6301` and `lib/thread-manager.js:144,174–176`). The generic spawn
capture reads getters; range has no getter rule (`lib/worker-imports.js:132,
348–355`), so changing main alone cannot supply its late range to new threads.
This is a concrete coverage limitation for late/module-relative observation,
not evidence of a UT348 execution failure.

The maintained cooperative propagation primitive is
`threadManager.setWasmGlobalAll('set_trace_eip_range',1,target,target)`:
it updates live cooperative instances and records the setting for future ones
(`lib/thread-manager.js:631–645,679–689,3815`). **Set main separately too**;
this method's loop excludes main. At a frozen boundary with range callbacks
installed, the supported diagnostic arming is:

```js
const target = va('engine+0x10383a40') >>> 0; // original guest VA, resolve live
if (!target) throw new Error('unresolved entry');
exports.set_trace_eip_range(1, target, target);
ctx.threadManager.setWasmGlobalAll('set_trace_eip_range', 1, target, target);
```

This is diagnostic state, not a guest-memory/register write or forced guest
call. Record setter availability/applied arguments for main and each live
cooperative slot, plus the future-thread setting; no range getter exists to
claim a getter-verified arm. Do not combine with an overlapping breakpoint
when testing uninterrupted entry capture. The range import is after the BP
halt check. The proposal is restricted to cooperative CLI mode; real Workers,
child processes and arbitrary interior instruction coverage are unqualified.

## Concrete next implementation, not another original route

The existing range callback can authoritatively record observed block entries
and entry registers while correctly armed. It cannot yet capture the requested
**dynamic pointed-to UTF-16 command** through its CLI flags: EIP dump regions
are parsed as fixed addresses (`test/run.js:1683–1692,4170–4178,6076–6090`).
Reading `[ESP+4]` and the command later is insufficient because memory can change.
`--value-probe` does support dynamic scalar expressions, but its CLI tag hook
and instance binding are main-only (`test/run.js:5485–5491,11698–11701`;
`lib/value-probe.js:73–82,118–125`); it is not an existing all-instance string
observer either.

One bounded future change: extend the existing EIP-detail observer with an
optional shared entry-reader invoked from **both** import closures. At the
resolved entry, synchronously copy ECX, ESP, the pointer at `[ESP+4]`, at most
256 UTF-16 units through that instance's translation with mapped-read validation,
and action at full
UInput `ECX+ea8`. Preserve NUL/truncation/read-error and instance identity;
cap retained entries (four) with an explicit suppression count. Wire range
arming/rearming to main plus the existing propagation method, including DLL
resolution and disarming. No new guest patch, forced call, input experiment or
gameplay prerequisite is needed. This is a proposal, not an implemented feature.

Meaningful regression design: invoke actual main/cooperative callback wiring
with distinct fake register banks and strings; enter and leave the target within
one batch; mutate the backing text before the batch ends; require copied entry
values for both instances. Negative controls omit each instance, disable one
range, defer the read, leave the module unresolved, exceed the four-entry cap,
truncate a nonterminated string and fail translation. Exercise existing plus
newly spawned instances and disarm. A later real-WASM authored tiny callable
test should prove actual entry emission across ordinary/interleaved runs and
warm/cold paths before interpreting zero game records. **Neither that execution
test nor any UT route was run here.**

## Validation and limits

`fixtures.cjs` passes 14 authored pure-JS checks using extracted maintained
main/cooperative trace callbacks, batch-completion and cooperative BP-report
fragments, plus production inherited-global helpers. It reproduces omitted
main, demonstrates both transient callback records despite empty final EIPs,
and rejects missing-main/missing-cooperative/disabled-range coverage. The
bounded UTF-16 reader is an authored proposal tested on fake text only.
These are positive **fixture** controls, not actual emulator execution or a
positive actual WASM breakpoint-hit control. No Fire/readiness/weapon claim follows.
The repository-wide evidence checker reports 97 unrelated existing reference
errors; its log is retained. Task-local schema, containment and hash checks
are checked separately and do not claim a clean global archive.

`source-pins.json`, fixture log/report, relevant Git diffs, owned-note patch and
publication receipts retain recovery evidence; no source snapshots/media copies.
Only this note is committed. No shared source/test/TODOS/config edits, builds,
guest/browser/native/replay/profile/download/bench/timing runs or workers occurred.
Evidence is below 10 MB and free disk above 6 GB. No rejected action was retried.
Box ID/state/expiry/create/delete times/stop receipt are all null. `result.json`
is written last; ownership is released and this single task stops.
