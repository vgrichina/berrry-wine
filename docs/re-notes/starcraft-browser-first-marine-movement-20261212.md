# StarCraft: current browser first Marine selection and movement

Run `scratch/runs/starcraft-browser-first-marine-movement-20261212T4496/`
opened one fresh visible Chrome 151 browser on published main
`351084514e39811d996aa596c4700ebbc16e6b8b`. The original registered
`starcraft_shareware` route reached its briefing, accepted the visible Start
button, displayed the first mission and dismissed the ordinary Tips dialog.
One 64 ms balanced left click selected **Terran Marine, Private, 40/40,
Kills 0**. One 64 ms balanced right click targeted nearby empty reachable
road/ground to its left. No emulator loading, rendering or input defect was
demonstrated; no production code or tracked test changed.

The immediate post-order screenshot shows the order marker but does not yet
prove Marine displacement. The persistence page capture shows the selected
unit and health bar approximately 11 screen pixels left of their selection
position; the following display crop shows approximately 23 pixels of total
leftward displacement. These are separate capture instants. The neighboring
Marine, barracks and road seams remain fixed. The same single-unit status
panel remains visible. The controller withdrew the pointer outside the game,
checked buttons=0, no physical keys down and queue=0, and stopped immediately
after that persistence capture. The persistence delay requested was 100 ms;
transport, screenshots and stop added time. No arrival or sustained movement
claim is made. No second order, combat, attack, squad selection or deeper route
was attempted; no autonomous combat was observed.

Two retained unselected neutral world images show the Marines and terrain
unchanged, but they are **8.911 seconds apart**. A subsecond neutral image pair
was not captured, so that stricter requested timing qualification is incomplete.
The visible selected-unit displacement after the sole order is established;
this note does not claim complete satisfaction of every capture-timing detail.

All eleven original inputs match the existing 3064 size/SHA inventory before
and after execution. Nothing was recovered, installed, substituted or copied
into candidates. EXE SHA-256 is
`b2461f58aca73df0af402009f2a33fae85ce57626eb938479effd12e972c1c26`;
MPQ SHA-256 is
`499655e14b20b7d63c4d4c34a126eee941dc56fb6be84322cf02cacf4aefebe3`.
Fresh profile/VFS state was run-only. Registered `ophelia terran1` arguments
were preserved: this is the disclosed registered mission route, not unmodified
command-line acceptance. Cooperative execution, 512 MiB capacity, Auto slice,
audio, browser clock, CPU flags and optimizers stayed at their registered
settings. No snapshots, guest patches, save/replay, new cheats or sound disable
were used.

The actually served module is 2,798,832 bytes, SHA-256
`76755f6b80e761569dd8c662b717eb9d153ece3bb30fc1a68a7c432b48e95cab`.
All 158 compiler and 2,186 tracked runtime inputs match the published source;
169 successful static/bundle members, three actual bundle bodies and 29
supplemental Git paths were checked. Media bodies were hashed while served,
without retaining another media copy. Missing build metadata, optional TLB and
shell32 search paths returned nonterminal 404s; no actual PE, Worker, page or
D3D failure occurred in the original. Chrome reported software Canvas and
compositing, WebGL disabled, and ANGLE/Mesa llvmpipe. No hardware-GPU, FPS,
physical-audibility or audio-quality claim is made.

Before the original, the first authored preflight's ordinary Worker stopped at
imports-enter and timed out at the unchanged 20-second deadline. Its
`worker-imports.js` request appeared in Worker CDP events but never reached the
server. That scope closed with native exit 1, browser exit 0 and no leaks.
A fresh authored scope reused established direct local-server delivery without
Puppeteer Fetch interception and passed complete real Worker startup,
intentional import failure, the 20-second silent-worker timeout, visible
capture, balanced trusted left/right input and armed key release. This is a
harness observation, not an emulator repair or an exact-reversion proof of a
generic interception defect. Closed endpoints were never reused.

Node 24.18.1 locked full build, five startup/clock/LoadPE checks,
`test-guest-clock-source.js`, `test-thread-manager.js`, run-local adapter,
identity, balanced-input and closure checks passed. Authored controls keep
pending/loading and generic 404s nonterminal while real PE, Worker and page
failures terminate. CDP acknowledged both original mouse edges, trusted downs
were observed, and ordinary guest WM_LBUTTONDOWN/UP and WM_RBUTTONDOWN/UP were
logged. The document listener did not observe original guest mouseups; it is
not presented as a complete DOM edge journal.

The public host acknowledged stopped=true, running=false and released memory.
Original browser, native supervisor and enclosing tool exited 0 with both
browser output EOFs. Nested renderer/audio retirement ACKs were not separately
collected. No Boat box was created: box ID/state/expiry/create/delete/stop
receipt are all null. Evidence, exact input identity, publication and closure
receipts live in the run directory; CI status is recorded separately without
an unobserved green claim. The earlier Storm queue/audio service diagnosis
and 3064/3612 observations remain unchanged.
