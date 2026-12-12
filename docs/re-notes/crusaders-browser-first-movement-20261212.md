# Crusaders default-browser first corridor movement, 2026-12-12

One fresh registered `crusaders_mm_demo` browser invocation reached the initial
stone corridor and responded to one short forward control. No loading, DLL,
rendering or input defect was demonstrated; no runtime change or second
original was warranted. This is current evidence, separate from the December
11 menu pass and historical November 2 gameplay.

The ordinary desktop-first `?candidates&debug` page selected and asserted the
registered Crusaders entry before trusted Launch. The visible native
`gfx_d3d.dll` prompt had Yes focused; balanced trusted Enter accepted it.
The illustrated title appeared after the ordinary loading overlay completed.
Title click → Play Game → New Game retained visible default **Knight**
difficulty and reached the player in a stone corridor. No cinematic dismissal
or additional prompt answer was necessary.

The live DLL inventory, read through public module-table and guest-read
exports, names original `gfx_d3d.dll` at runtime base `0x89d000`;
`gfx_sw.dll` is absent. Original Miles and ZIP dependencies also loaded.
This preserves the guest's native selection behavior and does not qualify
`gfx_sw.dll` parity or substitute an emulator hook for either DLL.

## Bounded control and visual result

Original `readme.txt`, “Keyboard Default Controls”, documents **E or Up Arrow
or NumPad 8** as “Accelerate / run forward”. Two personally reviewed neutral
views at page times 88.094 and 104.497 seconds show the same masonry, torch
mount and floor layout; the body idles, torch flickers and mana regenerates.
Normalized correlation of a wall patch finds zero horizontal shift and two
pixels vertical idle camera bob (correlation 0.991). Raw pixel equality is
inappropriate because lighting and that bob change pixels.

Exactly one trusted Up Arrow down/up pair followed, held **405.77 ms**
(requested 400 ms; maximum 700 ms). Capture happens after key release, so
capture latency does not extend the hold. The first released image shows
the player displaced leftward. The later released image shows camera follow,
with the torch mount moving from approximately x470 to x590 and the masonry
moving with it. The same wall patch matches at +117 horizontal / −1 vertical
pixels (correlation 0.935), well beyond the neutral bob. These image shifts
are evidence of movement relative to architecture, not world-distance units.

At the later capture, both physical and asynchronous keys are all up, mouse
buttons are zero, and the input queue is empty. The guest console records
`WM_KEYDOWN` and `WM_KEYUP`, both VK_UP. The first released sample still had
one queued event; the later sample and console establish its consumption.
No second movement, turn, attack, interaction, NPC action or deeper route was
sent. The browser then stopped normally.

The DOM event observer captured trusted mouse downs but missed the matching
mouse ups. Corresponding guest `WM_LBUTTONUP` traces, controller completion
and all-up state are retained; this is not a complete DOM mouse-event
inventory. The Up Arrow DOM pair is complete and trusted.

## Rendering, identity and verification

The registered WebGL choice, app-default software quality, threads, audio,
clock, memory and CPU settings were unchanged. The actual render Worker
reported context creation failure and **“using the software executor”**.
Chrome's GPU report identifies ANGLE/Mesa llvmpipe, with WebGL disabled;
a separate diagnostic WebGL context could not be created. Thus the original
D3D guest DLL executed through the emulator's ordinary software fallback.
There is no hardware-GPU, FPS, performance or physical-audio-quality claim.

The Node 24.18.1 locked full build passed immediately before the run.
The actual served module was 2,798,045 bytes, SHA-256
`ce5be7a241b5e59f8a3a7434952ef70a2fe26307a78765a57cf13a595b6005f6`.
Its 158 compiler inputs match published Git source
`01c5fe3728bdc2626463eaff034eacd708417aca`; 7,442 tracked preflight inputs had
matching Git blobs and no relevant dirty patch. The static server preflight
checked 578 exact bodies. The original run retained 400 resolved response
pins; all 138 Git-backed responses match that source. The actual served EXE
matches original SHA-256
`781442e29b1d2353ddfeea803fb4b3dbbfa81ca7436968f55c6d4b928690be70`.

All 356 original payloads plus the manifest match the recovered-media pins
before and after; no fetch, alternate DLL, candidate edit or guest patch was
needed. Dependency pins include `gfx_d3d.dll` SHA-256
`cb1fb732563717d9ba0cb8cead31af3e828fc263900f76c4001f1561668f94e9`,
`gfx_sw.dll` SHA-256
`a1ec14f50796f01991c5c4373084a280ea0bb5b5602172dce3a58d4bafe59569`,
ZIP `uz.dll` SHA-256
`f8f85c112a2b2779a6e48c7a7caae9cb694444b4d3d764a1ddcd37893eab4a28`,
and Miles `mss32.dll` SHA-256
`bf9b9e297e5d29b8db1e28b275849f280c1232b2d92393f82a5af785ff27a23e`.
The existing recovery recipe in the demo note remains authoritative.

Virtual bundle queries collapse to the last resolved-path response in this
collector; separate DLL range-response bodies are not inventoried. Original
dependency identity therefore also rests on pinned unchanged installation
bytes and the live DLL table. No complete Worker-response-body coverage is
claimed. Successor SystemFileTime4416 source/build edits occurred after this
original closed; comparison with the changing shared build is inappropriate.
Published source plus this run's retained actual served module identify the
tested build. The successor's edits were preserved.

Authored browser controls passed pending/loading with benign 404, genuine
PE/page/Worker terminal failures, trusted input, cancellation release, capture
and closed-page refusal. Focused Launch progress (29 cases), keyboard message
ordering/physical release and the LoadPE caller gate passed. No artificial
production RED/GREEN or speculative implementation was added. A premature
static preflight ENOENT and postrun inspection corrections are retained and
excluded from defect evidence. CI status remains separately recorded and
unverified unless a matching completed run is observed.

The fresh temporary browser profile supplied fresh browser storage and VFS;
no prior save, snapshot, capture or module was imported as game state. Any
generated config/registry/save state stayed run-local. Native supervisor,
controller and browser exited 0; Chrome stdout/stderr reached EOF. Normal
stop reported memory released, no pinned memory and zero voices. Both native
scopes report no tracked leaks and their recorded PIDs are absent. Nested
Worker/renderer ACK details and full collector coverage remain unknown;
normal browser close is the collector's final close event. Disk stayed above
the floor, slot 3 was released, and the server/profile closed. No Boat box
was created: ID, state, expiry, creation/deletion and stop receipt are null.

Evidence: `scratch/runs/crusaders-browser-first-movement-runtime-fix-20261212T4412/`,
especially `inspection.json`, `served-identity-check.json`, `preflight.json`,
`browser/new-game-settled.png`, `browser/corridor-neutral-two.png`,
`browser/forward-released.png`, `browser/pulse-persist.png`, input samples,
actual response pins and terminal receipts. This task changes documentation only.
