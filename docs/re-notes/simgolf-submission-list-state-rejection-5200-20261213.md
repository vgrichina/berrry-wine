# SimGolf submission, list execution and pre-raster boundary (5200)

The black-terrain cause remains **UNKNOWN**. This change qualifies a finite,
default-off observer at the missing 5188 boundary. It changes no GL, clipping,
copy, alpha, depth or cache semantics. A diagnostic callsite failure was found
and repaired before the original; that is not a game renderer RED or root-fix
GREEN.

This is Windows 98 emulator rendering compatibility work under EA/local-only
restrictions. Evidence is in
`scratch/runs/simgolf-submission-list-state-rejection-cause-20261213T5200/`.
The observer reads emulator-owned public API identities/state and already
computed scalar decisions only. Context, HDC, HBITMAP and list names are opaque
scalar identities, never permission to follow guest pointers. No original raw
vertices, indices, textures, command buffers, private RAM/stack/opcodes,
disassembly, asset decoding or pixel-buffer reads were used. Ordinary public
canvas PNGs are the visual evidence. No gameplay input, tee/course/seed/save
change, media fetch, license/configuration change, forced flush/readback, Wine,
Windows parity run, performance/WARP/Boat run, deployment or subworker occurred.
All frozen scopes and foreign work remain untouched.

## Exact new boundary

The existing fragment/copy banks and `host_log_i32` trace plumbing carry a
29-scalar bank, exported through `gl_submission_field(index)`. One explicit
`gl_submission_configure(limit)` accepts 1..65,536 once per instance. Invalid
caps leave it disabled; a second positive configure cannot replenish it. Zero
disables permanently after arming. After the cap, events increment an explicit
saturating suppression counter without host callbacks. The run-only Worker
adapter arms once and drains retained rows without resetting the Wasm budget.
The default path makes no new host calls, state allocation or guest-data reads.
No production JavaScript callback shape or ownership assertion changed.

Each record identifies the current context, DC, selected bitmap, executing list
and nesting depth, compile-list name/mode, viewport-known flag and rectangle,
scissor rectangle/capability bits, color mask, draw-buffer enum, color-off flag,
selected target dimensions and actual TID. State is sampled at the named site;
pre-selection records can describe the previously selected software target.
Primitive-entry records follow target/state selection. The capability field is
the renderer's existing internal bitset, not a new GL enum translation.

| Site | Actual source boundary / detail |
| --- | --- |
| 1 | Successful generic display-list capture; canonical call index |
| 2, 3 | Successful list replay entry/exit; public list name, nested depth |
| 4 | Encoder execution after list interception, before lowering; scalar opcode |
| 5 | Software triangle entry; primitive enum 4 |
| 6 | Existing whole-triangle near/far rejection; 0 near, 1 far |
| 7 | Existing clipping pass produces fewer than three vertices; plane ordinal |
| 8 | Existing projection failure |
| 9 | Existing culling decision; cull enum |
| 10 | Existing raster-state rejection for absent required texture |
| 11 | Existing empty scissor view |
| 12 | Existing zero determinant |
| 13 | No raster rows after existing target-height clamp |
| 14 | Raster rows exist, but no horizontal spans survive existing width clipping |
| 15 | Covered horizontal spans; number of span rows, not pixel or store count |
| 16 | Selected software batch; already expanded vertex count |
| 17, 18 | Consume refuses software-disabled / missing target |
| 19, 20, 21 | Selected consume refuses untrusted matrix / missing target / stencil preparation |
| 22 | Selected batch queued to render Worker rather than executed locally |

Execution site 4 covers canonical state opcodes 0..7 (alpha/blend/clear/color-clear/
cull/delete/depth-function/depth-mask), viewport/begin/end 20..22, rectangle 142,
draw-elements 102, draw-arrays 108
and the internal packed-vertex opcode 0x10002. It exports no arguments. Generic
list capture does not cover every specialized list opcode. Immediate fast vertex/
attribute setters do not all traverse this encoder marker; begin/end and selected
batch/triangle sites identify the covered actual rendering execution. Detailed point/line
rejection paths and every earlier binding/stencil return are not covered.
Site 15 is a raster-span outcome, not proof of a fragment store or surviving
color. A site 13/14/15 note follows the existing row loop; serial order identifies
that outcome, not a callback before all raster work. Fragment banks supply
separate candidate/store decisions. Context state and software target can differ
at earlier nonprimitive sites; no global total order across Worker instances is
claimed. Suppression always limits absence claims.

The nested executing-list scalar is saved/restored around the existing replay
loop. Every rendering operation and normal callback stays in its existing
order. The 4788 renderer, 8274 public-copy observer and 59d4 initial-miss support
are preserved.

