# Caesar III saved checkpoint state 6028

**The actual 6024 saved state is healthy Pop7, August 500 BC, treasury1985,
with the original Large tent and Well intact. Prefecture and Market are still
unavailable. It is not a saved fire briefing or an unlocked construction
checkpoint. The exact internal tutorial ordinal and pending game tutorial
messages remain UNKNOWN.**

This is offline emulator compatibility and snapshot recovery work. Read-only
guest code/data inspection solely identifies emulator requirements; it does
not inspect host input or security. No original, WASM instantiation, guest
execution, runner, replay, input, checkpoint restore, endpoint contact or guest
state write occurred. No installed candidate configuration was changed.

Evidence: `scratch/runs/caesar3-saved-phase-20261214T6028/`. The retained
[6024 report](caesar3-first-fire-unlock-6024-20261214.md),
[6000 checkpoint](caesar3-well-first-6000-20261214.md) and their evidence are
unchanged. This note qualifies saved bytes, not a new successful restoration.

## Direct comparison

| Actual serialized checkpoint | Healthy6000 | New6024 |
| --- | --- | --- |
| Snapshot | `water-checkpoint.wasnap` | `first-fire-phase-checkpoint.wasnap` |
| META batch, identity only | 390783 | 645775 |
| Visible HUD recovered from saved primary pixels | Pop5, May500BC, Dn1985 | Pop7, Aug500BC, Dn1985 |
| House record2, tile20,31 | active1, housing1, type11, model1, residents5 | active1, housing1, type11, model1, residents7 |
| Water fields, house | fountain0, well1 | fountain0, well1 |
| Well record1, tile20,30 | active1, type92 | identical complete128-byte record |
| Nonzero building records1..1999 | Well1 and house2 only | Well1 and house2 only |
| Display/mode byte | house information panel /9 | city /1 |
| Tool DWORD / pause byte | 0 /0 | 0 /0 |
| Enabled housing/water entries | Housing10 / Well92 | same |
| Enabled security/commerce entries | 0 /0 | 0 /0 |
| Prefecture55 / Market70 row flags | 0 /0 | 0 /0 |
| Win32 shared queues and local post counts | empty | empty |

The saved new house is an intact tent, not a burned ruin. Its type/model
agree with the old personally reviewed Large tent control, and its signed
resident field agrees with the recovered Pop7 HUD. There is no fire or
briefing visible in the saved canonical image. This does not establish zero
fire risk or exclude a pending internal tutorial event. The old information
panel says five occupants, extra room for two, and lacks a local market.

## Recovery and address provenance

Both snapshots pass maintained `tools/snapshot-state-inspector.cjs` and
`lib/snapshot/{format,codec,wasm-state}.js` inspection under qualified
`/opt/actions-runner/externals/node24/bin/node` v24.22.1, with zstd support:
25 chunks each, exact META/GLOB and all21 HOST parts, both main/cooperative
instance global vectors, and complete sparse MEMM decoding. Codec resource
tokens remain inert serialized tokens; class revival uses inert prototype
placeholders. No runtime resource is recreated.

`candidate.watx-facts.json` supplies the exact module layout and global index
map; its artifact hash matches the retained canonical module. The saved
`$image_base` is4194304. The saved in-memory MZ/PE header and preferred image
base independently agree. For original PE VA `v`, scalar reads use
`$GUEST_BASE.base + (v - saved_image_base)` with layout bounds, then the MEMM
page bitmap. No WASM region is guessed. Each recovered scalar includes its
original VA, actual WASM address, width and raw record in
`recovered-state.json` or `menu-queues.json`.

Building arithmetic and field semantics reuse the documented
[occupancy consumers](caesar3-service-scheduling-occupancy-static-20261202.md)
and [building census](caesar3-next-visible-route-20261204.md):
`B(i)=0x7daae0+128*i`, state+0, housing+5, x/y+6/+7, type+10,
model+12, signed residents+0x16, fountain+0x2d, well+0x37.
Mode0x580b7c, tool0x8689f8 and pause0x57eb28 reuse the existing
[sidebar investigation](caesar3-sidebar-construction-state-cause-20261207T0944.md).
No meaning is assigned to other exploratory scalar samples.

The saved primary authority is exact: visible Caesar III HWND65537,
`HOST/renderer.windows[65537]._dxOwnerCanvas` and `_backCanvas` both point to
GDI canvas2097153; `_dxFrameLayer` is null. The matching GDI creation tuple
records800x600,16bpp, bits473604096, stride1600, top-down1,
palette0/count0 and masks0xf800/0x07e0/0x001f. Owner and surface writeSeq
match (old213703, new266563). `HOST/dx-present` independently identifies
primary slot1 and the same pixel address. Pending guest upload is recorded;
pixels come directly from the saved canonical allocation, not a stale PNG.

`production-pixels.cjs` applies the pinned source's DirectDraw RGB565
truncation tables (`lib/host-imports.js`, source46815146f). The decoded old
RGBA equals **every pixel** of both6000 `guest/house-first-inspection.png`
and6024 `guest/restored-first.png`. `old-saved-dx565.png` and
`new-saved-dx565.png` were personally viewed. Earlier generic GdiSurface
rounding PNGs remain as diagnostics; their one-channel-level differences
are explicitly accounted for in `pixel-controls.json` and
`production-pixels.json`. The production-table PNGs are the final render
evidence. HUD date/population are read from these exact pixels; no guessed
date variable or batch interpolation is used.

