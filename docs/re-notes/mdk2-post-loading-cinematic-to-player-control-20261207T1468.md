# MDK2 late cinematic restore: inherited observer contract, 2026-12-07

Evidence: `scratch/runs/mdk2-post-loading-cinematic-to-player-control-20261207T1468/`.
This task performs Windows 98 emulator compatibility engineering through a
retained original guest checkpoint and passive host diagnostics. No guest code,
Lua, memory, media or configuration was changed. No worker was spawned.

The responsive-world goal remains **unmet**. The one restored original passes
the full restoration gate and advances exactly forty batches from S5461 to
S5501. Its first diagnostic installation then fails with `observer already
installed`. The driver closes that runtime scope. This is a task harness error,
not evidence of a cinematic hang, guest input failure or causal emulator defect.
There is no new gameplay, screenshot, ordinary input, FIRST or BEST save.

## Exact retained checkpoint

The checkpoint is [1432's late diagnostic](mdk2-earned-menu-through-level-one-world-20261207T1432.md),
`original/latest-cinematic.wasnap`, 36265923 bytes, SHA-256
`8763a562452e4e270144c64533fd32e81c2cac1ce7d8ca68b9a9cbfe96b302af`.
Its complete absolute path and authenticated META are in `authentication.json`.
The [1376](mdk2-level-loading-to-responsive-gameplay-20261207T1376.md) and
[1284](mdk2-owned-lifetime-and-current-main-gameplay-20261207T1284.md) handoffs
were read. Neither boot, menus nor the two completed preload routes were replayed.

Historical earning Git is `5345c611b6657b5bbe4255500d19dd3aa49ba799`.
Canonical module SHA-256 is
`54a1a1a1ea673a95535964540893cb01ad7f49ab2e24dfacc759c9b300b16a6b`;
the actual compiled snapshot twin is
`9d8b3a949dffa100266ee72e72454d1b5e7e399f0608e1f7ea51596d7a60ce91`.
Approved Node v24.22.1 is `/opt/actions-runner/externals/node24/bin/node`,
SHA-256 `e32e2d16081cf644f88392934288086e7662529d0d43277c34f7aad2207cfafb`.
No module or checkpoint was reminted. All five fingerprinted arguments match.

After every host serializer and before the first STEP, the actual fresh
restoration compares all 536870912 memory bytes, including 101640 zero pages
and 29432 nonzero pages; both instances' complete 4415-global arrays; and all
19 complete canonical host JSON parts and every blob. All pass, with native
run depths zero. Two acknowledged twenty-batch commands reach S5501 exactly.
This closes the previously open fresh native restoration of the S5461
**diagnostic** checkpoint; gameplay restoration remains open.

## Reproduced harness contract

The saved renderer contains `__mdk2NativeKeys`, serial 1628 and 128 retained
historical reads. The inherited installation helper checks that property and
throws immediately when it exists. Reusing the helper without accounting for
that saved data was this worker's mistake. No new input consumption follows
from those historical observations.

`offline-contract.json` decodes that field from the authenticated renderer HOST
chunk and reproduces the rejection against a bounded renderer fixture. It
proves zero extra polls, unchanged native function identities and unchanged
saved history. This offline check never contacts a runtime endpoint. The exact
next diagnostic contract is to distinguish **current-process wrapper installation**
from **serialized observation history**. Any separately authorized continuation
must preserve the strict gate, reattach passive wrappers with independent live
identity, preserve the saved history, and qualify actual new pressed/released
fallback observations. Marker presence alone proves neither live wrappers nor
new guest polls. This task did not implement or qualify that runtime reattachment.

Precise task boundary:
**MDK2-RESTORED-OBSERVER-DATA-MARKER-REJECTS-INSTALL-AT-5501-20261207T1468**.
The controller's first eval fails before a guest action. Later already-batched
read helpers refuse locally before writing another mailbox request; there is
only one request file and no stale endpoint contact. No second original or
fresh boot ran. No generic production fix is justified by this harness failure.

## Custody and release

One weighted 512 MiB slot was admitted through the finite 900-second latest
Heroes priority gate, without preemption. The route has a thirty-minute,
1400-advance, ten-choice, six-PNG envelope. Actual use is forty advances,
zero choices, zero PNGs and zero new saves. No input was offered; the strict
run-loop comparison covers the inherited empty queue, and no subsequent input
command exists. Input-balance status is unchanged by this task.

The native supervisor receives the driver's cleanup SIGTERM and its guest
process exits zero. **Ordinary Quit is absent.** The driver exits one and the
outer receipt reports failure. Successful keeper/root joins do not turn that
runtime result into success. The custody audit finds all 59 recorded PIDs
nonrunning, thirty-eight gzip streams CRC-checked and fsynced, and root,
keeper, board watcher and independent finite watchdog joined. The slot is
released and there is no further emulator admission. Minimum sampled home
free space is 1834729472 bytes; no foreign cleanup occurred.

Native focused loader, empty-environment Worker/descriptor, strict canonical
negative, passive fallback, manager, menu/input, control-clock and media checks
pass. The low-resident Git loader audits all 6165 source pins and every actual
read. Original installer, all 26 payload files and separate 88-byte config
match before and after the runtime. No maintained code changed and no new
locked-build claim is made. Foreign WIP and rejected actions AND parts,
including LF20320 and Disciples1380 closeout, remain untouched; no old finalizer
ran. There was no automatic-review rejection in this task.

Only this unique note is published. The unique per-app entry keeps CPU/FPS
null and performance admission refused. Player control, movement/jump/fire
consequences, gameplay saves, input-bearing FULL WARP, repeated quiet-box
V8/SpiderMonkey CPU, browser input/audio and render parity remain open. No
heavy capture, timed benchmark, box, Wine reference or public deployment ran.
Box ID/state/expiry/create/delete/stop receipt are all null. Git/source/media
manifests, relevant binary diff, own addition patches and recovery checks are
retained; artifact seals precede `result.json`, written last.
