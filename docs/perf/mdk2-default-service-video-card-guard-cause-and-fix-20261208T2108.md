# MDK2 default-service video-card guard: accounted CPU-policy blocker

Evidence: `scratch/runs/mdk2-default-service-video-card-guard-cause-and-fix-20261208T2108/`.
No production change is warranted by this investigation. CPU/FPS remain **null**.
The named terminal2104 failure is caused by the original game's slow-frame
predicate rejecting the emulator's documented abstract CPU service rate.
It is not evidence that the video card, media, QPC units or GL completion failed.
The precise blocker is **MDK2-DEFAULT-SERVICE-CPU-POLICY-GUARD-2108**;
**MDK2-CURRENT-DEFAULT-SERVICE-FRAME-GUARD-2104** remains its literal observed
startup failure. No new readiness or gameplay verdict is claimed.

This guest disassembly/API/input inspection is solely Windows 98 emulator
compatibility and performance engineering. No Wine/native expectation was used.
No hardware response, guest instruction, capability, clock rate, batch clock,
startup configuration or guard was changed. A real Windows reference is not
needed to explain this run's arithmetic; reference-based CPU calibration would
be separate owner-directed work.

## Identity and scope

Strict SSH resolves actual published main to
`eb3d51490de23363c4c011b5c27cfff52c3d3d96`. A newly generated Git-object inventory
pins 6,171 source/compiler/font entries, without copying a checkout or using
foreign runtime WIP. Runtime reads, including source descriptors, use the
published immutable loader. A fresh locked compile of the 155 WAT inputs yields
canonical SHA256 `065bad1a3c00863aa1ee71a61572cab5eeca871f16863343092e2720b5f358f6`.
Both diagnostic processes actually compile snapshot-enabled twin
`1952fc87831dab3efb7976194c98c3e9f3cd95de1c2b632c5ed829907ece81bb`.
Node is `/usr/bin/node`, v20.20.2, SHA256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`.
The 29 media/config/manifest hashes match terminal2104, including main EXE
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`.
This task's rehash was **after** the diagnostics, not a claimed pre-run media
rehash or complete authentication of the historical installation.

Both original diagnostics boot directly with the registered media: 512 MiB,
640×480, entropy42, cooperative threads, 100000-block budgets, default software
GL, default Flip pacing, live-present/repaint1 from startup, pinned calendar/UTC,
and unchanged default service5000. No historical or terminal2104 save/module
was loaded, copied, reminted or adopted. The existing terminal2104 full512,
2×4442 globals, all19 HOST parts and +40 proofs were read as prior evidence;
this cause investigation does not claim another restore acceptance. No fix means
there is no candidate module/world qualification requiring those gates.

The first bounded trace captured the frame sequence, then its driver incorrectly
requested `input-state` without `--trace-input-dispatch`. It is a **failed scope**:
no Quit ACK, orderly SIGTERM requested, guest host exit0/supervised driver exit1,
both EOF/gzip/fsync joined,
no leak. It was never contacted again. `runtime-close.json` preserves the failure.
A separate fresh trace2 enabled the required observation and completed normal
CLI Quit, native exit0/no signal, both EOF/gzip/fsync and custody cleanup. Its
PNG was personally reviewed: fatal modal over the Interplay logo. No dismissal,
menu, tutorial, encounter or Kurt-world progress was attempted.

## What the original measures

The byte-pinned original calls QPC helper `0x452450` at `0x4012f0` and saves
its low DWORD at `[esp+0x10]`. This is a whole main-loop frame measurement,
not an isolated GPU benchmark. It includes game/Lua/update/resource work and
any sibling service admitted before the end. `0x40215e` calls `0x452610`, whose
resolved GL pointer is `glPopMatrix` (the loader stores the lookup of original
string `0x4b2fa4` at `0x459165` in slot `0x5c5ab8`). `0x402195` reads QPC before presentation;
`0x40219c` calls `0x4525a0`, whose resolved pointer is `SwapBuffers`;
`0x4021a1` reads QPC again. The helper uses IAT `0x48c050`.

The original converts the unsigned low-DWORD difference (with its explicit
wrap branch), divides by QPF through helper `0x4523f0` / IAT `0x48c03c`, and
multiplies by original double1000 at `0x48c1f8`. `0x402241` stores the resulting
float in `[0x4b6598]`. After another QPC update, nonzero mode `[0x4b63c0]` and
an ordered duration **greater than300** increment `[0x4b6578]`; `test ah,0x41`
bypasses the increment for less/equal/unordered. The nonfailure path resets
the count. More than10 selects localized string `0x2bc`, calls error helper
`0x4522e0` at `0x40229b`, and leaves saved caller **0x4022a0**. The unchanged
terminal2104 values remain literal: **476 ms >300; mode3; count11;
caller0x4022a0; QPF1000000**.

Trace2 uses existing value-probe sites plus bounded read-only native host
observers. The API trace selects the existing host clock path while active;
there is no rate/scheduler/time write. Probe return observations occur one
retired block after each QPC handler. All33 actual 64-bit QPC outputs equal
`floor((observed ledger blocks −1) ×1000 /5000) ×1000` exactly. They require
no per-call interpolation or inferred batch time. The frame's start and end
low-DWORD arithmetic reproduces every stored duration, including genuine
counter-low wrap on the large second frame.

