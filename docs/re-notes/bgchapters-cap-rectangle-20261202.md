# Chapters loading-cap rectangle contract, 2026-12-02

Investigation of **BGCHAPTERS-CHVIDPAL-1122-20261202**, goal T-c2cdfca7.
Evidence: `scratch/runs/20261202-bgchapters-cap-rectangle/`.
Guest executable inspection and ordinary input serve only Windows emulator
compatibility engineering.

## Original caller and renderer

The verified caller boundary is `0x450163`, with an original
`push ebp; mov ebp,esp` prologue, SEH registration and `sub esp,0xad8`.
Original direct call `0x42f9a2` has bytes `e8bc070200`, resolving to that
entry. Its epilogue ends at `0x455258` with `ret 0x2c`. The retained listing
decodes continuously from that entry through the epilogue, excluding the
following switch table. `find_fn` candidates `0x454aa6` and `0x453ed3` are
false boundaries; the historical `progress-caller.asm` begins mid-instruction
and was not used as a decode boundary.

The original instructions explain how the oversized source rectangle reaches
the cap: `0x454da8..0x454dc6` write `(0,0,progressX-109,26)` into the local at
`ebp-0x3c`. The fill draw at `0x454e03` receives its address. Between that
return and the cap call, the caller reconstructs the separate screen clip at
`ebp-0xc0` from the unsigned 16-bit screen dimensions at `0x85ca62/64`.
It does not rewrite the source rectangle. At `0x454eed..0x454f0b`, it again
passes `&[ebp-0x3c]`, destination `(progressX,408)`, surface 0, flags 1 and
the final argument 1 to renderer `0x7bc1a3` on `this+0x1340`.

The renderer's original instruction order excludes screen clipping as a
pre-palette guard. It computes the block bounds directly from source RECT
right/bottom at `0x7bc41a..0x7bc48f`. In the tile loop it limits the temporary
tile right/bottom against the MOS dimensions, then calls the selected tile
conversion at `0x7bc64b`. The screen clip is passed to the later surface blit
at `0x7bc6e7`, after that conversion. An oversized second block can therefore
reach palette lookup before the clip is applied. The final argument controls
the resource demand/release calls at `0x7bc227` and `0x7bc71b`; it does not
select a source-rectangle clamp. Pixel depth selects the tile converter.

The resource name is also present in original caller setup: `0x451cc3`
pushes the literal `GTRBPCAP` at `0x894c50`, and the following code configures
the wrapper at `this+0x13cc`. Its resource pointer is at `this+0x13d0`, which
is also the cap render object's resource member (`this+0x1340+0x90`).
These are original guest addresses, not fixed WebAssembly region bases.

## Build and configuration

All 55 registered original files (653,010,356 bytes) were present and matched
the prior observed SHA-256 inventory; no fetch or media change occurred.
BGMain.exe remains
`af46f2dfa8a7637a4f55b9d77024e17e5fa02a1b0ff11838ba7473adb163c10f`.
The current compilation records before/actual-read/after agreement for all
152 compiler inputs and compiler fingerprint
`559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`.
The fresh named module is
`a836a51b9c677234c96377747ed8b841423ca6d90a5c570018e485485609f3fd`.
Compiler-time commit, working-tree binary diff, actual compiler reads,
unnamed/compatibility outputs and matching region mirror are retained.
The admitted current DirectX source matches the other current workers'
compiler admission; no retired GetCaps source or historical module is used.

Both existing byte-verified transition compatibility patches are enabled:
`bgmain-new-game-transition` at `0x599576` and `bgmain-area-transition` at
`0x593bd4`, each replacing `8b15e0b68c` with `e933000000`.
This is not unpatched execution. No new guest patch, asset replacement,
forced scene, palette manufacture, assertion bypass or speculative emulator
repair is authorized by these observations.

## Remaining distinction

The original caller and tile-conversion order make the observed failure
internally consistent. They do not establish the first divergence from native
Windows behavior. In particular, they do not justify adding a silent clamp to
an emulator API or changing palette allocation. A real Windows VM run of the
exact original demo at 16-bit color, without emulator transition patches, was
requested from the owner: Single Player → New Game; observe whether character
creation is reached and, if tracing is available, source RECT, cap resource
and flags at `0x454f0b`. No Wine reference is used.

## Finite diagnostic and explicit exclusion

The fresh diagnostic was **not admitted to an emulator slot**. Its supervised
scope waited 600 seconds for any one of the three shared weighted slots,
then closed with native exit 200, no signal and `leaked:false`. The scope's
outer runtime/cleanup bounds were 780/800 seconds, and an independent finite
disk guard protected a 1.7 GB threshold. No slot was acquired, no guest was
started, no module was instantiated, no control endpoint was created, and no
new assertion, dynamic probe, screenshot or gameplay evidence was obtained.
The prior traces were read as text only. Neither historical modules
`4f19…` / `24a9…` nor any historical snapshot/WARP was executed.

The finite reproducer is retained as `contract1-command.json`; task-local
`diagnose.cjs` builds it from the documented menu route and installs existing
value probes for the caller rectangle, renderer arguments, block bounds and
assertion. It uses the fresh named module, matching region mirror, ordinary
Escape/Space cinematic dismissal and Single Player/New Game clicks, a
150-second guest-loop bound, 310-batch bound, and stop at batch 299. The
separate slot-admission failure is not a guest failure. The runtime checker
in `checks.cjs` is prepared but was not run or passed. Some interior-address
probes additionally require confirming actual block-entry hits before their
absence can be interpreted. `runtime-audit.cjs` and its final pins were
prepared before admission ended, but no actual guest load receipt exists.

`node …/checks.cjs contract1 --static-only` passes fresh compiler-input,
original media, exact resource hash/header, verified function boundary and
unchanged preparation checks. It explicitly reports no runtime coverage.
`node test/test-baldurs-gate-compat-patches.js` passes. No maintained emulator
source or tracked test was changed, so no causal repair/regression or full
build gate is claimed; compilation alone is not a full build pass.

The canonical preparation directory is byte-for-byte unchanged, including
both earlier blocker receipts. It remains a `game-preparation`, excluded
from measurement and the quiet queue. No character creation, Prologue,
movement, S/A/C/R, tiny strict FULL, complete 10-second WARP, CPU/FPS or
playability claim is made. Recorder and loader were not used. No benchmark
box was created: box ID/state/expiry/create/delete/stop receipt are all null.
No Wine, Python, subagents, workers or public deployment were used.

Recovery uses the recorded Git revision plus relevant binary/untracked-file
patches, the retained exact fresh modules and mirror, and the existing hashed
media paths. There are no media copies or source-tree archives. The owner
reference request was separately delivered by the coordinator (Telegram 3945,
acknowledged on the board); no native reference has been received in this task.
