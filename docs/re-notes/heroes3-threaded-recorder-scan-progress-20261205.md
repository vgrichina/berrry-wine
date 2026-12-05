# Heroes III: production threaded scanner makes progress (2026-12-05)

Windows 98 emulator compatibility diagnostics only. Evidence is in
`scratch/runs/heroes3-threaded-recorder-scan-progress-20261205T222954/`.
No original game process, Wine, benchmark, box, snapshot copy or production
source edit. Successful Sea Chest1500 and S5346, canonical recipes and every
historical partial exclusion remain unchanged.

## Direct production evidence

`harness.cjs` uses real Wasm, shared memory, fourteen instances and four
unmodified production `scan-worker.js` workers. It loads either current
`record.js` or authenticated historical recorder source through the existing
recovery recipe. Diagnostic wrappers observe the existing opt-in progress
stages and main-thread Atomics waits; they never change scanner decisions,
shared control values, memory coverage, imports or replay checks.

Both recorders pass 1 MiB cases with **17,817 issued and completed
generations, 4,454 entered and completed MIDI imports**. Each also passes a
512 MiB case with **269 issued/completed generations and 67 imports**.
These model repeated exports over all fourteen instances, an import calling
a second instance's export, and that export calling another import.

The stronger historical case runs **4,451 consecutive no-write imports
inside one uninterrupted Wasm export**, following two authored write imports
and one nested import. At both 1 MiB and 512 MiB it finishes with exactly
**8,917 issued/completed generations and 4,454 entered/completed imports**.
The final scanner control is `[-1,4,0,4]`: STOP, four completions, no worker
failure, four READY. The 512 MiB run uses weighted slots 2 and 3, exits 0
within its fixed 120-second subprocess deadline and is reaped. All four scan
workers exit naturally with code 0; the recorder writer closes before replay.

There are six-byte writes spanning each of the three worker partition
boundaries, repeated with different values. Exactly 36 memory bytes are
recorded. Every completed fixture passes strict FULL Node replay, an explicit
comparison of every memory byte, and exact mutable-global values in all
fourteen Wasm instances. No guest hash, loose matching, skipped scans or
weakened checks are used. The small authored module does not model all 4,411
emulator globals or actual game instructions; it isolates scanner protocol
and nested recorder crossings.

`historical-burst-512.checkpoints.jsonl` retains completed-generation
checkpoints every 128 generations; its proof and final state retain exact
counters and the last crossing. This is repeated completed scanning, not a
stuck generation in this reproducer. It neither recovers the closed game's
live generation nor proves that the previous 180-second UNKNOWN had no
additional cause. Wall duration here is only a functional deadline; CPU and
final performance numbers are null.

## Real host state and the safe boundary

`inspect-host.cjs` verifies the immutable S5346 snapshot SHA-256 and selectively
decodes authenticated HOST chunks without inflating memory. Its audio MIDI
device, header and pending maps are all empty. The historical flushed prefix
contains 4,451 `midi_stream_service` imports and no other MIDI import, including
no MIDI open. The authenticated historical host's service body is identical
to the current body: it loops over the device map and returns without memory
writes when that map is empty.

`host-semantics.cjs` independently exercises the real production audio host:
4,451 empty-device service calls preserve every byte. A subsequently opened,
queued and restarted authored NOP stream completes and changes its MIDIHDR
flags from 18 to 3. Therefore declaring the import permanently pure would be
incorrect. Real completion uses mapped header writes at guest header offset
16, and notification can signal events or invoke window/callback transports.
A static guessed header region would not cover all those effects.

A narrow future declaration could assert an empty write set **only while the
actual host device map is empty**, re-evaluated at the crossing and invalidated
by open/restore/state changes, with full synchronization for other states.
It must use the live host that owns the service, preserve nested-export
synchronization and retain full memory/global endpoint checks. No such change
is made here: recorder/runner WIP remains byte-for-byte unchanged and the
actual timed-out live state is not observable in this assignment.

The actionable finding is unnecessary full scans for the demonstrated empty
MIDI state: the historical prefix's 4,451 calls entail 8,902 full-memory
comparisons despite no MIDI devices. This is logical scan coverage, not
measured traffic, CPU or proof that this alone explains the old timeout.
There is no reproduced synchronization defect to fix. Any next authorized
original run should attach the bounded observer before admission and retain
its live host-state declaration along with generation/import counters.

## Bounds, checks and closure

Nine fixture subprocesses completed across scaffold, expanded and observer-smoke variants;
the six unique final proof configurations are retained. The expanded driver
also had one fixed-slot **admission-only timeout**, with no fixture process
started; its accidentally reused old state in that receipt is explicitly
excluded. It is not scanner evidence. The final launcher uses production
`withAdmission` to take any available pair of slots and a separate fixed
120-second child deadline. The single-export 512 MiB workload is a distinct
first execution, not a retry of an UNKNOWN runtime. No earlier game scope is
reopened or contacted.

Focused recorder progress, construction cleanup, absorb-copy and writer tests
all pass, including the writer tests' Node/V8/SpiderMonkey strict checks.
The new fixture's strict replay is Node only. No full build is required for
this docs-only publication; no production code is committed. A final small
scratch-only follow-up makes diagnostic state publication atomic and rejects
stale PID state; its separate smoke check is retained. Disk stays above the
owner's 1.5 GB floor. All owned subprocesses and scanner threads close, slot
descriptors release, and the board watcher is stopped before final evidence.
Box ID/state/expiry/create/delete/stop receipt are null.
