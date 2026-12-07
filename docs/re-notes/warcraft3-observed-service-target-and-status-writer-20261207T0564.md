# Warcraft III: observed service14 target and completion-status copy

Run `warcraft3-observed-service-target-and-status-writer-20261207T0564` (2026-12-07) observes the actual service14 virtual method and the copy that places 12 in the completion event. The sole original still displays “There was an error in handling the request.” Mission entry remains unreached. No emulator source change is justified: the upstream producer of the buffer's 12 and a violated Win32 API contract remain unknown.

Original-game inspection, disassembly, read-only probes and ordinary guest input here are Windows98 emulator compatibility engineering. No forced calls, guest writes, timing changes, Wine reference run, profiling, replay benchmark or additional original were used. Protected producers, rejected actions and parts, and foreign WIP were left untouched.

## Actual target and immutable calls

The 0536 observer sampled ECX before `mov ecx,eax` at preferred Game.dll `6f4c349e`. This task-local observer samples `[[eax]+0x58]` there. The sole original records:

| Observation | Actual value |
|---|---|
| Lookup-return EAX service pointer | `0e5b00b8` |
| ECX at the same instruction | `2` (its dereference is unreadable) |
| Service vtable | runtime `00aa4c68`, preferred `6f543c68` |
| Slot +58 target | runtime `00a2b050`, preferred `6f4ca050` |
| Actual target entry | sequence 4, ECX `0e5b00b8` |
| Matched target return | sequence 5, caller landing `00a244b2`, EAX `1` |

The actual target's captured 128 bytes match the pinned Game.dll. Three immutable same-instance call tokens pair the target, wrapper and helper entries with their respective return PCs and expected stack cleanup; all return 1. This replaces the missing virtual-target observation without repeating the 16-site lookup census or the indexed-service record stream.

Only the observed target was dynamically added to read-only probes, within the native-qualified bounds (at most two targets, sixteen slots). The original produced 15 records, below cap 256. All twelve instances were retired; the eleven cooperative instances had zero recorded hits in this bounded observation. That is not evidence that other paths do not execute. The historical 0536 cap tail remains UNKNOWN.

## Status-writing instruction and remaining boundary

The first observed decoder call at runtime `00a25a60` (preferred `6f4c4a60`) receives destination `074ffb60`, exactly event `074ffb4c + 14`, and reader `074ffca8`. Immutable event token 5 binds that call to the actual reader branch at War3Demo.exe `00437d1b` and the decoder's return at `00a25a6c`.

The reader is imported as War3Demo.exe ordinal 216, entry `00437cc0`. Its executed straight-line branch loads from `[reader+4]-[reader+8]+[reader+14]`, here `0e5d0090`, which already contains 12. The destination previously contains `0d3ef4b4`; the return sample contains 12. The exact copy instruction is **`00437d2b: mov [eax],edx`**. The store PC itself is not a direct probe sample: its execution is established by the actual branch-entry state, the branch-free instruction sequence through the store, and the bound decoder return with the changed destination. The authored native fixture separately qualifies direct before/after store-block observations.

Token 6 repeats the same source/destination copy with destination already 12. Callback preferred `6f2db150` and consumer `6f2eb5bd` then both observe that event field as 12. Thus the event's immediate writer is identified, but it copies an existing value from serialized data. The producer of that earlier value is still unknown. There is no basis to label 12 a Win32 error, infer a network failure, or change an API implementation.

Offline disassembly of the actual class gives useful next boundaries: the observed method includes a conditional request path through `6f4d0cb0` / `6f4d3210` and a secondary-object virtual call at `6f4ca118`. Those internal branches and other vtable entries were not observed executing here. Static candidates and unhit sites do not prove absence. A future authorized task must establish the producer of the serialized 12 and the relevant API contract before proposing an emulator fix.

## Native gate and sole original

The corrected native-v2 fixture is an actual STATIC 640×480 popup at origin 0, with normal Win32 subclass delivery. Both fresh and restored scopes qualify every serialized query, actual Dequeue/Dispatch coordinates for 24 mouse edges, key input, EAX-derived indirect target observation, immutable helper/virtual pairs, main and cooperative coverage, shared cap retirement, PNG ≤4 MiB, compact ACK ≤8192 bytes, save then CONTINUE, and fresh-boot restore before the first step. Both reach cap 256 with all probes retired (54 and 64 matched pairs respectively). PNGs were personally inspected. `native-v2/fixture-reviewed.json` is PASS before original creation and arming.

