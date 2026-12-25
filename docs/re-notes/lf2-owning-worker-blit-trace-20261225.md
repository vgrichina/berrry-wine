# LF2 owning-Worker observation and floor-fill diagnosis, 2026-12-25

**Partial result; no rendering repair or new whole-game acceptance.** The complete
real browser/Worker observation fixture passed. One fresh stock LF2 diagnostic
then captured actual paired blits and pixels from the owning Worker and reproduced
the navy areas. Returning the large observation through the control channel
exceeded its unchanged 1 MiB line limit; completion became UNKNOWN and that scope
was canceled and permanently closed. Its observation had already been saved.
No ordinary Quit, independent full retirement census or actual `client.finish()`
acceptance was earned for the game in this task. No emulator API defect was
proved, no maintained source was changed, and no second game was eligible.

The [earlier Stage and finish PASS](lf2-stage-and-finish-20261225.md) remains valid.
The [earlier failed target-discovery investigation](lf2-visible-sprite-repair-20261225.md)
and its failed endpoint remain preserved and closed. Neither gained rendering
acceptance retroactively.

Evidence is ignored local material under
`scratch/runs/P2-lf2-owning-worker-blit-trace-20261225/` (abbreviated `D` below).
This work implements Windows 98 emulator compatibility. Guest-state tracing and
stock-binary inspection concern the emulated game, not real-user input or real
systems. No game code, memory, media, encoded `.dat`, renderer output or controls
were patched; DirectDraw RGB color keys here are transparency values.

## Qualified observer

The new caller uses the established **prelaunch CDP `workerSessions` attachment**
and current MDK2 caller's actual exported `get_current_thread_id()` /
`get_image_base()` selector: tid 1, image `0x400000`. It does not use browser
`Target.getTargets` discovery or a delayed page observer. Published
`guest-rpc.js` selects local `dx_trace`; asynchronous page forwarding cannot supply
synchronous before-operation pixel evidence.

`D/owning-observer.cjs` places a conditional, non-stopping debugger logpoint at an
existing published `dxTraceLocal` import statement, after checking exact source
bytes. The original source and import execute unchanged, exactly once. Read-only
surface/rectangle/flag/source and destination-before samples are paired with
reads at the next existing trace boundary, before that next operation executes.
Surface identity and pending state are checked. Mirrored/effect copies are
recorded as metadata but are not accepted as qualified pixel mappings. Stored
format values plus the published format-to-mask implementation establish mask
authority; this is not a captured guest `GetPixelFormat` response.

The final **complete actual-flow fixture** is `D/qualification3/fixture/`:

- Authored tiny Wasm in a real browser Worker, using actual published RPC and
  immutable exported identity; synthetic state is explicitly labeled.
- A legitimate source-less fill followed by keyed copy. The full 512 MiB memory
  comparison permits only the four fixture destination words to change.
- Source `[0,4660,0,22136]`, filled destination `[17,34,51,68]`, keyed result
  `[17,4660,51,22136]`; delayed page forwarding sees only the later state.
- Exactly three original forwarded RPC calls, including the actual nullable
  present tuple; 500 ms held page forwarding does not provide before evidence.
- Ten negative controls reject missing/wrong identity, missing/wrong pairs,
  missing real copy source/destination, asynchronous-page false acceptance and
  unsupported mirror mapping. Observer removal, Worker retirement and actual
  maintained-client finish/normal Chrome exit are included.
- Independent closure: 36 recorded PIDs absent, nine native joins exit 0 without
  leaks/poll errors, nine complete gzip streams with raw references, EOF, finish
  and fsync, five locks free and task TMP/FIFO gone. Complete 53-caller entry
  namespace was frozen; preflight controls perform no actual evidence writes,
  and genuine EEXIST is fatal.

`D/worker-fixture-qualified.json` binds the helper/browser/proof/closure hashes.
Observer SHA-256 is
`06bf76e074dece33159483de86ae0f129bb34fe1a7434bc38142589461c402ad`.
The initial `D/fixture/` passed only a narrower copy flow; the next
`D/qualification2/fixture/` failed an oracle that omitted RPC's actual sixth null
argument and was canceled. Both were closed with retained evidence. ROOT
explicitly authorized the fresh corrected qualification; no failed scope was
retried. Only the third fixture earns complete-flow acceptance.

## Actual game and saved pixel evidence

Published source was pinned to `03f0e36eb496035256ec63e247281264f5a1ceb9`:
7,813 source entries, all 176 actual compiler inputs equivalent, all 128 Web
JavaScript/query/CJS MIME and globals checks, all 524 stock media files, and
canonical module SHA-256
`99d5d191074b377976ec1ba769092697621a7c2cfb8ae51b4998af374495f804`.
Dirty physical build and all 17 foreign WIP files were excluded and unchanged.
The actual post-run audit checks 420 HTTP deliveries, 93 published source reads,
52 frozen caller files, media and the instantiated module. No source snapshot or
media copy was made; recovery uses Git and retained module provenance.

The sole diagnostic entered stock Easy Stage 1 with Henry/P3 and three Team 1
CPUs, then observed an ordinary F1 resume/pause window. Full 1280×900 screenshots
`16-forest-paused.png` and `17-owning-window-paused.png` reproduce the navy areas.
Original audio signal and balanced guest input were observed; passive telemetry
has 518 rows, including 28 positive audio samples, without an aural quality
judgment or a new Stage 1-2 claim.

