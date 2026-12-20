# Settlers III: clipped RMB motion — 2026-12-20

The actual installed tutorial combines a held right button, a single-pixel
`ClipCursor` rectangle and buffered DirectInput mouse polling. Absolute DOM
motion previously computed DirectInput deltas **after** cursor confinement,
turning every drag sample into zero. `lib/renderer-input.js` now computes and
anchors absolute physical deltas before confinement. Win32 coordinates remain
clipped; relative input, touch teleport anchoring and button ownership retain
their existing paths.

## Actual original evidence

Run: `scratch/runs/settlers-rmb-input-10212-20261220/` (ignored).
The ordinary SETUP/FileConverter/installed Tutorial route used the genuine
81-file 8712 source manifest, without downloads, expansion copies, save/config/
registry seeds or direct payload mounting. Installer: 29,703,680 bytes,
SHA-256 `f7a2c2cc25d81cf712e628597114afebf4e3a988d4f5b8d89cd6cb17bbd4f3f4`.
Publisher authentication remains UNKNOWN. Inspection was solely for Win98
emulator compatibility; no Wine reference, security research or real input
capture was involved.

All browser connections used `defaultViewport:null`, without viewport resets.
The actual client viewport stayed 992×753, DPR 1. Route clicks were selected
from the maintained renderer/screenshots; title input used its inverse mapping.
The tutorial's requested resolution key is F1, not F10.

Before the fix, `fresh1/14-rmb-clip-outward*` records trusted RMB down/up,
Win32 messages 0x204/0x205, held mask 2 then 0, and confinement
[478,259,479,260). The actual game calls
`IDirectInputDevice_GetDeviceData`, NULL PEEK then output reads, at return
0x561f60. Host live-button reads return 2 while held. Moving client x400→480
produced no camera pan. This is delivered RMB with lost physical motion,
not an undelivered button or guessed middle-button interpretation.

With the repair, `fixed/14-rmb-outward*` repeats that drag and visibly pans the
map while the Win32 cursor stays confined. A short return did not advance the
instruction: a farther ordinary RMB pan, `rmb-map-explore`, did advance it to
resource management. The return restored the HQ view. This distinguishes the
fixed motion contract from the game's travel requirement. The earlier middle,
reentrant-press and late-UP fixes are retained; this run does not attribute
its tutorial advance to those changes.

The tutorial then guided Buildings → Resource Buildings → Woodcutter Hut.
A click on a visible green flat site beside the forest accepted the order,
created the marked site, and advanced the instruction to digging, material
delivery and construction. The site then received workers and materials: its panel showed remaining
material needs 0/0, and the world progressed from marked ground through
construction to a completed roof. The panel changed from Building Site to
Woodcutter's Hut, and the tutorial advanced to staffing/tree chopping. This
is an executed owned building order with material delivery and a completed
world building, not a selection or preview. Exact resource quantities spent
and subsequent tree production were not separately measured.

Ordinary Quit completed via computer menu → Quit Game → YES, Escape from
statistics, main-menu Exit Game and Escape through the six demo end screens.
`fixed/natural-final.json` records Ready, no running guests; `retirement.json`
records all four original-route hosts stopped, memory released, normally
retired, no forced retirement, audio absent and no errors. The final native
supervisor exited 0 with no leaks; its browser profile was removed.
This natural guest exit precedes browser closure and is distinct from it.

## Regression and build evidence

The new discoverable unit test `test-browser-clipped-directinput.js` exercises
production DOM wiring and renderer, held RMB, buffered axes, Win32 confinement,
balanced release, unclipping and teleport anchoring. Baseline RED: [0,0] rather
than [35,5]. The extended public x86 COM regression
`test-directinput-mouse-peek-count.js` calls ClipCursor, GetDeviceData PEEK/read
and GetDeviceState with direct and RPC hosts. Baseline RED: zero rather than
four buffered movement records. Both are GREEN after the repair.

The required Node 24 build passed with `WINE_SKIP_COMBINED_WAT=1` and the build
lock; all gates ran. Fourteen focused tests passed, including relative clip
edges, relative autodetection, middle input, reentrant cancellation, lock gates,
late-UP ownership and buffered mouse custom format/discard/reacquire.
An additional `test-mouse-event-directinput.js` fails before input setup at
`WineAssembly.getImports` (`kernelHandleInformation` on undefined); the same
failure occurs with the HEAD renderer loaded in memory. It is not counted as
a passing check. No unrelated fixture or foreign WIP was changed.

The first scope closed after a run-local auxiliary helper rejected a stale
heartbeat before endpoint contact. The second scope obtained the causal clip
samples, then its shutdown-only retirement wait exceeded its local protocol
timeout. Both scopes closed, removed profiles and left no supervised leaks;
neither closure is guest Quit. The repaired scope omits that invalid wait
when deliberately stopping an active game. No failed endpoint was contacted.

No workers, external boxes, benchmarks or deployment were created. Box id,
state, expiry and stop receipt are all null. All three emulator locks were
held per actual scope. Startup, runtime and absolute disk guards remained
1.65 GB, 1.51 GB and 1.5 GB; each actual admission also required 2.5 GiB RAM.
The canonical module stayed SHA-256
`53bedb6ae8eb536270c62cd19060808d8c282b1eb476ad840efd00c741dc9611`;
served renderer JavaScript was checked against the tested current file.
The retained foreign code/test/tool diffs and all 81 source assets remain
byte-identical to preparation. No source views or module copies were made.