The original restores **directly** from 0500 S1595 `selector-before-prologue.wasnap`, 21,208,589 bytes, SHA-256 `1600571e8e875ae2922a5c9740a06a2863f2cb2e20faf891ea2eb8c9c8afe60b`. The exact retained module is `ae53031bfa42c3c98c7ad392ad1204c80c9a5ca4054dbe08586816f90fcc6f0c`; preflight verifies 153 compiler inputs, twelve media files and the full 0536 selector argv. Restore reports 19,800 pages, twelve instances and nineteen parts. Software GL/GPS, cooperative execution, seed 12189 and value-probe cap 256 are retained. There is no prefix run, extra restore or ancestor gate.

One ordinary Prologue selection at `(433,155)` holds 120 batches, releases for 2, then advances 150 neutral batches. The selector PNG shows the selected Prologue row; the response PNG at S1867 shows the request-error dialog. No dismissal or repeated neutral/black loop follows. One quiet batch saves the diagnostic at S1868, within the quiet+40 bound. Totals: 273 advances, one choice, two original PNGs. The snapshot is explicitly **not mission**: 16,369,083 bytes, SHA-256 `f7dfabac34556eb1c182fbef685353c170b4189958dddf6e45ccdf519249687c`, container verified (23 chunks; runtime reports 20,429 pages, twelve instances, nineteen parts). This new diagnostic was not runtime-restored; doing so would exceed the one-original scope.

## Preserved failures and closure

All earlier failures remain in their original files. The first authored fixture scopes normally quit, but qualification failed because straight-line target/store sites were not interpreter block entries. Its gate remains FALSE and its outer controller exits 1; it never creates an original. A new task-local native-v2 fixture adds real branch boundaries and passes. No closed endpoint was retried.

Author/offline failures also remain: initial Buffer.splice preparation, compiler preflight's default-buffer ENOBUFS, geometry review of a pre-initialization empty query, and reading an unfinished gzip. Corrections live in new task-local checks. Full compiler/module/media preflight and the corrected native gate pass before the sole original. The unfinished gzip was read again only after both EOF and finish/fsync; it was not a runtime failure or endpoint retry. No automatic-review rejection occurred in this task.

The first offline owned-patch check also falsely recognized its helper's literal `GIT binary patch` text as a binary header. Its failed package and helper remain unchanged. The new `offline-package-v2/` check recognizes an actual standalone patch header and reconstructs every retained owned input successfully in memory; no guest or endpoint is involved.

Both detached controllers and their board watchers are joined. All five VM scopes normally quit; all thirteen recorded runtime PIDs are absent. Both stdout/stderr EOF, gzip completion and fsync are verified. Inputs are up, queue depth zero, no children remain, and admission slots are released. The failed first native qualification and successful native-v2 each use one 512 MiB slot, within the finite 900-second admission envelope and without preemption. Minimum recorded home free space is 10,145,107,968 bytes. No Boat box was created; box ID/state/expiry/create/delete/stop receipt, CPU and FPS are all null.

## Evidence and concrete recovery

Evidence is in ignored `scratch/runs/warcraft3-observed-service-target-and-status-writer-20261207T0564/`. Main references are `probe-analysis.json`, `offline-event-dataflow.json`, `observed-target-disassembly.json`, `actual-class-static-continuations.json`, `native-v2/qualification-review.json`, `native-v2/offline-gate-v2/geometry-and-continue.json`, `postflight.json`, `recovery.json` and the two selected original PNGs under `native-v2/original/`.

`recovery.json` names the exact direct-selector argv and a diagnostic-only argv, module/snapshot fingerprints and media recovery recipe. Runtime recovery uses Git base `ca763b6e73c18972e1b9a260c61f31aa08a3e84f`, relevant binary/new-file patches, and npm lock recipes: 126 repository source inputs and 22 npm files reconstruct successfully in memory. The final synchronous `fs.readFileSync` audit matches that manifest; coverage does not claim other read mechanisms. Compiler recovery uses 0500's pinned 153 inputs, Git base `9507699787b9d09c3af50318f89c4eb6e95eca02` and `compiler-input-diff.patch.gz`. Owned authored inputs are retained as a verified new-files patch; no source tree or media copy is made. Do not restart completed controllers or contact their closed endpoints. Any future run needs a fresh authorized task directory and native gate.

The unique per-game entry is `scratch/perf-suite/warcraft3_demo/observed-service-target-and-status-writer-20261207T0564.json`. This is a compatibility investigation, with no valid CPU/FPS measurement. Only this note is committed; no source fix or build claim is made.
