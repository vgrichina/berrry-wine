# Ordinary DirectDraw flip-chain pixels, 2026-12-04

This is original-game rendering compatibility inside the Windows 98 emulator.
One authored public x86 COM setup; no game, browser, download, performance run,
worker, or Boat box. No production defect was observed or production code changed.

## Existing coverage inspected first

- `test-directdraw-backbuffer-desc.js` and `test-directdraw-surface-caps.js`
  cover allocation, descriptors, attachments and locks through handler wrappers,
  with seeded vtables. Neither flips and checks complete presented frames.
- `test-wat-gdi-directdraw-surface.js` checks real native/GDI cache pixels, but
  injects surface records and changes their DIB pointer directly, sampling pixels.
- `test-dx-flip-lazy-flush.js` checks the production adapter's current-front
  refresh with synthetic records; it does not execute public COM Flip.
- `test-ddraw-complex-surface-release.js` checks chain rotation and role caps
  through wrappers and injected first-pixel markers. `test-flip-vsync.js`
  covers pacing, busy locks and pointer identities, rather than full-frame output.
- `test-directdraw-surface47-abi-candidate.js` creates an ordinary public chain
  and releases it, without flipping. `test-directdraw-retained-primary.js`
  checks retained primary writes with synthetic records and one presented pixel.
- `test/helpers/synchronous-flip-producer.js` checks production publication and
  composition, but manufactures its chain with extra WAT and tiny marker pixels.

These do not collectively execute the requested public chain with two complete
literal frame oracles, so a single focused fixture was added.

## Added contract

`node test/test-directdraw-flip-chain-pixels.js [module.wasm]` uses the shipped
complete compiled module and the existing `render-helper` production host adapter
and real `Win98Renderer`. No WAT transform, private surface injection, mock pixel
renderer, or alternate decoder. `calc.exe` supplies only loader initialization;
its entry point is not run. The ordinary catalog thunk bootstrap selects factory
and window APIs temporarily and restores the original selector. Every call then
executes authored x86 PUSH/CALL instructions, with bounded return and stdcall
stack checks; COM slots additionally check the published thunk method identity.

A public STATIC top-level window receives EXCLUSIVE|FULLSCREEN cooperative mode
and SetDisplayMode(640,480,32,0,0), an ordinary advertised mode. CreateSurface
requests PRIMARY|FLIP|COMPLEX and one backbuffer, with no supplied storage,
pitch, dimensions or format. GetAttachedSurface obtains the backbuffer publicly.
Lock verifies 640x480, pitch 2560 and depth 32. Two distinct asymmetric 4x3 literal
BGRX tiles repeat across the full display; independently written literal RGBA
tiles specify the complete expected presentation. All 307,200 pixels per frame
are checked, including the second frame which differs everywhere from the first.
No expected output is calculated using the production decoder or flip algorithm.

After each public Flip(WAIT), the test finds the production DirectDraw
presentation attached to the cooperative HWND, verifies the renderer owns that
canvas, invokes its ordinary lazy canonical flush, and compares all 1,228,800
RGBA bytes. This observes the actual adapter payload immediately after Flip,
before subsequent primary Lock/Unlock can present again. Default flip pacing
remains enabled; the normal host get_ticks seam advances 100 guest milliseconds
before subsequent locks. No timing or physical-display assertion is made.

Public re-locks check complete native bytes and backing pointers: after the first
flip the front holds frame one and the back holds the original front bytes;
after the second the front holds frame two and the back still holds frame one.
Repeated GetAttachedSurface returns the same public COM view; vtables and public
role caps stay fixed while storage rotates. The adapter cache is reused. Caller
references, surfaces, mode, DirectDraw and window are released/restored normally.
36 public x86 calls total. Reference-count return values are not the pixel oracle.

## Validation and limits

Focused regression PASS; locked full build PASS. Evidence is in
`scratch/runs/20261204-directdraw-flip-chain-pixels/`, with result.json written
last, tested module, logs, exact Git base, relevant foreign working diff and owned
new-file patch. An initial run passed frame one's presentation/pixel checks then
failed an authored reference-count assertion (the Surface7 auxiliary COM view
has its own count); that assertion was removed and a fresh process passed both
frames. No emulator defect was inferred from that fixture error.

This proves one ordinary CPU DirectDraw chain through the production adapter
payload. It does not claim browser/native physical output, actual game progress,
GPU/Worker routing, other formats, extra chain lengths or a lifecycle matrix.
No uncertain Windows reference contract was needed; Wine was not used.
Foreign WAT/audio/renderer/census/test-run changes remain unadopted.
Box ID/state/expiry/stop receipt: null (none created).
