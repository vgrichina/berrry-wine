# MDK2 current execution, 2026-12-02

Evidence: `scratch/runs/20261202-mdk2-current-execution/`. This task runs the
original demo to investigate Windows 98 emulator compatibility and ordinary
guest input. No guest executable, media, Lua, or guest-memory patches are used.

Local closure passes: all 27 registered manifest files have their registered
sizes. The original executable is SHA-256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`,
scripts.zip is `cfdae6e7d02b1823a59d0b85aa8eaca2f057dbb27e7b86d9a7199fc069f642d8`,
and the exact 88-byte launcher configuration is
`87261f003683d21f366e28e3c37c89d85804e69daaa2348b17da15bfe8e902ba`.
No fetch was required. Historical browser driver dependencies under old run
folders are LOST, not current emulator regressions.

The maintained software-renderer route uses frozen CLI control, 100000 blocks
per batch, initially 5 ms per batch, then 20 ms per batch, personally reviewed
New Game and Medium, and ordinary WM plus DirectInput input. The foreign menu
helper and its pending changes are preserved. Its nine focused tests pass.
The first full locked build failed during the snapshot worker's active host
changes; the subsequent full locked build passed with the identical retained
canonical module `c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644`.
The prepared snapshot module is
`08c54b7678067b060f07db85992516226b0d1a16b17dc7d049a6267de1210cb8`.
The recovered snapshot-format regression also passes on the installed Node.

The first actual original started at 07:56:49 UTC on source commit
`daeb4075c1656aa829fb972a69acf112743ada1a`, plus the recorded working diff.
Seven sequential 64-batch requests acknowledged through batch 448. The next
448-to-512 request exceeded the controller's fixed 45-second bound. This
permanently closed that process scope; no subsequent endpoint was contacted.
The host then sent SIGTERM to the guest with its exact argv verified. The CLI
handled that signal and exited 0; this is host shutdown, not ordinary game
Quit or a successful route. The native supervisor records no leaks. The final
log reports batch 486, continuing GL presentation, and no guest crash, so the
timeout does not establish a deadlock or an unsupported API.

A separate fresh ordinary investigation reduced only the request quantum from
64 to eight batches, retaining the 45-second bound. It started at 08:06:50 UTC
on `5ce43d0f258335baaba427bdf826aef27a4fe506` plus the recorded working diff.
Its evidence is under `quantum8/`. Personally reviewed captures at 384 and 448
show the Interplay logo. Read-only native state at both points has no active
Level, scheme `poo`, current `lang`, idle zero, and no pending level load. This
is publisher startup, not the New Game title. The 440-to-448 eight-batch
request completed within its bound; the following request's exec session
returned status 143 without a controller reply or child exit/EOF receipt.
Delivery and progress were UNKNOWN, and that scope was closed immediately.
The actor's termination cause is unknown. A later tool wait also reported its
launcher session unavailable; this is retained as a separate transport error.
No post-UNKNOWN endpoint was contacted. Verified-argv host SIGTERM retired the
remaining owned guest and its native supervisor reported exit 0/no leaks.
The final native log reports batch 456. That passive post-close log does not
retroactively acknowledge the controller request or reopen the process.

No quantum correction is qualified. There is no evidence here of a guest
crash, deadlock, unsupported API, input defect, menu, tutorial, responsive
gameplay, gameplay snapshot, or WARP recording. No CPU measurements were made.
The shared snapshot runtime is now implemented; its former absence is not the
current blocker.

Task **MDK2-STARTUP-CONTROL-20261202** is appended to `TODOS.md` with the full
foreign prefix proven unchanged; because that file already contains foreign
WIP, the addition stays uncommitted. The task is to establish controller-child
lifetime, actual exit/EOF, and finite shutdown before advancing a fresh
original beyond this publisher splash, then follow reviewed New Game/Medium
into responsive tutorial movement and a reversible mode change. Preserve both
closed scopes. The exact commands, source identities/diffs, canonical and
snapshot modules, media hashes, selected captures, and receipts are retained
in the run. `scratch/perf-suite/mdk2_demo/current-execution-20261202.json`
records this execution blocker without replacing the preparation recipe.

Under the latest owner decision, future correctness runs use one of the three
emulator slots; final CPU samples belong to the designated quiet benchmark
worker. This task created no box: ID, state, expiry, and stop receipt are null.
