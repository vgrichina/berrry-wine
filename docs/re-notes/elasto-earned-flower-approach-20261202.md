# Elasto Mania: Warm Up flower completed, 2026-12-02

**One fresh original Warm Up ride completed.** The personally viewed final
image at batch 2030 shows `Level 1: Warm Up`, `Play next` and `You Made the
Top Ten`. Evidence: `scratch/runs/20261202-elasto-earned-flower-approach/`.
This establishes completion of this level, not broader release qualification
or a performance result.

This is ordinary guest-control compatibility work in the Windows 98
WebAssembly emulator. I read the game note, the flower-after-headroom and
starting-tree-flower notes, Dashboard requests, CLI/workflow/build guidance,
and the original installed `Elma/Readme.txt`. I personally viewed the prior
apple, early-brake and starting-tree images before riding. Those establish
earned progress only; the immediately preceding task admitted no game because
it was 4,479,936 bytes short. No historical finish is inferred.

The original manual specifies Up acceleration, Down blocking both wheels,
Left/Right rotation and Space direction reversal. A wheel or helmet must
touch the flower after collecting all food. Only those ordinary emulated keys
were used; no real user input was captured or guest state edited.

## Earned route and visible consequence

The literal launch and all 178 matched requests/ACKs are retained in
`command.json`, `commands.ndjson.gz` and `acks.ndjson.gz`. The registered
original `elasto_mania` booted with the explicit canonical module,
200000-block batches, tick 16, copy-superops, entropy seed 42, cooperative
scheduling, 640×480 and frozen stdin control. No snapshot was loaded or made.

The earned route from
[`elasto-flower-after-headroom-20261202.md`](elasto-flower-after-headroom-20261202.md)
was replayed through batch 1793, omitting its intermediate captures. This
includes apple contact at 1349, ordinary Space reversal at 1349/1350, early
braking at 1550..1558, and the upright valley return. The new
`01-tree.png`, personally viewed at 1793, matches the prior tree approach with
the flower far left. There is no separate fresh apple capture.

Facing left already, the bike accelerated with Up 1793..1863, braked with
Down 1863..1871, and coasted to 1883. Personally viewed
`02-flower-approach.png` shows the upright bike airborne beside the flower
and flag near the left boundary. Up 1883..1895 and coasting to 1910 initially
left the same captured scene. Coasting another 120 batches produced the
result menu at 2030, retained as `03-flower-result.png` and personally viewed.
The menu establishes completion; the exact contact batch is not known.
No additional reversal, restart or second ride occurred.

Three selected 320×240 PNGs remain. Each transient full-size PNG was immediately
reduced 2:1 by nearest-neighbor sampling. The intermediate 1910 capture used
the same third filename and was replaced by the selected result; its hash and
capture ACK remain. Final palette compression was verified to preserve every
retained RGBA pixel. No frame series, video or media copy was retained.

## Admission, build and closure

The sole supervised `flock -w 2400 /tmp/wine-build.lock` request obtained the
lock without retry. Its one admission found **1,562,169,344 bytes free** against
**1,508,087,376 required**: actual floor 1,500,000,000, conservative workspace
7,837,376 and retained-evidence reserve 250,000 bytes. Workspace includes
rounded current build metadata/facts, 3 MB slack and 1,294,336 bytes for a
transient capture. Maintained current provenance allowed unchanged existing
modules to be excluded from new-write space. The lock covered the full build,
provenance and entire game scope.

Full build passed. Maintained provenance verified all 152 compiler inputs
before launch and after closure. The canonical module was 2,624,624 bytes,
SHA-256 `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
facts SHA-256
`7d4c8d5db1a31e9f1e80a4c0c7b3f084cce3b4ab5ac6bd245d0f18fb5cbd6b23`.
Neither was copied. Exact Git identity, relevant binary diff, untracked runtime
source patch and 224 unchanged runtime-file pins describe the shared checkout;
foreign work was preserved.

The single game used a free one-slot emulator lock and `native-supervise.cjs`.
It ran for 123.396 seconds, within CLI 360/native 380/cleanup 390 bounds. This
is a lifecycle bound, not a speed measurement. The sampled 100 ms actual disk
floor guard had minimum 1,556,537,344 bytes, no trigger and no failure; samples
do not prove continuous free space between them.

Every key edge balances. Explicit `quit` received `{"quitting":true}`, stdin
ended, and the CLI closed with exit 0 and both stdout/stderr EOFs. Controller,
native game, build and queue exited 0 without leaks; tracked processes stopped,
and build/emulator locks were released. No failed endpoint was contacted.

Control-session, native-supervisor and disk-guard focused checks passed. Final
checks verified all 513 original media paths, including `state.dat`, and all
109 canonical perf pins unchanged, plus ACKs, keys, module/source provenance,
EOFs and process closure. No emulator defect or source fix is claimed. Only
this owned note is committed and immediately strictly pulled/pushed; ignored
evidence stays below 250,000 bytes with `result.json` written last.

No module/facts/media copy, snapshot, WARP, performance measurement, download,
guest edit, speculative patch, Wine reference, worker, Boat box, rejected-action
retry or deployment occurred. Box ID/state/expiry/create/delete/stop receipt
are all null. Ownership is released and this single-task worker stops after
publication.
