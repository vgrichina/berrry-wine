# Strict watchdog census across a witnessed fork/exec

This shared observation helper addresses the P1 SimCity/Cave prerequisite. It
does not change `ops/work-watchdog.js`, worker registration, fleet/resource
limits, guest APIs or any existing run-local guardian. Callers must integrate
it into a fresh, unallocated scope before obtaining a runtime grant and before
guest actions under their existing guardian chain. This work concerns process
supervision for the Windows emulator; it allocates no game, browser or lease.

## Historical limit

The closed failed SimCity scope remains failed. Its
`watchdog-first-failure-2463684.json` and `-2465226.json` in
`scratch/runs/P1-simcity-font-ui-fresh-20261227/` record registered watchdog
94040/start184463216 and child2471958/start216376620, parent94040/stateD,
same UID/CWD/argv. Neither capture includes kernel flags or a later child
observation. Count2 is insufficient to prove that child subsequently execed.
No flags are reconstructed, endpoints retried, or historical failures promoted.
Readable Funds20,000/Jan1900 passed in that fresh run; subsequent simulation,
construction/save-reload/Quit/finish and normal joins did not pass.

The already published model-census transition design in
`ops/worker-registry.cjs` and
[the prior note](simcity-fork-exec-census-20261226.md) supplies the parent/child
authentication model. This separate helper also requires fresh kernel evidence
that the initial child had not execed. A matching argv or parent alone cannot
excuse a second watchdog.

## Rules and evidence

`tools/watchdog-census.cjs` collects the numeric `/proc` PID list and retains
each attempted stat/status/cmdline read plus any I/O errors. It brackets reads
with second stat/status/cmdline observations and reads CWD twice for the
registered watchdog, watchdog-looking argv and tracked transition children.
Kernel tasks need no CWD observation. Unknown, incomplete, raced or erroneous
process data refuses, including errors concerning other enumerated processes.
Unrelated processes may have legitimate differing real/effective UIDs; all
four UID fields are retained and compared across each read. All four must
equal the registered owner for the watchdog and transition children.

Every complete raw sample is durably recorded and awaited before process
validation, resource guards or timeout decisions. `writeObservation` uses
exclusive creation, file fsync and directory fsync. Recording failures reject;
existing evidence is never overwritten. Configuration errors may reject before
collection because they do not depend on process observations.

The registered watchdog must be alive and match the caller's trusted exact
PID/start/UID/root CWD/argv. Its parent is pinned across observations. Any extra
watchdog-looking argv refuses unless the initial extra process has inherited
the exact registered argv, is a direct child of that authenticated watchdog,
has the same owner/CWD, and has `PF_FORKNOEXEC` set. That is a pending transition,
not success or a second counted watchdog exemption. Success requires a later
sample with the same child PID/start/all UIDs/parent/CWD, the same authenticated
watchdog, `PF_FORKNOEXEC` cleared, and a nonempty nonwatchdog argv. A child that
execs a watchdog remains a duplicate. Missing/dead children, PID reuse, identity
changes, argv-only changes, persistent inherited children and exhausted bounds
refuse. Every new sample rescans the whole PID list for additional duplicates.
Each call begins without historical transition exemptions.

The flag is grounded in Linux v6.12 primary sources:

- [sched.h](https://github.com/torvalds/linux/blob/v6.12/include/linux/sched.h#L1566)
  defines `PF_FORKNOEXEC = 0x40`.
- [fork.c](https://github.com/torvalds/linux/blob/v6.12/kernel/fork.c#L2126)
  sets it for a new child.
- [exec.c](https://github.com/torvalds/linux/blob/v6.12/fs/exec.c#L1227)
  clears it during exec.
- [proc/array.c](https://github.com/torvalds/linux/blob/v6.12/fs/proc/array.c#L567)
  exposes task flags as the ninth stat field and start time as field22.

## Fresh caller integration

Use the registered watchdog identity from the caller's authenticated handoff,
never whichever process happens to be discovered first. Do not copy the
historical numbers above as a new authority. Add the helper to source/dependency
pins, require it from the real repository path, and retain every raw receipt
in the caller's own run directory with a distinct census/action prefix.

```js
const {checkWatchdog, writeObservation} = require('/home/user/wine-assembly/tools/watchdog-census.cjs');
const census = await checkWatchdog({
  expected: {
    pid: registered.pid, start: registered.start, uid: registered.uid,
    root: registered.root, args: registered.args,
  },
  deadline: existingActionDeadlineMs,
  maxWaitMs: 250, maxObservations: 10, intervalMs: 10,
  record: (raw, index) => writeObservation(`${newCensusPrefix}-${index}.json`, raw),
  guard: async () => { await existingCountOwnerResourceDeadlineGuards(); },
});
assert.equal(census.watchdogCount, 1);
```

Keep the existing model-count/owner/resource/deadline guards and all other
guardian assertions. Recheck them at the actual allocation/action boundary.
The observation interval consumes the existing deadline; it never extends it.
Do not allocate guest capabilities while waiting for a transition. A refusal
before allocation confers no authority to allocate; a refusal in an allocated
scope closes it under the existing failure rules, with no stale endpoint retry.
No adoption of an existing P1 caller, grant refresh or live integration is
performed by this source task. A passing helper census proves a bounded
point-in-time observation, not an atomic guarantee about future processes.

## Validation

Evidence: `scratch/runs/P2-watchdog-fork-exec-20261227/`. The standalone test is
`test/test-watchdog-census.js`, discovered in the normal unit tier (the requested
`.cjs` suffix would not be discovered). All 57 focused controls pass. Transition
controls use explicitly synthetic procfs data, with no fake watchdog entrypoint
and no live second watchdog. Controls cover witnessed exec, genuine and execed
child duplicates, persistent/timeout, PID reuse, UID/parent/CWD changes, zero/wrong
watchdog, raw-before-refusal and collector/recorder I/O failure.

The first current read-only collector check refused an overly broad UID rule
on unrelated atd/fusermount/sudo processes. Its complete raw/refusal is retained.
The correction preserves full UID vectors and requires uniform registered UIDs
only for the watchdog and children; a new synthetic regression covers unrelated
setuid processes. A new read-only census passes for the registered watchdog
with no observed child transition. This is not a historical transition proof.

Normal Node24-PATH locked FULL passes (exit0, compiler peak298.9MB). The initial
FULL also passed (284MB); a second FULL covers the final discovery-completeness
and effective-UID controls added during review. All18 foreign tracked WIP files
retain their original hashes. The 3003669-byte built module is unchanged from
before both builds. No game/browser/lease, watchdog restart, signals, threshold
changes or boxes are involved. Box ID, state, expiry and stop receipt are all
null.