## Menu and message limits

The actual checked PE category handler0x405df2 calls thunk0x402586 to
0x406022. Its complete count predicate scans types at
`0x514618+120*(category-1)+4*row`, stops on nonpositive type and counts only
nonzero flags at `0x864660+120*(category-1)+4*row`.
Both saved states have no enabled rows in category11 or12, including
Prefecture55 and Market70. These are meaningful code predicates, not a
named phase inferred from a scalar. The nonzero scenario-availability
words0x81d9d4/0x81d9e0 do not override these actual menu gates and do not
identify tutorial progress.

Bounded retained PE inspection covers21 ranges totaling5697 bytes, below
32 ranges/6KiB. Exploratory misaligned/truncated ranges are retained and
are not semantic proof. The decisive predicate is complete in
`pe-ranges-2.json`; other ranges inspect generic scenario gates, not a
proved first-fire tutorial predicate. This task does not claim an exact
tutorial ordinal, first-fire trigger, dismissal status or queued briefing.

Both saved renderer input queues are empty, with no active input event.
Desktop/process-tree pending arrays are empty. All16 shared Win32 queue
headers (count/head/tail/overflow pointer) are zero, using serialized layout
regions and exact stride0x410; both instance `$post_queue_count` values are
zero. The source definitions in `src/09a-handlers.wat` and
`src/10-helpers.wat` give these their Win32 meaning. **These queues do not
decode the game's internal tutorial/message scheduler.** Its serialized
bytes exist in MEMM, but their field layout and consuming predicate have
not been established. That semantic boundary is the remaining limitation.

## Orchestration143 timing

The original retained rollout records the exact qualified orchestrator
invocation as execution `exec-e4e4876c-cd77-49b4-8b5f-e3454eeb9d6c`,
session5463, start2026-12-14T13:56:33.062Z, completion
**13:57:44.954Z**, exit143. The completion record is event ordinal220.
The native original began13:57:06.801Z; the new snapshot saved
13:58:21.826Z; native receipt closure was **14:00:12.811Z**, exit0,
signalnull, both EOF and actual four Worker exit/terminate joins retained.
The later tool poll returned143 at14:00:19.959Z. Thus the execution
completion timestamp precedes native closure (and save); merely learning
the result afterward does not make it an after-closure event.

`orchestration-timeline.json` pins the retained rollout and exact completion
record; `tool5463-polls.json` retains the read-only poll history. No complete
orchestrator marker exists. Sender and cause remain **UNKNOWN**; exit143
alone does not identify a sender or a delivered signal. Actual exec-service
cancellation/signal metadata remains the prerequisite to resolve cause.
No original resumption/retry, endpoint contact, watchdog modification or
new runtime cause hunt was performed.

## Identity, reproducibility and next task

All615 prior6024 and675 old6000 manifest entries verify SHA/length, as do
7885 source pins at46815146f98509dd1bbe7b9224b8e4a1a43dd37f,
114 media/four existing extras/two dangling,108 physical inputs and23
unchanged Win98 oracle pins. Canonical module2842110B:
`abc0e0bf8c2ae58e280703c3e775aee9cd3141d98892779a73cb98df04e05096`;
compat2845169B:
`2a2f91f71cc1704ed926a767413d0cb66adaf545f93569beca96b2892ebe18af`.
Old snapshot11038761B:
`dd00ba502a975e4edf36b6b98454d4c7b626e5afab4190be23c2bf8c1e2b4a7f`;
new11032539B:
`b678ff489775728dc9bbe2106905a26b5564ca03e6457be446147e58bfd79b95`.

The offline producer sources are retained: `inspect-v2.cjs`,
`recover-state.cjs`, `menu-queues.cjs`, `production-pixels.cjs`. They use
exclusive output creation. To reproduce, preserve these sources and point
their output directory at a new empty folder under `scratch/runs/`, create
its empty `v2/` subdirectory, and retain the original input paths; run them
with the qualified Node24 above. The first
script verifies the retained identities and inspects all chunks; subsequent
scripts recover scalars, menus/queues and exact saved pixels. No guest or
WASM execution is part of this recipe. The initial authored decoder's
missing ThreadManager class registration is retained as a harness failure;
the corrected inert decode is a new offline approach, not a runtime retry.
There is no maintained inspection-tool bug or production code change.

**Keep healthy6000 as the selected restore-qualified checkpoint.** New6024
is a byte-verified healthy7 continuation candidate, but has not been
restore-tested and is not an unlocked next-goal checkpoint. Neither saved
state provides Prefecture/Market construction immediately. Do not silently
replace6000 or restore6024 under this task's authorization.

The smallest remaining offline task is to map only the guest first-fire
tutorial/message scheduler fields and their trigger/acknowledgment
predicate, then read those same fields from the two retained MEMMs. This
would distinguish pending briefing from a merely locked menu without any
guest execution. Any future runtime continuation needs separate explicit
authorization; the unresolved exec-service cancellation/siginfo remains a
prerequisite for resolving the earlier orchestration cause. No build,
runtime test, CI, Windows reference, browser or performance result is
claimed by this notes-only investigation. No Boat box was created.