`D/owning-observation.json` is a complete 4,033,753-byte saved artifact:
512 paired rows, eight source/before/after pixel sets, zero recorder errors,
no pending operation and successful observer removal. Its immutable actual
Worker identity is tid 1/image `0x400000`. All eight source RGB sample sets
uniquely match unchanged uncompressed stock BMP pixels under `bg/sys/lf/`:

| Surface | Stock BMP | Size | Copy flags | Compared pixels |
| --- | --- | --- | --- | --- |
| 364 | forests.bmp | 800×70 | `0x01000000` | 900 grid |
| 365 | forestm1.bmp | 800×104 | `0x01008000` | 1,068 grid |
| 367 | forestm3.bmp | 284×84 | `0x01008000` | 969 grid |
| 369 | forestt.bmp | 253×162 | `0x01008000` | 888 grid |
| 371 | land1.bmp | 175×74 | `0x01000000` | 12,950 complete |
| 372 | land2.bmp | 225×89 | `0x01000000` | 810 grid |
| 373 | land4.bmp | 206×106 | `0x01000000` | 858 grid |
| 327 | s.bmp | 37×9 | `0x01008000` | 333 complete |

Every compared pixel matches the expected unkeyed copy or source-key-zero
preservation: **zero differences across all eight sets**. These surfaces and the
794×550 back surface (slot 2, pitch 3176) have stored 32 bpp/format 6; published
format mapping gives RGB masks `00ff0000/0000ff00/000000ff`, alpha 0. Source key
range is zero with presence recorded, and no destination key. These results do
not qualify unobserved pixels or mirrored character sprites.

The navy areas narrow to the **uncovered floor fill**, not a demonstrated failed
sampled grass copy. Actual fill row 33 targets slot 2 rectangle
`[0,356,794,528]` with flags `0x01000400` (WAIT | COLORFILL). Every destination-before
pixel in the complete first land1 rectangle is `0x00001262`, RGB `(0,18,98)`.
The four captured grass-copy rectangles contain no navy screenshot pixels.

`D/pixel-analysis-v2.json` maps the full screenshot using actual primary-copy row
206: source `[0,0,794,550]`, destination `[23,43,817,591]`, primary slot 1,
1280×872, pitch 5120, format 6. All **66,143 navy pixels** in screenshot 16 map
inside the fill rectangle and outside those four grass rectangles; none map
outside the fill. This is static-background correlation across observation
windows, not an assertion that the earlier screenshot is the exact sampled
frame. The first guessed-origin analysis is preserved but excluded.

`0x1262` also equals RGB565 packing of `(16,79,16)`, the observed grass green.
That is a specific **format mismatch hypothesis**, not a proven API defect.
The observer did not retain the actual fill DDBLTFX color payload or executed
SetDisplayMode/CreateSurface/GetPixelFormat/GetDisplayMode intent/history.
Aligned stock helper `0x42f510` copies its fifth caller argument to DDBLTFX+80
and calls Blt with `0x01000400`; this establishes the handoff, not this run's
argument or expected format. Static unexecuted mode branches do not substitute
for runtime evidence. A future repair must first establish that contract; a
reference, if required, must come from the owner's real Windows VM.

## Failed control reply, closure and remaining work

After saving/removing the observer, the caller returned the full object. Its
actual retained framed line is **1,273,415 bytes** (excluding its newline), above the unchanged **1,048,576-byte**
control stdout line bound (`D/control-reply-size-audit.json`; preliminary
recomposed counts used different request IDs). The queue reported completion UNKNOWN and canceled
with SIGTERM then SIGKILL at 02:28:20Z. No endpoint was contacted afterward.
No final scalar, ordinary Quit, complete independent capability census or
actual game `client.finish()` is accepted. `scope-closure.json` proves physical
cleanup only: 168 recorded PIDs absent, nine native receipts without leaks or
poll errors, nine complete decoded gzip streams, five locks free and TMP/FIFO
gone. SIGKILL means the two queue pipes lack a historical producer raw-hash exit
receipt; their decoded hashes do not replace that missing proof. Seven other
streams retain independent raw references. Passive raw SHA-256 is
`58b856970ec5f97229ad5a48849a3627c5e35ae14a9da66b4bd99ec07f946017`.

The scope kept minimum free disk 6,499,495,936 bytes and available RAM
2,838,626,304 bytes; combined Chrome/TMP usage peaked at 33,193,984 bytes.
Quality, clock, window, full pixels/audio, guards, lease/identity/deadline and
native slot bounds were unchanged. No forced GC, perf recording or bench box.
Box id/state/expiry/stop receipt are all null.

`D/next-caller-offline/` contains a **prepared, offline-only** file-receipt return
candidate: it preserves the entire saved artifact and returns a 492-byte
path/size/SHA/count acknowledgment. Six controls using the actual retained
observation pass, including original oversized-reply rejection under the same
limit and invalid-observation failures. It has not been qualified as a complete
new browser/controller/consumer namespace. ROOT prepared a related independent
candidate; neither earns another guest or a rendering fix. A future fresh task
must qualify the complete bounded producer/consumer flow and capture actual
mode/format/fill intent before changing an API.

Only this report and its game-note link are published. No API repair, maintained
code test or physical locked FULL build is claimed: no maintained code changed.
Complete synthetic qualification, offline actual-pixel/source audits and bounded
reply controls are retained in the run. `RECOVERY.md` and `result.json` record
final recovery/publication/cleanup status; result is written last.
