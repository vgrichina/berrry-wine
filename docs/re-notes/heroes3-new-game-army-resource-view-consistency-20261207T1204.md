# Heroes III: fresh-game ownership and prepared Valeska, 2026-12-07

Run: `scratch/runs/heroes3-new-game-army-resource-view-consistency-20261207T1204/`.
Single worker, one original restore, no new game, scouting, end turn or combat.
Guest inspection, disassembly and ordinary input here implement Windows 98 emulator
compatibility. No guest memory writes or forced calls were used on the game.

Valeska now has **14 Pikemen and 6 Archers**, with **19,960 gold**. An ordinary
transfer moved the six Archers out of Whistledale's garrison into her empty second
army slot. Both personally inspected town and adventure PNGs agree with live
seven-slot ownership reads and an independent raw saved-memory decoder.

The task is **partial / harness-error**, not fully passed. After saving and
continuing, an unsupported, insufficiently qualified `rmousedown` tooltip request
closed the sole original session. No retry, second restore or stale endpoint
contact followed. Executed UI-reader instruction tracing, tooltip confirmation,
normal QUIT and a later BEST save were not completed. No maintained emulator
violation was established, so no emulator source fix or code build is claimed.

## Correction to the preceding interpretation

The retained 1196 adventure `scene-03.png` actually reads **20,800**, not 28,000.
It shows one six-Archer stack and a separate scroll icon with 10. The purported
extra ten Pikemen were a visual misidentification. Current adventure `scene-03.png`
shows the same separate scroll icon beside the two actual army stacks, 14 and 6.
The read-only hero field at `hero+0x18` is a signed word containing 10, consistent
with spell points. This field/icon identification is supported by static layout
and actual pixels; no tooltip or executed reader trace was obtained. It is not
an additional army stack.

The old town-state observer also dereferenced selected hero ID **255**, which is
the no-selected-hero sentinel in town. Its resulting coordinates `(0,22081)` and
movement `1936535088` describe unrelated bytes, not Valeska. They must not be used
as restore or gameplay evidence. This task adds bounded read-only `owners` and
`safeState` queries in its own `queries.json`; the latter returns null hero,
movement and destination for an invalid selected ID. Historical producers and
their outputs remain intact; no shared observer source was edited.

There is no observed base-pointer discrepancy. Across offline old-menu, fresh
New Game and prepared-town snapshots, the active player pointer equals the
canonical `game+0xca90+352*side`. In the fresh game and current original:

| Record | Actual guest address / identity |
| --- | --- |
| Game, from `[0x5fcaa8]` | `0x009d9824` |
| Current player, from `[0x5ff970]` | `0x009e62b4`, side/color 0 |
| Valeska, hero ID 1 | `0x009e722e`, owner 0, `(18,17,0)`, movement 1630 |
| Whistledale, town index 1 | `0x01abd7f4`, owner 0, `(18,17,0)` |

Hero stride is 1122 (`0x462`), base offset `0xd5a8`; seven type dwords start at
`+0x8d` and seven count dwords at `+0xa9`. Town vector offsets are `0xd59c/d5a0`,
stride 352, army types/counts `+0xd4/+0xf0`. Empty cells are type -1, count 0.
Actual town labels identify type 0 as Pikemen and type 2 as Archers. Names and
owners are read independently of selected ID; the query deliberately names ID 1
even while selection is 255. Guest addresses above are this binary's addresses;
Wasm translation uses the retained facts' named regions, not copied region bases.

`offline-newgame-town-ownership.json` records the transition without replaying it:

| Snapshot | Selection | Gold | Valeska | Whistledale garrison |
| --- | --- | ---: | --- | --- |
| Old menu S20357 | old side 3 / hero 27 | 1,340 | owner 255 | no side-0 town |
| Fresh New Game S20802 | side 0 / hero 1 | 20,800 | 6 Archers | empty |
| Prior prepared town S21394 | side 0 / sentinel 255 | 19,960 | 14 Pikemen | 6 Archers |
| New prepared town S21459 | side 0 / sentinel 255 | 19,960 | 14 Pikemen + 6 Archers | empty |
| Current adventure S21601 | side 0 / hero 1 | 19,960 | 14 Pikemen + 6 Archers | empty |

The old eliminated campaign is preserved. Its gold/ownership are not new-game
credit. The static snippets in `selected-static-readers.txt` support canonical
player selection (`0x405479`), selected-ID handling (`0x474978`), town-vector access
(`0x40e996`) and army layout (`0x44d895`). They are static dataflow evidence,
**not proof that those UI readers executed in this session**. No stale-pixel,
CPU or GDI explanation is needed for the observed discrepancy, and none is proved.

## Native qualification, ordinary transfer and closure

Before original STEP, native fixtures qualified both new queries against authored
PE immediate stores: player/owner identity, sentinel 255, names, all seven army
cells and resources. A restored native fixture tested 16 fresh left-mouse points
and Enter/Escape down/up: 52 full MSG tuples, checked at both dequeue and dispatch
(104 checks). Fourteen exact original PNG destinations plus fixture PNGs were
decoded; actual fixture PNGs were personally inspected. `qualification-current.json`
corrects inherited metadata that incorrectly advertised five queries/138 reused
points. No inherited point qualification was relied on. Right mouse was not tested.