## Independent qualification before the original

The authored PE uses public GL/GDI only: initial green GL, full cache save,
black clear, the same partial restore `(64,40,768,580)` from `(0,0)`, a list/state
operation, full save and ordinary public presentation. Every pixel is checked
against a literal rectangular oracle independently of diagnostic counters.

| Operation relative to restore / full save | Exact distinguishing new metadata | Green public pixels |
| --- | --- | ---: |
| No redraw | No interval submission records | 412,160 |
| Compile-only after restore | Capture list 91 / GL_COMPILE 0x1300; no replay/triangle entry | 412,160 |
| Actual visible replay after restore | List 91 depth 1; two triangle entries and covered-span outcomes | 480,000 |
| Transform-clipped replay | Same actual replay; two site 6 far rejections | 412,160 |
| Replay outside target viewport | Viewport x=800; two site 14 no-horizontal-span outcomes | 412,160 |
| Visible replay before restore | Replay/coverage precede restore; no interval submission | 480,000 |

All six pass off/on with identical whole-canvas hashes, current context/DC/
bitmap identity, default 800x600 viewport, color mask 15, GL_BACK 0x405 and
color-off 0 at triangle entry. A two-event cap explicitly suppresses later
records and cannot rearm; disarming cannot renew the budget. Actual initialized
TIDs 1..16 run the authored PE and assert the emitted primitive TID. Every new
PE load checks `checkLoadPeEntry(e.load_pe(n))`.

The initial execution-site test exposed missing rectangle markers: zero actual
`glRectf` execution markers where two were expected. The corrected encoder hook
now records rectangle/begin/end/array submissions before lowering. This was a
**diagnostic RED**, not a wrong game rendering operation. No semantic reversion
or root-fix GREEN is claimed.

Final canonical qualification uses published source
`35512bfee255adf7ca3af89bc446962a702573eb`, 160 source hashes, nine compiler
hashes and all 1,763 local media pins. Canonical module SHA-256 is
`7983f91c923cb0aa52dcdf4c1081ce7a0e7776cbc2163a268611074e743b3445`.
The locked Node 24.22.1 full build passes. Focused display-list, user-clip,
color-mask, fragment-provenance, copy-provenance, fragment-composition, host-Stop
and LoadPE checks pass; list/composition/LoadPE were repeated after the final
hook correction. The final canonical 30 native cases (six off/on pairs, cap
pair and 16 TIDs) all pass. Browser forwarding on that exact module passes
off/on: all 480,000 authored pixels green, off bank zero, on bank 19 records,
four triangle entries, one replay, two rectangle execution markers and no
suppression. Both close with Stop memory release and no post-Stop contact.

Earlier candidate/published modules remain identified separately in evidence;
no result is relabeled as testing a different module. One focused launcher
refused an existing receipt before launching its test, and one source-pin gate
refused a newly published foreign source change before any original. Both are
retained preparation failures, separate from passing focused checks.

## Sole original and exact retained order

The first nonblocking slot claim returned 75 **before any supervisor or emulator
started**. That admission denial is retained separately. The free-slot admission
then launched exactly one original runtime within the *same* fixed 720-second
primary / 30-second Stop deadline; the deadline was not extended. Normal 512 MiB
Worker memory, expanded cache, default clock CPU backend, audio, software
fallback, `defaultViewport:null`, private VFS and pinned local media were used.
There was no guest input. The public screenshot naturally shows colored
**Ocean's Edge MC**, not the historical black Ravenwood branch. This is neither
a matched A/B nor evidence of a historical black repair.

The original subsequently reported a root **Program exited (worker)** terminal.
Guest exit code and its cause are UNKNOWN; the harness returned 1 because it
recognized that terminal. No initial-miss/fault observer record, page error or
reserved diagnostic preceded it. The runtime scope was closed and not reused.
The original never reached the planned 60-second post-first-GL observation.
Its ordinary first-computed-GL public screenshot is retained; no final terrain
state is inferred after the terminal.

Endpoint 1 / TID 1 retains **55,880** submission records through observer serial
58,030, with **zero new-bank suppression** and no replenishment. Endpoints/TIDs
2 and 3 have armed zero-record banks at the retained snapshots; no order across
these instances is asserted. The old public API row sampler separately reports
1,972 suppressed rows; copy-boundary and edge suppression are zero. The last
snapshot predates the root terminal, so terminal-time execution is not covered.

