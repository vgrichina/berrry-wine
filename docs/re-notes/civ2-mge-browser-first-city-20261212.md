# Civilization II MGE: browser reaches initial Settlers; founding interrupted

Run `scratch/runs/civ2-mge-browser-first-city-20261212T4520/`,
2026-12-12 UTC. **One fresh default browser reached the 4000 B.C. Roman
map with selected Settlers and 50 gold. Rome was not founded.** Actual primary
controller and native supervisor SIGTERM closed the process before the
founding command was written. No browser API, GDI or input defect was
demonstrated, so there is no emulator change or related retry.

## Original inputs and tested execution

All 662 regular fixture files and 28 symlinks match T3000 before and after;
the candidate tree gained no generated files. The registered executable is
`installed/civ2.exe`, 1,970,688 bytes, SHA-256
`f5196e31a6bc1331e503064b38feafc1353141735650079d90f95079edb04c40`.
The original source ZIP authority remains SHA-1
`093426898e4fcd5397985079b0cf4b1aa77f6340`. Existing originals sufficed:
no download, extraction, installer, terms acceptance, codec installation,
DLL substitution or configuration change occurred. Browser guest writes
were confined to its fresh run VFS/profile; the profile was removed at close.
Extraction and native installer acceptance remain distinct claims.

Tested published source is
`e6dfe00db89ec33db8c8ef1f2c01c3632cc0cf17`, with module SHA-256
`7580c909e6993a7053443d2e84b73dfa120d052d1914327d23b2ed703822a935`
(2,799,017 bytes). The Node 24.22.1 locked full build and five focused
checks, including `tools/check-load-pe-callers.js`, passed. All 158 compiler
inputs and 2,186 runtime/tool inputs were pinned. Postflight verifies 349
served static or bundle members across four bundles, including the actual
original executable and served disc bytes, against the recorded pins or
published Git. Actual media responses were HTTP 200; no HTTP 206 response
was observed. Subsequent foreign source edits are outside this run's tests.

Chrome 151 ran headfully with registered Threads, audio, renderer, clock,
CPU flags, capacity, optimizers and original configuration unchanged.
The guest main Worker used the default 512 MiB memory and 100000-block slice.
Current Canvas Fit and public mapping were inspected. Chrome reports Mesa
llvmpipe/ANGLE, software Canvas/compositing and disabled WebGL/OpenGL;
this is no hardware GPU, FPS or audio-quality qualification. No CLI,
snapshot, save, replay, private-cell write, guest patch or forced repaint
was used. This is local Win98 guest compatibility work; no host input
capture, game networking or external target was involved.

## Readiness and bounded route

Before the original, the reused execution-path adapter passed authored
pending/loading/generic-404 and terminal PE/Worker/page controls. A real
production Worker emitted all seven startup stages, the authored import
failure rejected, and the unchanged 20-second readiness timeout rejected
and retired its silent Worker. Authored capture and balanced trusted
left/right/key edges passed. The founding key specifically produced trusted
`keydown`, `keypress`, `keyup` using the same key helper as the original.
The binding is shipped `Menu.txt:49`, `Labels.txt:67`, and
`TUTORIAL.TXT`'s instruction to use the ORDERS menu or `b`.

The original remained pending while reading media despite an optional
`stdole32.tlb` 404. Loading completed normally. Heralds off was already
selected; ordinary OK accepted it, followed by a visible movie skip.
The startup choices appeared. Each subsequent actual dialog was inspected
before accepting its default: Start a New Game, Large world, Chieftain,
seven civilizations, Restless Tribes, standard rules, Male, Romans, Caesar,
and unchanged default city style. Building World completed normally and
the visible In the Beginning dialog was accepted.

A diagnostic-helper mistake is retained explicitly: its first auxiliary
Puppeteer connection omitted `defaultViewport:null`, resizing the page from
937×773 to 800×600. Its first canvas choice was hidden and returned null
mapping. The resulting first Heralds click missed. The helper was corrected
to preserve the viewport and select the visible canvas; current public
mapping then succeeded and the still-visible Heralds default was accepted.
This was a controller-coordinate error, not evidence of an emulator defect.

The first task tutorial initially painted without its OK button; normal
settling painted the button. After ordinary acceptance, the terrain and
selected Settlers appeared with the good-city-site tutorial. That tutorial
rendered its ORDERS/`b` instruction and was dismissed normally.
`original/21-good-city-site-tutorial-ok.png` shows the unobscured initial
map, selected Settlers, 4000 B.C. and 50 gold. No unit move, end turn,
production, combat or deeper gameplay action was delivered.

Before the requested neutral pair and single `b`, the primary/native scope
received SIGTERM at **22:22:19.024 UTC**, before its deadline. The local
command guard found `closed.json` and refused before creating `control.json`,
without reading or contacting the former endpoint. Thus the strict two-frame
neutral pair is incomplete; there was **zero founding input, zero naming
dialog, zero founded Rome and zero Your First City qualification**. The
13 observed Enter pairs are trusted and balanced; the last live input state
has no held keys, no buttons and an empty queue. The earlier map tutorials
do not establish a persistent black GDI defect.

## Closure and limits

Native receipt: incoming SIGTERM, exit signal SIGTERM, wrapper 143,
`leaked:false`. Incoming sender is unknown. Browser receipt: SIGKILL and
both stdout/stderr EOF. The controller caught cancellation; normal Stop
hit a detached Frame error, and its observer flush also failed. Guest
memory release, renderer retirement and audio acknowledgements are
**unknown**. Last-live event collection reported no page/Worker exception,
page crash or production launch failure; this does not explain the signal.
The closed scope was never resumed or retried.

Evidence retains six selected authored/startup/world/tutorial/map captures,
source/module/media pins, controller inputs, signal audit, native receipts,
review and closure checks. Notes alone are published; bounded CI lookup and
any queued result are reported independently, without a green-CI claim.
No temporary Boat box was created: box ID/state/expiry/create/delete/stop
receipt are all null. T3000's intro/audio proof is not repeated, T1388's CLI
Rome founding is not promoted to browser evidence, and Win16/reference
callback issues or cross-version parity are outside this observation.