| Frame | Main blocks | Sibling blocks | Whole frame ms | Swap ms |
| --- | ---: | ---: | ---: | ---: |
| 1 | 2342 | 0 | 469 | 1 |
| 2 | 4641598 | 10072237 | 2942767 | 1 |
| 3 | 2385 | 0 | 477 | 1 |
| 4 | 2385 | 0 | 477 | 1 |
| 5 | 133975 | 12 | 26797 | 1 |
| 6 | 2382 | 0 | 477 | 2 |
| 7 | 2382 | 0 | 476 | 1 |
| 8 | 2381 | 0 | 477 | 2 |
| 9 | 2380 | 0 | 476 | 1 |
| 10 | 133903 | 6 | 26782 | 1 |
| 11 | 2378 | 0 | 476 | 2 |

On frame11, QPC start **5899088000**, pre-Swap **5899562000**, end
**5899564000** yield **474 ms before Swap +2 ms Swap =476 ms total**.
The corresponding ledger increases **29495443→29497821**, exactly2378 blocks.
Sibling blocks stay18450034. The original stored float is476; count10 at the
pre-comparison probe becomes11 on the original branch into the fatal modal.
The warning does not identify a failed GL API.

## Accounting and rendering contracts

At **all87** observed boundaries, the shared retired-block ledger equals the
sum of both raw native instances' `get_blocks_now`, and each raw counter is
monotonic. Idle/paused milliseconds are **zero throughout**, including frames
with sibling service. No uint32-wrap charge, duplicate nested-reader charge,
clock-spin park or idle/vblank/Sleep double charge explains this failure.
SleepEx(10,TRUE) polling and sibling SleepEx(0,TRUE) are visible in the startup
trace; their scheduler service is not an additional elapsed-time charge.
The final frame needs no sibling effect at all to fail.

Published `lib/batch-clock.js:createServiceClock` specifies
`floor(totalRetiredBlocks ×1000 /blocksPerSecond)+idleMs`. Its instance/import
facades bank progress; native `src/13-exports.wat:$svc_flush_self` shares one
`svc_last` baseline with WAT clock reads. `$blocks_now` includes enclosing run
progress during nested calls. The CLI idle advance requires a no-work pass and
blocked frames. These contracts conserve this run's observed work, rather than
promising a historically calibrated Pentium or GPU throughput.

Trace2 observes **11 completed native software `_present` calls**, each after
native framebuffer readback, pixel conversion and its synchronous presenter
callback. All11 presenter `_show` calls install an owned640×480 GL layer; their
actual PRESENT sequences are10,33,40,47,54,61,68,75,82,89,96. Each corresponding
software/presenter completion precedes that frame's ending QPC. The final Swap
is2 guest ms, not476. This is completion evidence for this short startup path,
not a logical-FPS denominator, physical-display FPS or compositor-wide GL
conformance. There is no `glFinish` call at `0x452610`; an early working
assumption was corrected by resolving the original loader's string. The raw
observer field named `finishThunk` is retained literally; it holds the
`glPopMatrix` pointer and does not establish a finish operation. Terminal2104's **zero** publications during modal401..441 remain
unchanged; that later window is distinct from startup's eleven publications.

Microsoft specifies [QPC as a counter value in counts](https://learn.microsoft.com/en-us/windows/win32/api/profileapi/nf-profileapi-queryperformancecounter)
and [QPF as a fixed frequency in counts per second](https://learn.microsoft.com/en-us/windows/win32/api/profileapi/nf-profileapi-queryperformancefrequency).
The documented conversion explains these outputs without prescribing a guest
CPU speed. [glPopMatrix operates on the matrix stack](https://learn.microsoft.com/en-us/windows/win32/opengl/glpopmatrix);
[SwapBuffers exchanges a window's front/back buffers](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-swapbuffers).
These contracts do not guarantee a frame under300ms. Documentation is used for
API semantics, not an invented Windows98 native timing reference.

## Independent controls and disposition

`fixture.cjs` generates an app-independent PE using only public QPF, QPC, Sleep
and ExitProcess imports. A2400-iteration x86 loop returns frequency1000000,
start1, end480000, duration**479.999 ms**. Sleep(17) gives subsequent QPC498000,
with exactly17 idle ms and2407 total retired blocks. Budgets10000 and113 give
**identical** outputs, final ledger and success results. Both exit naturally0.
This is the semantic negative: an ordinary workload with no GL or MDK2 code
exceeds300ms while honoring the selected CPU policy. The initial1µs monotonic
QPC adjustment is literal and not hidden or used to explain476ms.

`controls.cjs` runs the fresh canonical module with the published clock code:
a nested1000+7-block run conserves1007 blocks/201ms; adding a second instance's
1378 blocks gives2385 blocks/477ms. One thousand clock/register diagnostics add
zero blocks/time; explicit17ms idle adds17ms once without changing2385 blocks.
The nested minimum remains11 after entry10; no reversed-counter wrap occurs.
`accounting-check.json` asserts all ledger sums, all33 QPC equations, all11
original stored durations and the completed-present ordering.

No causally supported generic defect was reproduced. Increasing the rate,
substituting batch time or exempting MDK2 would hide this policy limitation.
A faster uncalibrated value is not a fix. No media failure is established.
A responsive current-default world and quiet CPU/FPS measurement remain blocked;
the Tier A preparation's null CPU/FPS values remain truthful. The capture-only
runtime/media box exception is still **PENDING**. No heavy capture, WARP,
benchmark, box, transfer, worker, public deployment or foreign-source adoption
occurred. Box ID/state/expiry/create/stop/receipt are all null.

Only this note and the MDK2 index entry are committed. The fresh compiler,
public-API fixture, nested-reader controls and offline accounting checks passed;
no full shared-WIP build or production-fix acceptance is claimed. Strict SSH
publication receipts, custody/slot release, source read audit, recovery recipe
and owned-file patches are retained in the run; `result.json` is written last.
