# SimGolf restore-to-save redraw boundary (5188)

The black Ravenwood terrain cause remains **UNKNOWN**. No wrong emulator
operation reproduced, no semantic change was made, and no new original was
launched. The retained order narrows the next causal boundary: the observed GL
draws precede each partial restore; the following full save has unchanged GL
primitive and fragment counters. A new flush ordinal does not identify a new
draw or the contents of the cache.

Evidence: `scratch/runs/simgolf-cache-restore-redraw-root-cause-20261213T5188/`.
This is Windows 98 emulator rendering compatibility work. Original inspection
used only retained, already-computed emulator metadata from 5176 and 5164.
EA assets remain local-only. There was no original pixel-buffer read, private
RAM/stack/opcode/disassembly inspection, raw vertex/index export, asset decoding,
game input, media fetch, license/configuration change, forced readback/flush,
Wine, WARP, performance run, Boat box, deployment or subworker. All frozen
paths and foreign work were preserved.

The retained 5176 Ravenwood sequence contains eight matching partial-restore /
full-save intervals. For example:

| Original observer serial | Operation | Triangles | Clipped | Generation / candidates |
| --- | --- | ---: | ---: | --- |
| 1500 | glFlush after actual draws | 4,120 | 600 | 3 / 43,506 |
| 1501, 1502 | additional glFlush calls | 4,120 | 600 | 3 / 43,506 |
| 1504 | partial restore, cache 4259856 to bitmap 4259848 | 4,120 | 600 | 3 / 43,506 |
| 1506 | full save, bitmap 4259848 to cache 4259856 | 4,120 | 600 | 3 / 43,506 |
| 1576 | full transfer to bitmap 4259847 | 4,120 | 600 | 3 / 43,506 |
| 1579 | window conversion | 4,120 | 600 | 3 / 43,506 |

All eight intervals have zero deltas in the exported triangle, aggregate clip,
cull and line metrics and in the current bank's candidates, rejection and
store counters, without a generation change between restore and save. These
are observations of covered paths, not proof of no other operation or write.
The existing observer records no public glClear call in this original; it does
not observe every internal clear or direct guest write. The resolved partial
copy and clipping geometry are unchanged from 5128/5176; they are not a newly
discovered defect.

Distinct GL bank generations contain 278,454, 278,454, 43,506, 22,984, 6,408,
then zero candidate/store events. Every recorded candidate in these banks
reaches a nonblack store: alpha, other and depth reject counts are zero.
Their store bounds contract from `(0,120)..(799,599)` through
`(0,360)..(271,599)`, `(0,440)..(271,599)`, `(113,520)..(270,599)`, then empty.
Triangles reach 4,355 and aggregate clipping reaches 720. Thus sampled
fragment rejection does not explain the declining submissions/coverage.
These are store events and bounds, never unique surviving-pixel censuses.

The observer rearms at a **host-logged glBegin following glFlush**. It does not
rearm at every list replay, copy or flush. Repeated flushes can preserve the
same bank. Later generation 6 remains empty; a latest-generation label cannot
attribute the cache's contents. The initial boundary retains 256 records and
reports 805 suppressed; ordinary rows report 357,247 suppressed and five copy
edges. Unretained operations and overwrite coverage remain UNKNOWN.

5164 Dolphin is reviewed separately in `retained-analysis.json`, with thirteen
retained stable restore-to-save intervals. Its colored public course and
different GL sequence are not a matched A/B, a historical black repair, or an
explanation of Ravenwood.

Source review followed bitmap selection/binding, viewport mapping, list capture
and replay, scissor target views, color-buffer selection/masks and the shared
fragment sampler. Bitmap GL borrows the selected DIB's bits. List compilation
intercepts before state observers; playback re-enters the encoder. Scissor can
reject before fragment generation, and the aggregate clipped metric combines
multiple transform/clip/project sites. Color clear uses a separate masked-store
path. Existing banks do not retain the actual per-primitive viewport/scissor,
list/state identity or precise rejection site. No unsupported alpha/depth,
cache or global-flush change follows from this review.

Six small independent authored public-API PE controls exercise initial GL,
full cache save, black clear, the same partial restore and full save, including
the list/state path relevant to this missing boundary:

| Authored operation around restore/save | Triangle delta | Clip delta | Candidate/store delta | Public green pixels |
| --- | ---: | ---: | ---: | ---: |
| No redraw | 0 | 0 | 0 | 412,160 |
| Compile-only list after restore | 0 | 0 | 0 | 412,160 |
| Execute translated, fully clipped list after restore | 0 | 2 | 0 | 412,160 |
| Execute list in viewport outside target after restore | 2 | 0 | 0 | 412,160 |
| Execute visible list after restore | 2 | 0 | 480,000 | 480,000 |
| Execute visible list before restore | 0 | 0 | 0 | 480,000 |

Deltas cover the partial restore to following full save. Every public canvas
pixel is checked against an independent literal rectangular oracle. All six
cases pass both default-off and observer-on, with identical whole-canvas hashes.
The before-restore case also proves identical interval deltas need not imply
identical saved output. This is diagnostic qualification, **not renderer RED**.
No additional generic bank or speculative semantic patch was introduced.

These twelve Node 24.22.1 native scopes each own one 512 MiB authored instance,
one nonblocking emulator lock and a finite native supervisor. Actual TID is 1;
no new TIDs 1..16 qualification is claimed because no engine/export changed.
Each PE load checks `checkLoadPeEntry(e.load_pe(n))`. LoadPE caller gate passes.
The retained canonical module is `c84661a8…a3626`, compiled from published
06d999b1; all 160 source hashes equal the tested current HEAD 2bd5441d and
working source. No fresh full build, browser/Worker qualification, reversion,
root-fix GREEN or postfix original is claimed. One initial read-only Git pin
check hit its default output-buffer limit before any emulator; increasing that
buffer completed the check. It was not a runtime or renderer failure.

The exact missing causal boundary is **actual public GL submission/list
execution and selected context/bitmap/viewport/scissor/color-write state at
primitive entry, together with the already-computed pre-raster rejection site
and operation order**. Existing aggregates cannot recover it retrospectively.
No new useful probe identifying a wrong original operation qualified here;
the original allowance remains unused. Stop with no root-fix claim.

All twelve native targets exit 0 with null signals and no recorded leaks;
recorded receiver/target PIDs are absent. No browser, endpoint, guest Stop or
render/audio ACK is applicable to these direct Node controls. Historical 5176
outer SIGTERM after native exit 0, sender UNKNOWN, remains separate from the
black-terrain observation and from historical startup faults. Box ID/state/
expiry/create/delete/stop receipt are all null. Evidence is sealed with
`result.json` last.
