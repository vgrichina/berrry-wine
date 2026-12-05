# Solitaire: controller stdin closed before guest launch

Goal unmet. Run `scratch/runs/solitaire-progress-20261205T1042/` acquired
slot1 through the maintained ANY-slot runner, but the worker launched the
outer shell without an interactive stdin. The controller printed `ADMITTED`;
the first `write_stdin` launch request then failed because stdin was closed.
No guest started, no card was viewed, and no input or move occurred. The
worker deliberately sent SIGTERM to outer PID583286 and closed this scope.
There was no replacement launch or stale endpoint contact.

Qualified0857 S1131 score105 remains the last qualified state, SHA-256
`ed7b16cab2c32ad1b4fda5cfaec98a2211be8f9e975ad43d703e1822b1cfaefd`.
The original retained module is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`;
Node remains `/usr/bin/node` v20.20.2. Prior1036 preparation disk closure
remains final. Windows98 emulator compatibility is the purpose; any intended
input was confined to the emulated guest.

Before supervision, recovery reconstructed284 source/helper entries from
Git `39c4540d42896104ab1992eba4d60e2e9e820d41` and retained binary/untracked
patches, with331 pins. These include the current native helpers, maintained
session, input client, file-channel helpers and controller. Rechecks passed
after queue admission before requiring dependent code, and after closure.
Module derivation from this dirty tree is unclaimed. The prepared controller
composes `createInputCommandClient(existingSession)` and awaits input, step
and capture through one client, but never reached session construction.

The finite queue/runtime limits were900/900seconds, declared512MiB oneSlot;
no guest memory was allocated. Both native receipts report `leaked:false`.
Inner controller ended SIGTERM; queue/outer ended143. All15 recorded process
IDs were absent, including the controller's board watcher, and slot1 released.
Native disk samples reached6117199872 bytes while queued, above6GB and the
then115MB batch threshold; samples cannot prove continuous headroom. Dynamic
whole-batch boundary guards passed. The10MB cap retained2MB for final closure.

Focused input-client and maintained-session tests passed; all331 postflight
pins matched. Documentation-only publication requires no full build.
Perf status `scratch/perf-suite/sol/progress-20261205T1042.json` preserves the
exact existing0025 recipe, SHA-256
`ca3df1eff070c83fb5f740dffcdc55f70891c75f4e469af6fcb5757af23c8734`,
and its preparation-only status. No CPU measurement, WARP, new checkpoint,
restore, guest patch, cheat or box occurred. Box ID/state/expiry/stop receipt
are all null. Qualified capsules, all OPEN inputs, SQLite and automatically
rejected actions were untouched. No automatic review rejection occurred.
Evidence metadata is written last after publication and ownership release.
