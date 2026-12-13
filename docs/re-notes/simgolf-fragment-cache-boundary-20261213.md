# SimGolf computed fragment / cache boundary — 2026-12-13 (4804)

**Black Cinnabar Pines remains unresolved.** The one authorized diagnostic
instead displayed terrain. No emulator rendering repair, matched bad-branch
acceptance, second original, or tee placement is claimed. Published `65d2407fe`
adds default-off diagnostics and a literal authored regression; it preserves
`6a19412c`'s borrowed-color/private-depth display-fallback exclusion.

Evidence is ignored run `scratch/runs/simgolf-fragment-cache-boundary-20261213T4804/`.
Context: [4788 raster boundary](simgolf-original-raster-boundary-20261213.md),
[4772 bitmap control](simgolf-bitmap-software-path-control-20261213.md), and
[SimGolf local-only restrictions](simgolf-demo.md). This is Win98 emulator
compatibility work. No original disassembly, private RAM/buffer inspection,
asset decoding, guest patching, save import, install, or external game network
was used. Original assets/generated state stayed in run VFS/temp.

## What the actual diagnostic established

The module was compiled canonically from all **160 published Git inputs** at
`65d2407fe38fb6575065eb15ed833c499d95e136`, SHA-256
`67dfae19cc5acfa57dc8dfd96045258d25d937e3679248aa7609a017f535d8fe`.
All 1,763 local media files plus manifest and served runtime/observed-worker
hashes were checked. Registered defaults, `defaultViewport:null`, 512 MiB,
normal worker/deadline clock/audio/backend and run VFS were retained; no
forced flush/readback, GPS/backend/optimizer switch or inflated resource setting.
Audio was running at the late sample. One Enter dismissed an independently
viewed welcome; zero mouse/placement clicks. `after-3.png` shows terrain;
an offline 60×60 grass-region census has 3,600 nonblack / 3,512 green-dominant
pixels. This is diagnostic visibility, not reproduction of 4788's black result.

`boundary-summary.json` retains exact worker records and host metadata:

| Boundary | Actual evidence |
| --- | --- |
| Initial computed fragment stores | 232,390 stores, 232,206 nonblack, RGB555 / pitch 1,600, target bits `472784896`; full-size transfer to cache bitmap `4259856` |
| Late GL generation 23 / flush ordinal 44 | 22,984 stores and nonblack values, hash `1128767609`, target bitmap `4259848`, same bits; bbox x=0..271, y=440..599; alpha/pre-depth/depth rejection counts zero |
| Cache restore | `StretchBlt` bitmap `4259856` / bits `473993216` → `4259848` / bits `472784896`; SRCCOPY, full clipped 800×600, 960,000 copied bytes, success |
| Presentation bitmap | `StretchBlt` `4259848` → `4259847` / bits `471822336`; same full bounds, byte count and success |
| Final normal window conversion | `BitBlt` HDC `3211271`, selected bitmap `4259847` → window HDC `3211265`, HWND `65537`, surface `6356993` / bits `469762048`; 480,000 computed 32-bit stores, 148,026 nonblack, hash `1951262895`, full 800×600, success |
| Host publication | Same surface `6356993`, bits `469762048`, bpp32, uploaded, version283 / writeSeq5255 / flushCount281, no DX layer; source presentation version282 / writeSeq5254 |

The selected source, computed conversion values, clipped bounds and normal
publication identity therefore agree in this **visible** late sample. Fast
copies report their existing clipped rectangle/byte count, not a fabricated
scalar-store count. The configured [300,300,360,360] region is black above the
visible terrain: its final 3,600 stores / zero nonblack is not evidence that the
whole course is black.

## Remaining boundary and limits

The missing evidence is the **matched black branch's terrain generation versus
cache contents at the full-image restore**. The late GL generation is not a
cache-content generation: a subsequent `4259856 → 4259848` restore overwrites
the target before UI and final publication. No original buffer was read to
infer what that cached image contains. These records cannot prove that the
22,984 most recent colored GL writes survive that restore, or decide whether
the historical black branch had missing colored terrain writes, an old/black
cache, or a later overwrite. Changing otherwise passing copy/clip semantics
would be unjustified. There is no authored emulator RED/rootfix/reversion claim.

The observer uses one 42-scalar bank, a 2^24 store bound (candidate sampling stops at the next span boundary), and the latest
256 changed records; it arms at successful WGL binding and resets the GL bank on
the next `glBegin` after a flush. Generation and flush ordinal are observer
labels, not game frame IDs. No startup family quota suppresses later calls,
but numerous `SelectObject` records can still evict earlier GL records. The
retained snapshots do contain the late restore/publication chain. Observing can
alter scheduling; this visible run is not an observer-free A/B. Host versions
were sampled asynchronously after the worker records. Alpha/pre-depth counters
are overlapping rejection stages, not additive categories. Bulk-copy content
hashes and per-pixel attribution through those copies remain unobserved.

## Qualification and closure

The compact authored public-API RGB555 triangle/cache-chain test independently
expects 240,000 literal green stores and the same selected-source identities,
three 960,000-byte transfers and final 480,000 / 240,000 nonblack conversion.
It checks a 10,000-pixel region, packed hash, default-off unchanged output and
explicit disabling. Separate literal `GL_NEVER` alpha/depth controls each
reject 240,000 candidates with zero color stores. The wrapper control checks
argument/receiver/return forwarding, disarmed no-op and finite late-ring/close.
The real browser/controller control additionally verifies four green cells,
3,600 green region stores, GDI-only blue and a released trusted click.

Node24 locked full build and 11 focused checks pass: new provenance test,
bitmap fallback composition, native bitmap boundary, OpenGL bitmap, software
raster, GDI composition, pixel clipping, terminal Stop, Stop fanout, checked
LoadPE tests and `tools/check-load-pe-callers.js`. The shared full build included
the other owner's pending WindowRect import. An initial authored browser scope
correctly terminated on its mismatch with the older pinned runtime; it was
closed, retained, and corrected by compiling published Git inputs in memory.
No shared source was reverted or copied. The qualified authored browser and
original used the exact published module above. Earlier finite fixture/probe
harness mistakes and their failed logs are retained; none was an original run
or an emulator root-cause RED.

Three browser scopes are closed: first authored mismatch exit1, corrected
authored exit0, original exit0. All **106 recorded runtime PID observations**
are absent; Stop released memory, controller/native inherited stdout+stderr
reached EOF, Chrome exited0 with both EOF, local servers closed and temp dirs
were removed. No primary signal/deadline/disk cancellation or native leak.
Separate native-descriptor EOF and individual render/audio ACKs were not
sampled (null); memory release was observed. The final scalar observer snapshot
is retained before Stop; activity between that snapshot and Stop is unobserved.
No Boat box was created. Git strict pull/push succeeded; CI is unverified
because GitHub CLI authentication is unavailable. Final seal/result is written
last after auxiliary-watcher closure and the note publication.