The original loaded exact prior S21394, 37,970,853 bytes,
SHA-256 `77cfe8226430c29d6a97c223124b7059cf7451137916e115feff487593c395a6`.
`native-v3/original/boundary.json` proves **all 512 MiB including zeroes, all 79
instances × 4,322 globals and all 19 host parts before STEP**. The first town PNG
was inspected before choosing input.

Balanced left clicks at garrison `(335,420)` and the empty hero slot `(400,514)`
performed the transfer. At S21458 the town PNG and ownership query both show
14 Pikemen + 6 Archers on Valeska and an empty garrison. Quiet save S21459 succeeded;
40 more advances to S21499 retained those values. Escape down/up and neutral
settling returned to adventure S21601, whose PNG and ownership query also agree.
Position, movement, gold and Day 1 remain unchanged. No further recruitment occurred.

The next tooltip attempt used `rmousedown:772:485`. The task driver's admission
regex wrongly allowed that unqualified spelling; the pinned control runtime
rejected it with `unknown input action "rmousedown"`. No right-button edge was
accepted. The original process then closed, exit 0 but **normalQuit=false**;
the outer driver exited 1. This is a task control-qualification failure, not an
automatic-review rejection or an evidenced emulated Win32 defect. Request 16 has
no success response. There was no rephrasing, retry or alternate route.

Earlier native-v1 failed before its first query because regeneration omitted the
new label. Native-v2 qualified `owners` but closed its restored fixture on a missing
versioned coordinate filename. Each failed scope was closed and retained; a new
native-v3 fixture independently passed before the sole original. These are setup
failures, not hidden passes. Original totals: 207 advances, four attempted choices
(three accepted balanced gestures), three personally reviewed PNGs, 69 control ACKs.
Last actual input state is queue 0/buttons 0 and all accepted down edges have UP.

Postflight checks find all 132 recorded runtime/controller/launcher PIDs nonrunning;
12 gzip logs pass CRC and fsync, both output streams reached EOF, and every slot
receipt reports released. The weighted admission used two slots with finite
900-second queueing and no preemption. Minimum observed free space was above
5.9 GB. No `/dev/shm`, Wine, Python, worker spawn, source-tree copy, heavy capture,
timed benchmark, guest patch or timing clamp was used. Historical automatic-review
rejected actions **and parts**, frozen producers and foreign WIP remain untouched.

## Exact recovery

Prefer the actual prepared town checkpoint:

`scratch/runs/heroes3-new-game-army-resource-view-consistency-20261207T1204/native-v3/original/first-valeska-two-confirmed-stacks-town.wasnap`

S21459, **37,947,593 bytes**, SHA-256
`8deedc9fe4dcf8f43be7945698f9f84cbcfcd78d017251ea5ebd2e38179fcd36`.
All 79 instances × 4,322 globals, 19 host parts, chunk digests and full memory were
authenticated offline. Literal raw reads independently confirm both stacks,
ownership, movement and gold. Saved quietly and continued 40; not restored again.
There is **no later BEST**. The subsequent original failure does not invalidate
the earlier authenticated save, but prevents claiming clean final completion.

Use this run's `recovery-instructions.txt`, `immutablepins.json` and exact
`native-v3/original/command.json`, together with the prior 1196 recovery. Runtime
is the retained 179-file Git `cc97c8c007fd084bf04f82b7924aa08f9f35c229` plus
`scratch/perf-suite/heroes3_demo/clean-20261202/host-source.patch`, SHA-256
`0d86c9f32d6557552c6ee793b6f8f521278535f1a054c5ede88022d49c5608f6`.
Retained 0858 `offline-v3/recover-clean.cjs` reconstructs it; all 24 media pins are
unchanged. Base module SHA-256 is
`cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04`;
snapshot twin is `3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e`.
Absolute Node is `/home/user/.nvm/versions/node/v24.18.1/bin/node`.

Any separately authorized future ordinary session needs fresh owned directories
and endpoints, the same runtime/media/argv pins with snapshot-load changed to
S21459, full strict restore before STEP, fresh native qualification of every
control actually used, and personal town-PNG inspection. Existing endpoints are
closed and must never be contacted. Use `safeState`/`owners`; do not interpret
the retained unsafe `state` query's hero fields when selected ID is 255.

Supporting Git plus relevant binary diffs are retained in
`orchestration-recovery.json`/`recovery-supporting-source.patch`; owned inputs have
byte-rebuild patches, and `fixture-byte-rebuild.json` proves all three fixture
executables recover exactly. Per-app entry:
`scratch/perf-suite/heroes3_demo/new-game-army-resource-view-consistency-20261207T1204.json`.
CPU/FPS are null. No box was created: box ID/state/expiry/create/delete/stop receipt
are all null. Evidence `result.json` is written last after publication and release.
