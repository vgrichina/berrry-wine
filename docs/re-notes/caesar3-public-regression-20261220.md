# Caesar III demo public regression, 2026-12-20

Ordinary first-city interaction, sound production and normal Quit pass on the
published module. No emulator regression was demonstrated, so this task makes
no emulator change. This is Windows/DirectX compatibility testing of the
original demo inside the emulator. No deployment or benchmark box was created.

Evidence: `scratch/runs/P1-caesar3-20261220/`. Registered/public app ID is
`caesar3_demo`; dashboard candidate is `caesar-3-demo`.

## Published source and original media

The launch base was published main
`d710699c4f4054391a470b24dd329a2a4d4ede56`. The maintained
`tools/h3-scoped-git-source.cjs` read compiler/runtime inputs directly from Git;
the dirty canonical module was never executed. All 163 compiler-input hashes
match that commit. The retained tail-call module is 2,938,107 bytes, SHA-256
`5c0e5f7ab8fe70ac3b38d7701bb02e986394c9ad0f44221c316f8b02711adacf`.
Browser source responses likewise come from that Git base, with response
hashes retained in `browser/served.json`; the module response uses this exact
retained module. Later published-head comparisons are in `final-verification.json`.
Existing foreign P0 changes remain untouched and excluded from execution.
Final comparison at published `97dab7d46` finds all 163 compiler inputs and
400 actually consumed source files byte-identical. The only other consumed
file is `lib/apps.js`: the later Braid registration changes that file, while
the complete `caesar3_demo` metadata remains deeply identical. The full locked
build was repeated after pulling that published update.

All 114 original mounted files (EXE, SMACKW32 DLL, 112 data files) are hashed
in the run. The EXE hash is
`d7c73f21d3837b1fc465a6035f4fea6ab5a7eddf62907c72c4dd076a5193d236`.
The final inventory verifies media identity after gameplay. No game binary,
guest registry, sound option or memory patch was used. Recovery uses Git,
the recorded media paths/hashes and the existing installer instructions;
there is no source-tree archive or media copy.

## Original gameplay and map interaction

Three separately bounded CLI scopes use the published module, ordinary guest
input, 800×600 presentation and 50,000-block batches. Title → menu → Start New
Game → name C → briefing → To the city reaches the real first city.

In `original.log`, selecting housing and placing a roadside plot debits the
treasury from 2000 to 1990. The placement persists after moving the pointer;
population subsequently rises from 0 to 5. Reviewed captures are
`city-initial.png`, `city-paid-housing.png` and `city-growing.png`.
In `ordinary2.log`, the overview/map interaction changes the view, and holding
the pointer at the left edge pans to the map boundary with moved terrain and
black exterior (`ordinary2-map.png`, `ordinary2-scrolled.png`).

The first scope later received unsupported caller commands `mouserdown` and
`mouserup`; the second received unsupported `action:state` after displaying
the Quit dialog. Each was permanently closed with host cleanup immediately
after the caller error was recognized. Neither supplies a normal-Quit claim.
Their earlier reviewed gameplay remains evidence, and their receipts retain
the errors. No stale endpoint was contacted afterward.

A fresh third ordinary scope independently reaches the city. Escape → native
“Leave the Roman Empire?” → Yes displays the demo's three promotional pages.
Ordinary clicks advance those pages, and the final click produces actual
guest `[Exit] code=0`, native exit 0 and no leaked process. The process exits
on the final down event before its queued up event can run; preceding dialog
and page clicks are balanced. This is a guest Quit, not host Stop.

## Sound and fresh browser gameplay

CLI read-only ring observations show changing non-silent original PCM. A
temporary passive host `audioTap` observer, restored after observation,
receives 68 chunks / 17,443,093 bytes, including 16,663,765 bytes different
from unsigned silence, with post-gain peak 0.287944. The active stream is
22050 Hz, mono, unsigned 8-bit. This is DirectSound; the 44-byte `audio.wav`
header is not an audio recording or audibility proof.

The separate fresh browser scope uses the ordinary UI app picker/Launch,
default Worker backend and original game. Chrome's inherited session-bus
variable is omitted only in its child environment, following the published
startup diagnosis; the 15-second startup bound is unchanged. No earlier
failed Caesar browser scope is retried.

Reviewed browser captures show the same title/name/briefing/city route.
`browser/10-housing-confirm.png` shows treasury 1990 after paid construction;
`browser/12-quit-dialog.png` shows population 5 and the native Quit dialog.
The initial placement capture had not yet shown a debit; a subsequent ordinary
click at the settled preview completed the placement. This does not establish
an input regression or justify changing the emulator.

Two passive browser audio samples show a running AudioContext, nonzero output
and an advancing AudioWorklet: context time 116.541 → 289.564 seconds,
worklet progress 353024 → 4168192, output peaks 0.238847 and 0.109635.
These establish output graph activity, not physical speaker listening or
uninterrupted audiovisual synchronization. No movie-decoder coverage is added.

Browser Escape → Yes → three promotional pages also produces
`[ExitProcess] code: 0` and `--- Program exited ---`. The app disappears,
its Worker/audio references disappear, and maintained cleanup reports
`alreadyStopped`, memory released and runtime retired without forced retirement.
The browser/server then close; native receipt records exit 0/no leaks. The
outer exec session reported 143 separately and is retained as a harness
closure discrepancy, not substituted for the native receipt.

The Git-serving fixture returns 500 for absent generated `build-info.js`;
that optional metadata error is retained, with no dirty-file fallback.
Two `unexpected message sliceDone` diagnostics follow normal guest exit.
They did not prevent observed retirement; this task makes no causal repair
or general lifecycle qualification from those diagnostics.

## Existing performance entry and remaining release gaps

The maintained route is
`docs/perf/recipes/caesar3_demo/branch-clock-7360/recipe.json`, registered under
`scratch/perf-suite/caesar3_demo/branch-clock-7360/caesar3_demo/recipe.json`.
The actual registered leaf validates with `allowPreparations:true`, checksum
`a791a24504771e1db3e0e70d0e9634e184f8163af97dcd5f5c9ca5f88944a987`.
It is a **game-preparation** entry, not a current measurement. Its ordinary
loader rejection without that option is expected. An earlier offline call
on the tracked recipe directory used the wrong suite-directory shape and
failed app validation; that caller failure is retained in `perf-entry.log`.

No current fixed-work qualification, current 30 fps result or final perf median
is claimed. Historical M1 Chrome numbers remain historical. Current supported
measurement/quiet-box results and any broader city campaign, physical listening
or movie coverage remain release gaps. No quiet benchmark box was created:
box ID, state, expiry and stop receipt are all null.

## Validation

Full Node 24.18.1 build passed under `/tmp/wine-build.lock`, including all build
gates. Published-source CLI input checks passed, and renderer button-hold tests
passed 98/98. Actual compilation/CLI used Node 20.20.2. The full shared-tree
build includes preserved foreign WIP; it is distinct from the published module
used for every game run. Final run-local verification checks module/source,
served browser bytes, media, native receipts, process closure and selected
evidence. No standalone tracked test is added because no emulator fix is made.