All 11,166 covered triangle entries have context 1, DC 3211272, selected bitmap
4259848, list/depth/compile 0, viewport `(0,0,800,600)`, target 800x600, color mask
15, GL_BACK 0x405 and color-off 0. Capability bits are 134218129; the existing
scissor-enable bit 32 is clear, with the unused scissor box `(0,0,-1,-1)`.
The first encoder record is viewport opcode 20 at serial 1421, before that
operation updates the old zero-size viewport. The first triangle is serial
1425 with the full viewport. That pre-operation state is not a viewport defect.

Covered execution consists of 11,029 begin/end pairs, 11,029 selected software
batches and 11,166 triangle entries. No successful list replay or generic
compile capture is observed within this finite covered interval. The actual
pre-raster outcomes are now distinguishable:

| Covered site / reason | Records |
| --- | ---: |
| Clip pass rejects, plane ordinal 2 | 434 |
| Clip pass rejects, plane ordinal 3 | 96 |
| Clip pass rejects, plane ordinal 4 | 788 |
| Clip pass rejects, plane ordinal 5 | 128 |
| No raster rows after height clamp | 532 |
| Rows but no horizontal spans | 219 |
| Covered horizontal span outcomes | 9,429 |

These are actual already-computed decisions, not inferred guest geometry or
proof that any decision is wrong. The aggregate cull counter reaches 18 while
site 9 records none: source review identifies an additional early cull in
`gl_period_polygon`, before `gl_sw_emit`, which this small observer does not
instrument. Its exact individual reason/order remains an explicit missing
boundary. This gap is not masked as zero culling or a semantic fix.

The first computed flush is serial 16607: 2,775 raster triangles, 362 aggregate
clips, three aggregate culls, and 402,666 candidate/nonblack-store events with
zero sampled alpha/other/depth rejects. Serial 16609 then performs the full
cache save from bitmap 4259848 to cache 4259856, 960,000 bytes. Candidate/store
counts are events, not unique or surviving pixels.

Seven retained partial-restore/full-save pairs have the same public identities
and geometry as 5188: cache 4259856 to selected bitmap 4259848 at
`(64,40,768,580)` from `(0,0)`, followed by the full 800x600 save in the reverse
direction. All lie within the unspent new bank's coverage:

| Last preceding flush | Partial restore | Full save | New submission/rejection records between copies |
| ---: | ---: | ---: | ---: |
| 38462 | 38464 | 38466 | 0 |
| 43984 | 43986 | 43988 | 0 |
| 48416 | 48418 | 48420 | 0 |
| 51912 | 51914 | 51916 | 0 |
| 54647 | 54649 | 54651 | 0 |
| 56635 | 56637 | 56639 | 0 |
| 57836 | 57838 | 57840 | 0 |

The last actual covered execution outcomes precede those restores (respectively
serials 38460, 43982, 48414, 51910, 54644, 56632 and 57833). Thus this original's
covered paths have no intervening compile capture, successful list replay,
selected batch, triangle entry or named rejection event. This is stronger than
5188's unchanged fragment counters for these *specific paths*. It does not
establish no uninstrumented operation/write, full cache contents, historical
Ravenwood behavior or an emulator defect. Fragment generations remain finite
and their old rearming rule remains unchanged.

No independent authored causal renderer RED was established. There is no root
fix, semantic reversion, postfix original or speculative alpha/depth/cache
change. 5164 Dolphin remains a different course; 5176's outer SIGTERM after
native0 with sender UNKNOWN remains a separate historical limit. The current
original's native and outer exits are 1 with null signals, not that SIGTERM.

## Closure and retained limits

The actual original closes after 119.847 seconds in the harness, with Stop
memory release acknowledged, no pinned memory, Chrome exit0/null signal,
server closed, temporary profile removed and the post-Stop control blocked
before evaluation. Cancel is null. Render/audio ACK fields are null, not an
invented independent acknowledgment. Seven browser scopes (six authored and
one original) have those cleanup receipts. Across the run there are 194 receipt
files representing 186 distinct native scopes, including eight explicitly
copied earlier receipts. All report no leak; 631 recorded target, supervisor,
launcher and Chrome PIDs are absent. The diagnostic RED and original terminal
are the two native exit1 scopes; all other distinct native scopes exit0 with
null signals. Admission 75 is separate and never ran an emulator. Sampled disk
minimum is 5,900,374,016 bytes, above 1.5 GB. Resource gates use at least 2,500 MiB
available RAM and nonblocking weighted emulator locks; no `/dev/shm` scratch.

No box was created: box ID/state/expiry/create/delete time/stop receipt are all
null. CI and Windows parity remain unverified. Evidence retains exact Git
publication patches, separate module identities/recovery pins, the selected
public screenshot, scalar correlations, failures and lifecycle receipts;
`result.json` is written last. Investigation stops with the qualified new
boundary and the black-terrain cause UNKNOWN.
