# Rainbow Six original demo intake and execution — support8088, 2026-12-18

Evidence: `scratch/runs/rainbow-six-8088-20261218/`. This task uses the
unchanged public demo privately in the Windows 98 emulator, including ordinary
guest input and API observations. No guest disassembly, game/memory patches,
DLL substitutions, trial bypasses or silent-success stubs were used.

## Measured source identity

The [earlier source note](rainbow-six-demo-source-20261202.md) established the
period invitation and historical URLs, but did not acquire the object.
A fresh local filename search found no package; direct laptop holdings remain
UNKNOWN. This task downloaded the unchanged demo-labelled
[Archive object](https://archive.org/download/TomClancysRainbowSixDemo/RainboxSixDemo.zip)
and retained its fresh metadata and response headers.

| Archive measurement | Value |
|---|---|
| Bytes | 34,403,486 |
| MD5 | `0b9a968f37ce2b9bfebcae25444aadba` |
| SHA-1 | `a82c11327cb7da20ece98a4b54b0762204c2eb00` |
| SHA-256 | `d9aebb72b3c10eed9641d4a1db28cf06df34873a33ef9ca87a2efc46345c55b6` |
| CRC32 | `fe46ab44` |

Size, MD5, SHA-1 and CRC32 match the current Archive metadata. ZIP integrity
and all 14 safe member names passed. The InstallShield data cabinet lists
2,035 files; its actual readme explicitly says **Tom Clancy's Rainbow Six DEMO**.
The original executable is PE32/i386 GUI, 4,625,920 bytes, SHA-256
`77123b570eb6bce7630af973dcee7892ec069b423934682856362ccdfa33c359`.
Its COFF header asserts 1998-08-12 21:17:28 UTC; this is not authenticated dating.
These are measured object/internal identities, **not publisher authentication**
or proof of equivalence to historical Red Storm `rsixdemo.zip`/`rsix.exe`.
The package was not replaced by retail or a different demo.

The bundled licence grants private loading/installing in section 1 and restricts
commercial exploitation, modification/reverse engineering, public display and
reuse of game material in sections 2–4. An initial draft incorrectly treated
those unrequested activities as a stop to private installation/run. The
coordinator's scope clarification was applied: ordinary private use continued;
no game assets or screenshots are published by this change. Actual licence
text is retained unchanged. No cybersecurity-risk filter rejection occurred. A final cleanup command was automatically rejected for `rm -f` style deletion of the small temporary `/tmp/rainbow8088-board-tail.txt`; that deletion was not retried and the file remains.

## Original installation and menu route

`setup8` ran the original SETUP.EXE and its actual extracted InstallShield
child, with `--spawn-processes --child-transport=memory`. The existing CLI
100000 CPU-blocks/second capacity was needed for InstallShield's fixed deadline;
no guest timer or executable was modified. Earlier bounded setup attempts and
controller failures remain recorded separately, never presented as success.

Welcome → original licence Yes → default destination → copying → Setup Complete
→ Finish produced child ExitProcess(0) and a confirmed memory delta merge
(2,048 writes, three deletions). The default game directory contains 2,036 files
and 69,462,571 bytes, including setup's uninstall record. Its executable matches
the cabinet hash. The bootstrap parent remained in preparation after the child
completed and was closed with acknowledged control Quit; no claim that the
bootstrap exited itself is made. Original setup registry values are retained.

Fresh original game launch at 512 MB: Single Player → enter campaign DEMO8088,
Recruit → Enter → Operation Steel Wind briefing → Load Plan → bundled `m01.pln`
→ Load → Next → kit selection → Next → team assignment. The next normal Next
requests the 3D planning view and fails in the software graphics allocator:
`D3D9 software: native fixed cache allocation failed`. That scope exited 1,
with both streams at EOF and no leaked processes; it is terminal.

A separate fresh run measured the boundary before entering 3D: 275 committed
sparse maps total 272,142,336 bytes, mapped-view count zero, and no render arena
allocated yet. The default 512 MB layout leaves less than the first 32 MB
contiguous render arena request. The read-only census and normal control Quit
are recorded; no guest memory writes were used to change behavior.

## Runtime provenance and recovery

The initial pull was current at `8a2e4dc4f817c346755e60f32e93614205dd1606`.
The module reused once at `scratch/runs/deus-ex-cpu-8064-20261218/control.wasm`
has SHA-256 `abfdc0b628e0760f934b660823da4d72ba866855bb1270f8104f2889dae8cd9d`,
compiled from `4152cce28d61613c7016ef59574ac4d2845124d4`. Relevant tracked
source is identical between those commits. The existing pinned Git source-view
preload excluded shared unadopted source WIP; per-process source-read manifests
and the relevant binary diff are retained. The source archive is Git, not a
copied tree.

The [recovery recipe](../perf/recipes/rainbow_six_demo/intake-8088/README.md)
records unchanged archive, installation and launch recovery. No quiet benchmark
box was created: box ID, state, expiry and stop receipt are all null.

## Concrete launch repair and mission response

The new local-only `rainbow_six_demo` APPS entry selects the existing
`bigMemory` policy (2,048 MB on this CLI), requires the complete original-file
manifest, preserves setup's original directory and registry, and leaves
DESKTOP_APPS unchanged. No renderer/guest behavior is stubbed or bypassed.
This fixes the demonstrated default-capacity blocker: the fresh registered
run allocates its first render arena successfully, with zero arena OOM events,
and proceeds through Planning → Execute → Continue Yes → original mission
loading → the action view's Okay prompt.

The original Steel Wind mission renders buildings, road, sky, team members,
weapon, minimap and unit HUD. Ordinary arrow movement and mouse look respond.
For the explicit movement comparison, no look input occurs between the named
before/after backward captures: holding Down for 1,000 batches at batch size
1,000 moves away from the wall, changes wall/road parallax and brings the
following teammate into view. The camera orientation stays fixed. This is
observed unit movement, beyond menu navigation or an animated idle scene.

A held ordinary renderer `mousedown`/`mouseup` fires the MP5: ammunition changes
from **30 to 7**. The earlier DirectInput-only button attempt left 30 unchanged;
it is retained as a negative, not claimed as firing. Mouse look was used to aim
at the wall/sky. No enemy kill, mission win or complete campaign is claimed.
No action input was sent during the actual scene-loading screens.

The game uses original default settings/key mappings. Setup ran with the
existing 100000 CPU-blocks/second capacity to meet its own deadline; the game
used the normal default service clock/CPU capacity and cooperative threads.
Batch size changes control work per step, not a guest timer patch. No clock,
software-quality, game-option or binary alteration was needed for gameplay.
The optional Voxware voice-codec warning did not stop the mission.

The first successful mission scope (`game6`) returned via Escape → Main Menu,
but an external SIGTERM reached its controller at 14:09:15 before Quit was
processed. Native termination is UNKNOWN/143, child exit 0 during cancellation,
both streams EOF, no leaks; its disk guard did not trigger. This does **not**
prove normal game closure. A separate fresh ordinary `game7` repeats the route
with a detached finite native supervisor and explicit natural child-exit
observation. These are separate process scopes; no terminal endpoint is reused.

Validation: full locked canonical-plus-owned build (`full-build3.log`, final `full-build4.log`) passes;
its module hash remains identical to the retained canonical module. The
existing `test/test-debug-game-apps.js` passes. The run-local original launch
check verifies all 2,036 installed-file hashes, exact installer registry keys,
local-only registration, larger-memory policy and unchanged desktop list.
Earlier full-build failures are retained: missing data-only callback hash review,
then the reused source-view stream emitting chunks larger than its requested
high-water mark. Correcting that run-local stream chunking allowed the ordinary
build; no production gate or budget was weakened.

Performance remains **UNREADY/preparation only**: no earned gameplay WASNAP/WARP,
restore verification or CPU timings. Large snapshot capture was not attempted
under the shared box's available RAM/disk headroom. The recipe parses as a
preparation and refuses measurement. There is no matching canonical corpus
candidate ID; evidence remains linked from these notes, not an unrelated card.

Fresh `game7` **PASS**: the complete route and the movement/firing comparisons
repeat on the unchanged original installation. Escape → Main Menu → Quit
calls the original game's **ExitProcess(0)**. Controller receipt is pass with
natural child exit 0; native supervisor exits 0, both gzip streams reach EOF
and are fsynced, no processes leak, and both weighted emulator locks release.
The native disk guard samples a minimum 1,784,889,344 bytes free. The earlier
externally terminated `game6` remains separate and UNKNOWN. Private named
captures, input queue, source-read manifest, compressed API/output logs and
receipts are retained; game assets/captures are not committed or published.
