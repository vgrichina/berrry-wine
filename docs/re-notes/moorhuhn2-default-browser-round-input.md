# Moorhuhn 2 v1.1: current default browser route (2026-12-12)

**First round aiming remains unproved. No emulator fix was made.** One fresh
ordinary local browser run reached the title, accepted a title click and began
a landscape transition. At 12:31:55.875 UTC the existing scheduler reported
`worker thread 2 exited (unexpected-eip=0)`. The harness stopped at that first
diagnostic boundary. There was no second launch, causal candidate, name entry,
New Game selection, aiming movement, shooting, reload or extended round.
Neither instant round expiration nor input starvation was established.

Evidence: `scratch/runs/moorhuhn2-default-browser-round-input-runtime-fix-20261212T4072/`.
This is an UNKNOWN gameplay result, not a successful first-control route.

## Exact original and local recovery

The candidate is `moorhuhn-2`, registered app `moorhuhn_2`. Recovery used only
`https://archive.org/download/moorhuhn_1__2_with_addins/MH2_v1.1.7z`,
4,485,913 bytes, SHA1 `110f460d71fd2c6d45d3217ac033778f63789d7e`.
All eleven archive members were hashed. The three surviving original members
(`Moorhuhn2.exe`, `fmod.dll`, `wtnlib.dll`) matched and were preserved;
only eight missing members were written. `recover.cjs` and `fixture-before.json`
retain the recovery recipe, membership, lengths and SHA-256 pins. The browser
manifest contains original archive members only, excluding the EXE already
loaded by the registry. No generated INI, registry, save or installer output
was copied into the candidate.

The exact registered real MSVCRT and original mudGE, wtnlib, fmod, pluginpack
and FModPlugin DLLs were retained and pinned. No Moorhuhn 1 executable, other
edition or replacement runtime was introduced. The original `license.txt`
and v1.1 `Readme.htm` were read before controls. The FAQ identifies mouse
controls, left-button shooting and right-button reloading. The license forbids
program alteration and unauthorized redistribution/download hosting; this run
used the ignored local fixture and a loopback-only server. No installer or new
EULA acceptance was performed, and nothing was deployed.

## Actual route and its limits

The browser served published commit
`04a75b13e58c07d7e5678daa6ad2647a5fd631d8` from Git, with the full-build module
SHA-256 `c88fbd3c6a5fe7d0a41c56959c6417faf2d8b78746cad928f4075dc691745636`.
The delivery guard verified the actual browser fetch before use; no source
compile fallback was allowed. All compiler inputs matched the published
source. Later shared-tree changes were excluded by the pinned server.

The fresh visible Chrome profile used `defaultViewport:null`, ordinary
Launch, registered present cap 60, default WebGL renderer, 512 MiB memory,
Worker main thread and `deadlineClock:true`. Audio stayed enabled, with a
running 44,100 Hz context whose time advanced. This proves context state,
not audible quality. There were no tick, CPU capacity, backend, RAM,
optimizer, presentation-pause or audio overrides. The historical Moorhuhn 1
1 ms branch-clock benchmark was not used.

The first title click was at browser viewport (320,480), held 200 ms and
released. The normal canvas handler acquired pointer lock. The immediate
post-click metadata recorded an empty host input queue, button mask zero,
lock active, main slice yielding for vblank, and live sibling TIDs 1 and 2.
The named screenshot shows only the start of a transition: it does not prove
a playable round. The subsequent Worker 2 zero-EIP diagnostic ended the run
before any aim action. Crosshair displacement against a fixed landscape and
balanced aiming/neutralization therefore remain untested. The title click's
button release was observed; no aiming button/key was held.

Existing generic logs show Worker 2 ending with EAX zero and its ESP four
bytes below its initial stack top. That signature does not establish the
consuming transfer or a Windows ABI defect. The analogous ambiguity is
explained by the independent RET-versus-NULL-transfer controls in the
Trespasser 4068 notes; its successor owns terminal-transfer provenance work.
No packed-game inspection, disassembly, dumps, guest patch or direct DLL
procedure input was used here. No clock/queue or thread-return semantic
change is justified by these observations. Input was emulated guest input;
no host input capture or security target was involved.

## Validation and closure

Node 24.22.1, locked `tools/build.sh` and `tools/check-load-pe-callers.js`
passed before the run. The Worker input event-slot test and the cooperative
deadline, input-consumption clock-domain and service clock rate-change tests
passed. The unchanged tracked foreground-routing test failed (`0 !== 32`).
Four pre-existing **untracked local** pointer-lock fixtures also failed:
release duplication, request-failure fallback, pending cancellation and guest
replacement cancellation. Their logs and exact evaluated input pins are
retained. They are baseline observations, not RED/GREEN repair evidence or
proof of the original game's cause. No production function, tracked test,
GetAttributes A/W path, frozen policy or rejected action was changed.

The first focused harness attempt encountered occupied slot 1 and incorrectly
reused a receipt path for slot 2; the supervisor refused before a test ran.
The corrected helper uses distinct receipt paths. One screenshot's metadata
sample serialized as `undefined`; the invalid sample is retained as text,
and the immediately following `reply-3.json` is valid. These limitations are
not hidden or counted as passing observations.

The runtime lasted 70.678 seconds and closed without reconnecting to its
endpoints. Chrome exited zero, both output streams reached EOF, its task-only
profile/temp directory was removed, the loopback server closed and native
supervision reported no tracked leaks. There is no guest memory-release
acknowledgement because the failed scope was closed through browser shutdown.
No Boat box was created: box ID, state, expiry and stop receipt are null.
Publication, bounded CI observations, final process identities, original-file
reverification and the artifact inventory are retained with `result.json`
written last. The assignment ends with this documented UNKNOWN result.
