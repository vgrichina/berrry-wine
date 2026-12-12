# THPS2 default browser: first Left attempt, 2026-12-12

One fresh registered `thps2_demo` browser launch reached earned Single Session
play with Tony Hawk at Marseille and score 0. One trusted Left pair was delivered
and released, followed by an all-up stop. No startup/API/input/rendering blocker
was demonstrated, so this task changes no emulator code. The exact requested
2:00 checkpoint and isolated attribution of the turn remain unqualified.

Evidence: `scratch/runs/thps2-browser-first-turn-20261212T4484/`. This is a new
browser attempt, distinct from 3724's successful CLI/software run and the older
October browser route. There was no second original launch or postfix retry.

## Originals and source identity

All eight existing installed files match the SHA-256 authority in
`tools/install-thps2-demo.js`. The current browser manifest's seven data-file
mounts match their sizes and original payloads; the executable is loaded by the
registry separately. Nothing was recovered, installed, generated into the media
tree, or accepted in a wizard. Original-source authority remains 28,785,118 bytes,
SHA-1 `8fbb8860ce20ca5c7c94a1ec93bd04738afc6699`. Prior 3724 evidence establishes
native Wise completion/payload recovery, not a clicked Finish/normal installer
ExitProcess; this run adds no installer acceptance evidence.

Tested runtime inputs are published commit
`6a89ac612ef96be37a5c1af1da4d3e745e828c3b`, module SHA-256
`359fd263893896017ba548b7131bf5e84a970b4f2dd102201668ce6860b36dcd`
(2,798,835 bytes). Actual served-response/bundle verification matched 275 members
in three bundles and ordinary responses, 2,186 runtime/compiler/tool source pins,
158 compiler inputs, and 29 supplemental published Git inputs. All eight payloads
and the manifest were unchanged afterward. The authored preflight independently
matched 149 served members. See `original-identity.json`, `pin.json`,
`source-pins-runtime.json`, and `compiler-input-identity.json` in the run.

## Visible route and limits

Ordinary balanced Enter pairs navigated Main Menu/Single Session, Tony Hawk,
Continue, Marseille and the visible loading/Play button. The first pair was
200 ms; a further 200 ms Tony pair left the visible selection unchanged. Subsequent
pairs were 400 ms and fully released. No Space, Up, trick, jump or second
directional pulse was used. The existing controller used current canvas fit and
trusted public input delivery; it did not read or patch guest cells.

`09-play-released.png` catches the black transition after Play. The exact earned
world at 2:00 was missed. `10-neutral-one.png` shows score 0 at 1:54 beside the
wooden fence; `11-neutral-two.png` shows score 0 at 1:47 in the bowl, with the
overhead banner support and perimeter fence visible. These all-up frames show
substantial autonomous rolling, camera movement and animation. They must not be
treated as motion caused by Left. The second neutral command preceded the Left
command by about 12.3 seconds, too large a gap for an isolated before/after turn
measurement. This observation window exceeded the intended immediate checkpoint.

The only Left pair's trusted DOM edges were 500.811 ms apart; the release was
armed before down and acknowledged. `12-first-left-response.png` (1:35, score 0)
and `persistent-response.png` (1:34, score 0) show changed lean/board pose and
rightward movement of the fixed overhead banner support/perimeter features
relative to the skater, consistent with a left turn continuing after release.
Because of the preceding autonomous motion and missing immediate pre-input image,
this is visual response evidence, not a fully isolated causal turn qualification.
The controller stopped after this response and persistence capture. Both records
show buttons 0, physical keys `[]`, queue 0. No further gameplay input occurred.

## Renderer warning

The toolbar retained its default WebGL selection, but **the actual game executor
was software**. Chrome 151.0.7922.108 reports `webgl: disabled_off`, no hardware
Vulkan, and ANGLE/Mesa llvmpipe. The retained warning is:

> [gpu-stream] Failed to execute 'getContext' on 'OffscreenCanvas': The provided
> value 'experimental-webgl' is not a valid enum value of type
> OffscreenRenderingContextType. — using the software executor

`gpu-backend.js` tries `webgl2`, then `webgl`, then the legacy name. The first two
return no context on this browser; the legacy OffscreenCanvas name throws and
`gpu-stream-render-worker.js` catches it, reports it and constructs the software
executor. Successful world rendering therefore does not prove a valid WebGL draw.
There was no WebGL error-limit warning in this attempt, but the historical
warning remains unresolved on an executing WebGL backend. Removing the fallback
warning would not establish a rendering repair; no cosmetic suppression or
invented RED/GREEN change was made. No real-GPU, FPS or audio-quality claim.

## Validation and closure

Node 24.18.1 locked full build passed. Six focused checks passed: checked
`load_pe` callers, Worker startup stages, launch progress, startup clock, batch
clock and D3DIM draw stdcall arity. Run-local authored controls exercised the
real Worker success/import-failure/unchanged 20-second timeout paths, screenshot
capture, balanced trusted mouse and Left input, and the reused execution-path
controller. Pending loading and a generic 404 remain nonterminal; real launch PE,
Worker/page failures, cancellation, deadline and closed endpoints remain terminal.
These are controller controls, not a claimed emulator RED/GREEN fix.

The game/controller, browser and native supervisor closed 0, with both browser
streams at EOF, no incoming signal and `leaked:false` for tracked native identities.
The public stop observation reports stopped/nonrunning and memory released.
Nested runtime/renderer/audio ACK details were not separately collected and remain
unknown. The sole page-close event was normal browser teardown; there were zero
page/Worker exceptions and no collector errors. Auxiliary/outer ancestor failure
was not used as a lease revocation. No Boat box was created (box/state/expiry/stop
receipt all null). No extra original is authorized by this notes-only outcome.
