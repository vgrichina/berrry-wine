# Homeworld: strict admission guard repair

Evidence: `scratch/runs/homeworld-visible-harvest-next-20261205T1644/`.
Task T-797f7d86; Windows 98 emulator compatibility and ordinary guest controls.

No visible gameplay was achieved. The only fresh supervised route acquired
global weighted slots 1 and 2, authenticated the retained inputs, then failed
while attaching the maintained controller. Its setup called `guard()` with
undefined bytes; the required unchanged batch admission guard correctly rejected
that argument as `INVALID_RESERVATION`. No control queue became available,
no command was dispatched, no screenshot was taken and no actual game module
compilation was observed. This was an argument-contract failure, not a measured
disk-headroom shortage. No second game run or stale endpoint contact followed.

`tools/homeworld-controller.cjs` now adapts every resource boundary to an explicit
byte count, including zero for nonallocating checks in the controller and its
command queue. Positive allocation sizes and all thrown refusals are preserved.
Actual Node-child regressions exercise a strict integer-only guard through
startup, command ACK publication and quit, and a real zero-byte refusal before
verification. These tests run no emulator and read no retained artifacts.

## Retained recovery identities

The 38 original pins and 115 historical host source identities were authenticated
before child creation. The original host is Git commit
`d818b06721b20534dc93eff0cbe04440709edc0a` plus
`scratch/runs/homeworld-progress-20261205T0404/ordinary/source.patch` and
`runtime-new-files.patch`, verified against that directory's
`loaded-sources.ndjson`. Recovery reconstructs text in memory, without copying a
source tree or editing the shared host. Actual guest loads were not observed in
this failed scope; preflight authentication is not runtime qualification.

- Qualified normal fleet snapshot: `homeworld-progress-20261205T0427/fleet-progress.wasnap`,
  SHA-256 `ecf58c88ca6ed37c9f4062ffcd4503c4f3f41fffda0bb758d75df0592402befd`.
- Original module: `homeworld-progress-20261205T0123/current.wasm`,
  SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
- Snapshot compiled twin: `homeworld-progress-20261205T0404/ordinary/actual.snapshot.wasm`,
  SHA-256 `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
- Newer authentic UI save: `homeworld-progress-20261205T1022/hw1022`,
  756044 bytes, SHA-256 `529d6abc7e1943b73f871f4fc32464cdab72ef3f5681b9b5ef924bf026fcd3ae`.
  Historical same-process UI reload was observed; cross-process recovery of this
  save remains unproved here.

All these paths are under `scratch/runs/`. Preserve the 0427 exact snapshot
arguments/save-vfs path for a normal snapshot qualification. The separate
ordinary-save route attempted here uses 1022's `ordinary/runtime.json`, removes
its old `--vfs-mount` and `--save-vfs` arguments, mounts authentic `hw1022` at
`C:\\savedgames\\singleplayer\\hw1022`, and directs save output to a fresh owned
directory. Remaining arguments stay identical. Freshly reconstruct host text
from Git/data patches and use the maintained controller after this repair;
never execute retained scratch helpers. Establish finite native supervision
and two weighted locks before launching. Use new wire and queue directories,
then the original Single Player / Load Game UI to recover the save and personally
inspect the fleet before choosing an order. This recipe describes the next
authorized investigation; it is not a successful cross-process reload claim.

The failed guest closed by SIGTERM with independently observed stdout/stderr EOF.
Both native receipts report exit 1 and `leaked:false`; the launch, slot holder,
driver and guest PIDs were independently absent afterward. Slots were released.
No guest keyup is inferred. No snapshots, captures, game saves, CPU samples,
workers or boxes were created. Original UNKNOWN scopes and all rejected HW1630
finalization parts, watcher 996619 and `/tmp/homeworld-board-1630.txt` remain
untouched. Original perf recipes and CPU qualification remain unchanged; the
1644 sidecar links their identities and records this unsuccessful route.
