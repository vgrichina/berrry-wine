# Arcanum terminal startup surface: actual descriptor and HRESULT

Evidence: `scratch/runs/arcanum-terminal-surface-failure-20261205T223657/`.
Guest binary reads and disassembly here serve Windows 98 emulator API
compatibility, so the original game can run. No allocation-policy fix is
proved or made.

The single original boot uses the actual current source module
`5b27e60536bc39de27a843a71e5413e60d30881bb41300dd816978d3197b69e7`,
compiled on main at `1179e28d0` plus retained `source.patch`. Compiler input
hashes, the module, actual Node 24 argv, and all 37 original media hashes are
retained. Host/runner, compiler inputs and media match again after closure.
Memory is fixed at 512 MiB. Registry `bigMemory` admission takes weighted
flock slots 2 and 3, with 180-second admission and 600-second native runtime
bounds. No snapshot load, fingerprint override, WARP, new media/snapshot
copy, workers, Wine or bench box is involved.

Existing opt-in production tracing is sufficient: filtered `--trace-api`,
`--trace-api-mem=IDirectDraw_CreateSurface:1:124`, `--trace-dx`, and bounded
ordered ValueProbe observations. No tracing or emulator source was changed.
A tiny authored PE first validates real guest x86 COM slot 6, descriptor
copying, raw EAX at API exit and the negative-HRESULT branch: 68 explicit
video-memory 800x600 RGB565 surfaces succeed, the next fails with
`0x8876017c`, and the failure branch sees that same value. It quits normally,
with native zero and both EOFs. This is a measurement-path fixture, not a
claim that video exhaustion reproduces the original's system-memory cause.
`setup.cjs` regenerates it from the Git-backed kernel32 fixture generator.
The maintained controller validates atomic sequential nonce requests and
rejects six total guest steps before transport; every request admits at most
five. Neither fixture nor original injects input (zero unmatched edges).
The production API-exit regression and 51 ordered ValueProbe checks pass.

The actual terminal call is API **275195**, during ACK **15670→15675**:

| Field | Observed value |
| --- | --- |
| COM receiver | `0x08222000` |
| Descriptor address / size | `0x074ffca4` / **124** |
| `dwFlags` | **7**, CAPS, HEIGHT, WIDTH |
| Width × height | **800 × 600** |
| Caps | **0x840**, OFFSCREENPLAIN and SYSTEMMEMORY |
| Extended caps | all zero |
| Pitch / pixel format / caller storage | zero; corresponding validity flags absent |
| Output pointer address | `0x0262fd54` |
| Guest return address | **0x005193d2** |
| Returned EAX / HRESULT | **0x8876017c**, implementation's DDERR_OUTOFVIDEOMEMORY |

All 124 descriptor bytes are retained in `analysis.json` and the compact
`terminal-excerpt.txt`. The descriptor does **not** explicitly say 16 bpp.
The default-format production path and observed aligned heap need of
**960,072 bytes** imply 1,600-byte pitch, 960,000 pixel bytes and a
960,064-byte storage payload. The same call logs a refused 1 MiB sparse
commit and final heap exhaustion at guest block `0x5193b6`.

Ordered synchronous main-instance probes record 46 tuples, none suppressed.
The last four establish the immediate causal guest branch:

1. `0x5193d2`: EAX **0x8876017c**, wrapper caller **0x514644**.
2. `0x5193d6`: the negative-HRESULT branch, with the same EAX and caller.
3. `0x5193dc`: error reporter returned; EAX zero, same wrapper caller.
4. `0x514644`: surface wrapper returned **false** (EAX zero).

Disassembly makes the next local consequence explicit. Descriptor flags 7
select the wrapper path that copies the caller's caps unchanged. With caps
0x840 the caller has no VIDEOMEMORY bit, so the failed boolean test at
`0x514647` reaches the no-video-retry branch `0x5146b6`, logs/frees the
surface owner and returns error **5** at `0x5146cc`. This continuation is a
static deduction from the observed result and caps, not another sampled
probe. No return address above `0x514560`, or its caller's error test, was
captured. The complete higher call chain into shutdown remains unobserved;
subsequent ExitProcess alone does not establish it.

The game later calls `ExitProcess(0)` at batch **15686**, with reported runtime
127.365 seconds, native zero and both EOFs. Its final five-step request,
after ACK 15685, closes without an ACK and remains **UNKNOWN**. No ordinary
quit, resend, stale endpoint contact or second original follows. All tracked
processes/watchers close and slots release; the minimum sampled free disk is
1,529,212,928 bytes, above the owner's 1.5 GB decimal floor. No new screenshot
is retained because the guest exited before the planned capture.

This explicit SYSTEMMEMORY request follows `dx_surface_storage_alloc`'s heap
path. The observed refusal is therefore not evidence that an unlocated
surface needed the existing offscreen video-to-system fallback. Published
`049e2a5ab` changes owned GDI bitmap storage; it is present in this module and
does not prevent this DirectDraw failure. The predecessor's 136 successful
retired-arena reuses still stand. Neither aggregate free bytes nor this
terminal failure proves that one sufficiently large reusable affine block
exists. No blanket arena release, memory expansion or speculative HRESULT
change is justified. No source fix, menu, gameplay, Windows parity, canonical
capture or performance result is claimed.

Earlier authored setup syntax failure, an incorrect test filename, and a
postflight comparison initially mixing normalized compiler text with raw
source bytes are retained. The corrected setup, actual maintained test and
same-boundary source comparison pass before publication. None launched an
extra original. Box ID/state/expiry/create/delete/stop receipt are null.
