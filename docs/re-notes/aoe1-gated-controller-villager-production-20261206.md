# AoE1 fixture-gated ordinary villager production, 2026-12-06

One strict original restored existing S2670, trained one villager normally,
and saved a useful normal checkpoint at **S3005**. Guest input implements
Windows emulator compatibility only. No emulator defect or maintained code
change was needed.

The run-local JavaScript orchestrator awaits successful fixture qualification
and normal fixture/controller/launcher closure before spawning the original.
A harmless stub test demonstrates zero launch calls on a thrown qualification
or `success:false`, and one harmless child only on success. There is no shell
continuation from qualification into the original launch. This corrects the
[prior harness error](aoe1-house-wood-checkpoint-villager-training-20261206.md),
whose pre-advance held-state read and accidental original launch did not
establish an emulator defect.

The fixture exercised the actual numeric key and mouse command path. Each key
13,27,65,69,79 was held, advanced, read as physically held, released, advanced,
and read as released. The query uses `_physicalKeys` and `_asyncKeys`, rather
than mistaking `_asyncPressedKeys` press history for current held state.
Balanced left/right mouse masks were checked after advancement; dequeue and
dispatch logs cover all tested key/character/mouse edges. The exact concrete
input query ran in the fixture, as did nonce installation and reads. Every
actual eval expression compiles, including controller compilation before
first transport. Snapshot read, PNG, queued fixture save **DONE at S36** and
normal Quit passed before the original gate opened.

The exact source recipe is
`aoe1-house-checkpoint-wood-delivery-20261206T031106/checkpoint-resume-recipe.json`.
Source snapshot SHA256 is
`107c37960077368583ef0208d812f8fdd23e94f9ca2129e7fabe3c1614a3ab07`.
Only the already canonically excluded and strict-fixture-proven operational
cap changed from3000 to6000; every other argument was preserved. Offline and
strict live loading confirm full512MiB memory, two instances with4411 saved
globals each, and19 host parts. Module SHA256 is
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`,
matched facts SHA256
`b992412bac1dca1df8a9bd10756854b42146416a138c74ee06c5cd13024e0e07`.

Personally reviewed captures ground all three gameplay choices. S2670 has
food300, wood221, the completed house and three villagers. A fresh click at
(295,182) selects **Hatti Town Center600/600** at S2678. One ordinary Create
Villager click at (130,407) charges food**300→250** and shows training**0%**
at S2686. The panel reaches **50% at S2836**. At **S2996** the training panel
clears and a fourth villager appears west of the Town Center; the three
previous villagers remain separately visible. A fresh click at (236,185)
selects the new **Hatti Villager25/25 at S3004**. Wood remains221.

The normal save reported **DONE at S3005 before ordinary Quit**. Its SHA256 is
`9f276325e84c0e44b9c1833ebac8ff4ac1fbfbc49f224956e21b381f65d3477c`.
`checkpoint-resume-recipe.json` retains exact argv and source recovery.
Offline decoding again passes full memory, both instances'4411 globals,
and19 parts. No second original or restore-equivalence run was made.

Before transport,389 source pins and144 input pins cover the actual runtime,
MIDI,153 compiler inputs, `tools/build-compile-wat.js`, `tools/watx-facts.js`
and the complete compiler BUILD_FILES closure. Explicit Node24.18.1,
executable SHA and native zstd checks guard the runtime chain. All219 fixture
and296 original actual-load records match initial pins; source/input drift
is empty. Weighted admission and runtime readiness preceded first requests;
the reply timer remained55s.

The original used335 advances, three gameplay choices (five including save
and quit), and at most five total steps per immutable command. All90
original and62 fixture request/reply pairs match; raw sends/ACKs are196/196
and132/132. There was no UNKNOWN reply, resend or stale contact. Both guest
runtimes and controllers exited0 with both EOFs; native receipts report
exit0, no termination and no leaks. The outer orchestration exec was observed
returning143 when polled after normal runtime closure; its termination timing
and sender are UNKNOWN. That wrapper status is retained separately, and no
endpoint was contacted afterward. All recorded
owned processes are absent and weighted slot2 was released. Minimum sampled
/home free space was2,764,611,584 bytes.

No workers, maintained fix/build, WARP, full dumps, broad census, guest writes,
module/media copies, Wine reference, boxes or deployment. Box ID/state/expiry/
stop receipt are null. Evidence lives in
`scratch/runs/aoe1-gated-controller-villager-production-20261206T034309/`;
`result.json` is written last after cleanup and publication.
