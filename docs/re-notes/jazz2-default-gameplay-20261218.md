# Jazz2: restore the registered fixture and check normal startup — 2026-12-18

Evidence: `scratch/runs/coordinator-jazz2-default-20261218T1720Z/`.
This is Windows 98 emulator compatibility work on the original shareware.
There is no guest patch, clock change, synthetic installer output or renderer
replacement. Earlier [Jazz2 findings](jazz2-demo.md) remain separate.

## Authentic fixture recovery and metadata correction

The registered `jazz2_demo` closure had 43 of 44 files present. Its executable
still hashes to `c94745941bb4db59f3b713ae676b00ff748ee9486a86726a0b4634b65667ff67`.
Only installer-generated `uninst.j2` was missing; the old3540 retained copy was
also absent. This is missing ignored input, not a new emulator regression.

The unchanged original `J2swc123.exe` is 20,069,847 bytes, SHA-1
`5dd6c6eabe0d8f809b47dd986fc20fe06d3f4125`. A fresh normal CLI setup used the
default service clock, its real Welcome/DirectX choice/destination/links/Finish
dialogs, declined offered optional DirectX5 and Start Menu shortcuts, and kept
`C:\Games\Jazz2Sw\`. The Installation Complete screenshot was personally
reviewed. Its final OK produces actual guest ExitProcess0 at batch61021;
native0/noLeaks and both tracked PIDs absent are verified. The final pending
step's HTTP connection closes because the installer exits, not because setup
failed. An earlier nonblocking flock refusal ran no guest and is retained.

Only `.j2` output was exported, avoiding a duplicate installed asset tree.
The resulting `uninst.j2` is **5,538 bytes**, SHA-256
`d03c7242ae1fdf3b3e22d9b4e70b147231b660ce27babc8f70059c208e2c523d`:
exactly the earlier3540 authentic output. Its DDUnInst header and original
destination are checked before CREATE_NEW restores the one missing fixture.
All 43 existing registered files rehash unchanged afterward; all44 now exist.
This run does not claim independent hash verification of all56 installer
outputs: only the generated log was exported.

The existing size mirror still declared 5,420 bytes, making the build gate fail
once the authentic file returned. Commit `4de1f5469` changes exactly that key
to5,538. `gen-app-file-sizes --check` passes. The locked canonical-plus-owned
full build passes with compiler RSS376.7MB under the unchanged407.0MB gate.
The first build's415.9MB hard failure is retained; an unchanged repeat passes.
No budget was increased and no peer WIP was adopted.

## Default CLI and browser are distinct observations

The registered default arguments remain `Share1.j2l -nonetwork`. A fresh normal
CLI launch at batch10000 is black, with EIP44d317 in the previously identified
particle phase. Control Quit closes that diagnostic run with native0/noLeaks;
this is not ordinary in-game Quit. No fresh timer/renderer cause or CPU-rate
workaround is claimed.

The fresh browser selects the existing registry entry and normal Launch button.
It uses ThreadsAuto, one shared512MiB memory, normal browser clocks, app-default
quality and the existing arguments. No private app registration is injected.
It is headful Chrome with bounded disk caches and HTTP no-store, served from
canonical `4de1f5469` excluding peer WIP. The retained Myst8224 publication
module is2,875,125 bytes, SHA-256
`d48331609f0db4e3c948a1176b95ee6154f24a9aead223d21ebd5dd0b6e6669a`.
Use the authoritative `after-inputs.json` digest if reconstructing this run.

Personally reviewed captures show the checkerboard particle intro, original
logo and the real Main Menu. Two trusted Escape down/up sequences have actual
guest input log entries. Later the original automatically loads Darn Ratz;
`latest.png` visibly carries the **DEMO** banner. It proves rendering of the
attract demo, not owned movement, firing or successful New Game selection.
The queued New Game Enter remains in `browser2/command.json` unsent: there is
no corresponding command/input record before closure.

At17:34:52 the unchanged1.55GB native disk guard samples1,548,476,416 free bytes
and sends SIGTERM. Native143/noLeaks, all25 tracked PIDs absent and profile
removal are verified. The subsequent detached-frame error is a consequence of
that closure, not evidence of a guest trap. Guest/render retirement
acknowledgements are unavailable; neither normal game Quit nor gameplay is
established. Do not reconnect this closed endpoint.

The earlier `browser1` attempt failed before loading the driver because root
supplied an incorrect full Git hash; no browser or game ran. The fresh browser2
uses actual `git rev-parse` output and corrects the copied driver's extra path
depth. Those preparation errors remain retained separately.

## Remaining work

Use an adequately provisioned fresh browser window, select actual New Game
before attract mode, confirm character/difficulty, and prove owned movement
and firing plus normal Quit. Preserve the normal clocks and original assets.
No speculative timer-cancellation change follows from this work. The older
3552 Windows timer-reference request remains independent.

The [perf entry](../perf/recipes/jazz2_demo/default-20261218/README.md) is
explicitly **UNREADY**: no gameplay snapshot, restore verification, WARP or CPU
measurement. No benchmark box, FPS, audio or public-deployment claim.
