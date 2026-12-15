# CLI window state 5908

`tools/cli-window-state.cjs` exports `readWindowState` and `stateCode`. Send
`{action:'eval',code:stateCode}` through the ordinary public CLI controller.
The expression embeds the exported function itself; authored coverage does
not substitute an arbitrary eval response. No renderer or product API changes.

The reader validates the actual plain-object window collection and uses
`Object.values`. It copies only bounded numeric geometry/HWND, visibility,
160-character titles, foreground HWND, canvas dimensions, physical button/key
state and input queue length. It never serializes a window, event, canvas,
function, WASM instance or memory graph. At most 64 windows, 256 physical keys
and a 65536-entry queue are admitted. Unknown scalars are null, absent renderer
is unavailable, an empty collection is empty, and wrong collection shapes,
accessor record fields and exceeded limits fail explicitly. RasterCanvas's
documented width/height getters supply dimensions. No guest export, clock read,
input, repaint or presentation refresh is invoked.

`test/test-cli-window-state-5908.cjs` constructs the maintained Win98Renderer
and RasterCanvas for the small negative/cap/read-only tests. With explicit
`--output=DIR --wasm=MODULE`, it also runs a fresh authored MiniPe through the
real public CLI evaluator, under native-owned-command supervision and weighted
admission. It checks empty state, a public CreateWindowExA visible window at
(40,50), 320×240, its title/foreground HWND, 800×600 canvas, mouse down/up and
P down/up. The exact 5900 expression is restored at the same public eval
callsite in that same runtime before input: it fails with the original
`renderer.windows.values is not a function or its return value is not iterable`,
and a separate caught evaluation confirms `instanceof TypeError`.

Evidence: `scratch/runs/cli-window-state-20261214T5908/`. Actual authored PID
2401044/start 107422959 exited 0 without signal/trap, both output EOFs and
native leaked:false. Both desktop Workers have actual exit and terminate
promise joins. One cooperative 512 MiB guest used one nonblocking slot, then
released it. The authored gate is frozen for inspection; no original game is
qualified by it. Memory retirement is process exit, without browser audio or
render acknowledgements. Node 24.22.1 PATH-locked full build and
check-load-pe-callers passed. An initial static unit-test import used the
unexported RasterCanvas name; it was corrected to the maintained createCanvas
export before any WASM gate. That failure remains disclosed.

The 5900 harness error was not an emulator defect. The new helper is intended
for a separately gated, conditional fresh Caesar III scope. Historical 5892's
missing population-149 snapshot remains unavailable; no resume or population-
150/assignment claim follows. No performance, CI, Windows reference, browser
parity or clean physical module claim is made. The initial physical gate module
is pinned separately; its complete WIP source closure was not independently
sealed before that first gate. The matching immutable-source gate subsequently
passed using the fresh canonical module and same exported probe code.

Implementation commit: LOCAL `31f034862ae711539271dc818e4ed04bf4be87a5`.
One strict ordinary pull failed on foreign lib/host-imports.js, so push was not
attempted. No repair or publication retry. The conditional original used the
working probe, reached Aventine and attempted one green-preview housing tile,
but no persistent plot/debit/occupied house resulted; see the
[bounded gameplay note](caesar3-occupied-housing-5908-20261214.md). Guest native
retirement was exit 0/both EOFs/all two Workers joined. Outer launcher tool 143
has unknown cause and is not relabeled a successful launcher wait.
