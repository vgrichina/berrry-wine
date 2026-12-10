# Crusaders demo: performance-suite preparation, 2026-12-10

App ID: `crusaders_mm_demo`. Status: preparation only; unavailable original
fixtures prevent startup verification and selection of a measured window.
No performance workload, timing, capture or replay is admitted by this entry.

The ordinary bounded registered launch fails at the missing
`test/binaries/win98-games-a-d/Crusaders MM demo-D3D/installed/crusaders demo.exe`,
before PE execution. The entire installed tree contains zero files and
`.wine-assembly-browser.json` is absent. Request the exact installed tree and
manifest from the laptop; retain the manifest and original-file hashes when
available. Do not recover with a different executable.

After sync, first observe the actual DLL names and native `MessageBoxA`
arguments. Select a visible prompt button as an ordinary user choice, trace
the returned result and subsequent DLL load, then verify the title click and
main-menu consequence. Historical No(D3D)/Yes(software) CLI inputs and the
historical browser Yes(D3D) route describe distinct choices. Batch numbers
from those runs are not calibrated for current main or the service clock.

Keep the investigation at startup/title/menu. Only a later authorized
performance task can choose a repeatable work window, save/verify a hermetic
snapshot, record a replay and measure repeated V8/SpiderMonkey work on a quiet
benchmark box. This preparation defines no batch window or expected timing.

Evidence: `scratch/runs/crusaders-startup-20261210T2668/`. See the
[app note](../re-notes/crusaders-mm-demo.md) for historical routes and the
current missing-fixture limitation. No benchmark box was created.
