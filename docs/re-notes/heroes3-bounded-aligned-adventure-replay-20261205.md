# Heroes III bounded recorder and checkpoint alignment (2026-12-05)

Windows 98 emulator rendering/input compatibility engineering. Evidence is in
`scratch/runs/heroes3-bounded-aligned-adventure-replay-20261205T195504/`.
No Wine reference behavior, workers, CPU measurements or benchmark boxes.
Historical Sea Chest / 1500 gold evidence, UNKNOWNs and rejected actions remain
unchanged. Neither earlier closed session was retried.

The original authenticated CLI's `readFile` property was executed offline with
the authenticated original `createHostImports`. Calling
`shell_extract_icon_resource` with guest `D:` followed `_readVfsFile` into the
original three-candidate search (two unique paths): the installed EXE directory's
`D:` and `test/binaries/help/D:`. All three probes missed and the host returned
ERROR_FILE_NOT_FOUND (-2). The retained stack names the actual resolver caller;
it does not establish the historical failed lookup's timing. The maintained
resolver can now declare exactly these verified absent paths. It rechecks their
absence before spawning and in the child, emits ENOENT only for those exact
paths, and retains their caller stacks in the authentication audit. Unknown
paths remain fatal. Present files and arbitrary negative declarations refuse.

The maintained globals declaration is a finite **16 MiB**, with a dimensional
preflight for both endpoint records. An actual recorder fixture instantiated
12 native WebAssembly instances, each with 4,411 mutable globals. Both endpoints
and END were written, and its WARP FD was closed before process quit. Its
sidecar is bounded and complete. An earlier inert fixture lacked an imported
memory and failed before instantiation; that failure remains retained.

The first fresh game scope restored S3863 and resaved all 23 chunks exactly
except META.savedAt. A PNG assertion compared batch3864 against the old3863
PNG and failed; the prior valid same-batch PNG proof is reused unchanged.
The west key was balanced, but a subsequent five-batch step exceeded its45s
ACK deadline at the last acknowledged batch3868. Completion is UNKNOWN. The
scope closed with both EOFs and no surviving owned runtime; its recording is
excluded and was never contacted again.

The second and final authorized scope uses one-batch ACKs and a finite180s
per-command deadline inside the600s native runtime limit. It normally restores
S3863, advances to Day6, dismisses the warning and reaches a settled adventure
map. The original CLI accepts multiple save requests in **one comma-separated
argument**, but the driver supplied two arguments. Only the first was parsed.
The later control save lands at5101, after the replay's5100 boundary. This is
a harness alignment error: the resulting checkpoint cannot be claimed as the
canonical start of that replay. No third game scope is authorized.

Final runtime, replay verification and cleanup receipts are recorded in the
run's `result.json`; the separate perf entry preserves this exact alignment
blocker and keeps CPU null.

The second game exited **0**, with both EOFs and no authentication failure.
The original recording spans **5100..5200, 10,000 actual guest milliseconds,
300 run calls and 12 presentation events** (logical game frames unknown).
Personally inspected pre-input and final frames show the red-flag boat moving
west and the shoreline scrolling; the final boat is stopped, Day6 and gold23000.
No new chest reward is claimed. Both12-instance/4411-global endpoints occupy
**3,546,023 bytes** together, below16MiB. END and the closed WARP FD were
observed before ordinary quit, rather than relying on an exit finalizer.

Fresh V8 **15.7.57** and SpiderMonkey **C158** strictly replayed the whole
recording: FULL memory hashes and every mutable global in all12 instances
match at **both5100 and5200**, with no settings, loose mismatches or flush.
This verifies the complete diagnostic recording; it does not fix checkpoint
alignment. `canonical-blocker.json` retains the schema's explicit refusal:
“work must start at the actual restored snapshot batch”. No canonical recipe,
projected capture or CPU baseline is claimed.

The maintained preparation now refuses repeated `--snapshot-save` flags and
admits a single finite comma-separated list whose paths must all be declared
outputs. Focused tests execute the real snapshot parser on that form. This
prevents the observed driver mistake before spending another game scope.
The real authenticated negative-lookup fixture also passes: three original
icon probes receive prepared ENOENT, with the original caller stacks retained,
no guest attempts, audit fatal=null, clean exit0 and both EOFs.

Both authorized game scopes are closed. All tracked owned processes, private
socket roots, the board watcher and held slots are checked at closure. Future
work requires separate authorization for a fresh game; use one argument such
as `--snapshot-save=3863:RESTORE.wasnap,5100:ALIGNED.wasnap`, then restore the
aligned checkpoint in the recording scope. Preserve the existing valid S3863
proof and all historical failures/UNKNOWNs. Quiet-box ID/state/expiry/stop
receipt are all null.

Closure distinction: the second game's authenticated runtime and native/admission
children have exit0 receipts with both game-log EOFs, and both strict engines
exit0 without leaks. The persistent outer tool session later returned143;
its signal sender is UNKNOWN and `game-persistent-close.json` is missing.
`scope2/outer-wrapper-143.json` records that separate failure explicitly.
All recorded runtime, launcher, native and watcher processes are absent; this
is not an assertion that the outer persistent wrapper completed successfully.
