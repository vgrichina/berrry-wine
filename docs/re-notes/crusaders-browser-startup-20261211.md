# Crusaders original browser startup reaches the menu (3084)

A fresh registered original browser launch reaches the stable **Play Game /
Options / Quit** menu on main source `1cee7abbd0e61fd41cdd28b8680e1fd79a095429`.
No browser/guest API, paint, input, Worker or renderer handoff defect is
demonstrated, so no runtime change is warranted. The established native2916
hover/first-play and native2944 original software-conversion/title findings
were read as context; neither route was repeated.

The headful Chrome 151.0.7922.108 profile starts at the desktop-first local URL
`http://127.0.0.1:8324/?debug&candidates`. Before trusted Launch, the harness
asserts that the actual selected value is `crusaders_mm_demo`, its label is
Crusaders of Might and Magic Demo, and no guest instance exists. The candidate
selector exposes the registered local app; there is no `app=` URL autostart.
The registered configuration, default slice, Worker threads, WebGL, audio and
640×480 guest display remain in use. No guest binary/INI edit, forced DLL,
fabricated caps, snapshot, direct guest-state change, feature-disable switch,
timeout increase or clock/service-price calibration is used.

The visible native **Use This DLL?** prompt offers `gfx_d3d.dll`, with Yes
focused. A trusted Enter down/up pair accepts it. The original illustrated
title appears, and one trusted left-click pair at viewport (390,500), inside
the displayed guest surface, reaches the menu. The rendered menu is reviewed
twice; the two sampled page PNGs are byte-identical. Only the final one is
retained. No Play Game or other menu item is selected. There are exactly nine
recorded trusted DOM events: Launch down/up/click, Enter down/up, and title
down/up/click. Both Enter and the title button pair are balanced at roughly
105 ms. Final input has an empty queue, no active event, mouse buttons zero,
and Enter physical/asynchronous state false.

The shared live DLL table identifies `gfx_d3d.dll` at runtime base `0x89d000`,
alongside Miles, the original ZIP library and audio providers; `gfx_sw.dll`
is absent. The page's `moduleBases` object lists only startup Miles and is
not used as an authoritative dynamic-DLL inventory. The native guest window
is visible, 640×480, with a painted backing canvas. Presenter activity and a
running 44100-Hz AudioContext continue at the settled menu; these counters
are neither logical-frame/performance measurements nor physical-audio proof.
No sampled yield or renderer failure, page exception or harness error occurs.
Optional missing build-info, system typelib and ole32 lookup requests remain
recorded; the loader reports built-in import fallback and startup succeeds.

Actual page HTTP Wasm SHA-256 is
`65c9a976157f2c95fa8e4b42309cc4b0d45df58ac0af759af0a5198c48b30799`
(2,757,610 bytes). All 157 compiler-input hashes match the pinned main source,
and all 406 preflight source/compiler hashes match its Git blobs. The 159
successfully hashed page-observed JS responses match those source pins.
All 356 installed payloads match the previously recovered original-media
manifest from startup2884; those plus the browser manifest are unchanged
before/after. The actual browser EXE response is original SHA-256
`781442e29b1d2353ddfeea803fb4b3dbbfa81ca7436968f55c6d4b928690be70`.
Page response events do not inventory separate Worker asset requests: the
dynamic-DLL identity rests on the original pinned installation and live DLL
table, without claiming a captured full DLL response body. No source, module
or media archive is made. Git plus the recorded input hashes/build artifact
pin identify the module; the app note records original-media recovery.

The normal stop retires guest and render workers, releases guest memory and
needs no forced retirement. Browser/server/temp profile close; the finite
native supervisor exits 0 with `leaked:false`, and all tracked PIDs are absent.
Its disk guard samples no floor breach. The emulator slot is released.
No Boat box is created: box ID/state/expiry/create/delete/stop receipt are null.

This is a bounded browser startup/menu pass. It neither isolates a sole cause
for earlier CLI behavior nor qualifies software-driver parity, deeper play,
general rendering, audio or performance. The recent published SetTimer,
SetMenu and mounted-executable-directory fixes remain intact. Later sibling
SetMenu work is outside this run's pinned module and documentation-only change.

Evidence: `scratch/runs/crusaders-browser-startup-20261211T3084/`, particularly
`renderer-prompt.png`, `title.png`, `menu.png`, `menu-state.json`, actual HTTP
response pins, `analysis.json` and the terminal supervisor/retirement receipts.
The run-local `analyze.cjs` checks source/media identity, trusted balanced
inputs, actual D3D selection, neutral final input and terminal cleanup.
