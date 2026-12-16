# Crusaders of Might and Magic (demo)

The [2026-12-12 fresh default-browser run](crusaders-browser-first-movement-20261212.md) reached the initial corridor and one balanced 405.77 ms forward movement, with original gfx_d3d.dll and actual software executor fallback; no runtime fix was needed.

## Original browser renderer/title/menu route verified, 2026-12-11

On source main `1cee7abbd`, a fresh headful browser with the registered original
media and default Worker/WebGL/audio accepts the offered `gfx_d3d.dll` with
balanced trusted Enter, displays the illustrated title, then reaches the stable
**Play Game / Options / Quit** menu after one balanced trusted title click.
The actual Crusaders selector is asserted before Launch on a desktop-first URL.
The live DLL table confirms the original D3D guest branch. Input drains and
the guest/render workers retire with memory released, supervisor exit 0 and
no tracked leaks. No runtime defect, code fix, menu-item selection, deeper
play or performance result is claimed. This does not isolate a cause for any
CLI observation. Details: [browser startup note](crusaders-browser-startup-20261211.md).
Evidence: `scratch/runs/crusaders-browser-startup-20261211T3084/`.

## Original software DLL title verified, 2026-12-11

A fresh supervised Node 24.18.1 registered CLI run on `7695bf48b` reached
the illustrated **Crusaders of Might and Magic Demo title** at batch
150104, personally reviewed. It used the original installation, default
batch size, guest clock, audio and headless renderer. Native mouse No at
(355,277), down 100/up 101, opened the actual `gfx_sw.dll` prompt at 102;
focused Enter down 102/up 103 selected Yes. The guest loaded original
`gfx_sw.dll`, not `gfx_d3d.dll`. This independently exercises the supported
software branch; the already working default D3D branch was not changed.

The earlier blank checkpoint at 109104 was insufficient to diagnose a stall.
In this fresh run the original texture ZIP reads reached offset `0xd5c000`
at 97570. At 100104 and 120104 the stack returns into original software
conversion code at `0x10003318`; the enclosing 640-pixel conversion's
remaining-row value decreased from 462 to 154 while source/destination
pointers advanced. The DLL calls its original `0x10005550` color conversion
for pixels and writes 16-bit results. By 150104 the title was displayed and
the native window had a painted back canvas. No API, palette, stride, pixel
decode or resource failure is demonstrated; no runtime fix is warranted.
The exact first-title batch was not sampled.

`get_flip_vsync_stat(0)` is a **cumulative flips-queued counter**, not a
current display queue length: it advanced from 2 to 6. The separately read
pending-flip flag was 1 at both samples. A pending flip therefore did not
prevent the reviewed title. The optional `ctx.gdi` probe was absent and
does not establish an empty canonical surface table. Final input was empty,
mouse buttons 0 and Enter released. The run quit at 150104 with guest,
controller and supervisor exit 0, `leaked:false`. No title click, menu,
gameplay, audio audibility or performance claim is made.

The first scope ended at 115104 after a read-only observer incorrectly used
absent `exports.g2w` instead of the controller's supported `g2w` parameter.
Controller/supervisor exit 1 and guest exit 0 are preserved; its endpoints
closed and were never reused. The independent fresh scope above completed
normally. Both scopes' 143 tracked host-source reads, all 157 WAT build
inputs and all 356 installed payload hashes pass audit against the pinned
launch sources and released2884 manifest. Both loaded module SHA-256
`c68a2157c2fd170488fdbfa549087182bf85c7ec00c5902bfea0f7fb7490e8cd`,
already retained in the 2916 run. Longest ACKs were 1816 and 1745 ms,
below the unchanged 60000-ms deadline; all steps used the default batch
budget. All recorded runtime and supervisor PIDs are absent. No media or
module copy, recovery download, guest patch or Boat box was needed.

Evidence: `scratch/runs/crusaders-software-20261211T2944/`, especially both
command journals, load-time pins, audits and supervisor receipts, the
original conversion disassembly and reviewed `fresh/02-at150104.png`.

## Window-scoped native pump acknowledgement fixed, 2026-12-11

Commit `0beea565a8800cee5e33e0fb253829305fd99952` fixes the demonstrated
coordinate-click hover barrier. Proven-empty GetMessage/PeekMessage paths
now pass the query's thread, HWND and message range through the host import,
RPC batching and optional CLI observer to the renderer. An empty query can
acknowledge only a live hovered window in the same process memory and thread,
covered by that window filter (including actual WS_CHILD descendants) and a
range admitting WM_MOUSEMOVE. Thread-only, unrelated/sibling/owned-popup,
mouse-excluding, retired, replaced and generation-mismatched cases refuse.
Unfiltered behavior and repeated PM_NOREMOVE acknowledgement remain covered.
The 30 ms hover floor, real hover dispatch, button FIFO and guest message,
keyboard and timer ordering are unchanged. This implements the emulated Win98
guest input API; it does not capture host input.

The causal native-hover regression fails against the old renderer and passes
with this change, including real callback returns before balanced DOWN/UP,
window ancestry, immutable lifetime guards and active/dormant observer
forwarding. Node 24.18.1 locked full build passes, as do the native callback,
AoE consumer, full-module Peek filter, timer/message, local input publication,
RPC batching and input poll tests. Five older source-extraction filter/timer
fixtures fail on their pre-change sources too because their imported seams
are incomplete; those are not reported as passing. Their historical filter
logic remains unchanged.

The separate successful fresh supervised native CLI run used original media,
default D3D, clock, batch size and balanced focused Yes Enter at 500/501.
The reviewed title was 105502. A single coordinate click at (320,240),
down 105512/up 105513, dispatched its actual hover at 105507 and both actual
button messages at 105514; by 105613 the queue was empty, the move was polled
and no longer pending. The main menu was reviewed at 205613, Play Game at
(132,175) led to the reviewed Knight/New Game menu at 275723, and New Game
at (158,115) loaded the reviewed hero, stone corridor, torch and HUD at
826733. Loading continued through original mesh/texture work; it was not an
input deadlock. Original media stayed unchanged, with no clock, hover timing,
renderer or guest-state bypass. This is native CLI evidence.

Brief initial 1000-batch arrow pulses dispatched both edges in one pump;
that alone did not establish held movement. Subsequent balanced 6000-batch
Left and Up holds dispatched DOWN/UP at 835845/841824 and 841824/847741,
respectively. The reviewed final view at 849933 visibly turned from the
torch wall toward a door; forward translation was not independently isolated
from that camera turn. F5 created the retained 50353-byte
`gamers\cmmquick.sav`. At 855933 all keys/buttons were released and input
was empty; after exporting that one save the run quit normally at 855934.
No deeper play or performance verdict was attempted.

The preceding scope reached both menus but ended at 598935 because a final
read-only controller query used absent `ctx.handles`; controller/supervisor
exit 1 and guest exit 0 are preserved. That endpoint closed and was never
reused. The separate fresh scope above exited 0 with `leaked:false`.
Both scopes' tracked/receiver PIDs are absent. Their load-pinned module is
`c68a2157c2fd170488fdbfa549087182bf85c7ec00c5902bfea0f7fb7490e8cd`;
139/140 tracked host reads, all 157 WAT build inputs and the already verified
356 original media hashes pass audit against the respective launch commits.
The longest successful fresh ACK was 30120 ms, below the unchanged 60000 ms
control deadline. No Boat box or media recovery was needed.

Evidence: `scratch/runs/crusaders-hover-fix-20261211T2916/`, especially
`fresh/observations.json`, `fresh/input-dispatch.txt`, the five selected
`fresh/*.png`, `fresh/cmmquick.sav`, both audit and supervisor receipts,
causal before/after regression logs and the passing locked build log.

## Default D3D title input blocked by native hover barrier, 2026-12-11

A fresh supervised Node 24.18.1 run on `e62474dd3`, with original media,
default clock/renderer and focused Yes Enter at 500/501, reproduced title
105502. Its balanced canvas click at (320,240), down 105512/up 105513, still
had **both button messages queued at 107523**. This is now a demonstrated
runtime input blocker, rather than the earlier controller observer failure.
No native menu, first world or movement was reached.

The move dequeued and entered DispatchMessageA at 105507; WM_NCHITTEST
dequeued at 105514. The renderer's pending move then had `nativePump:true`,
`polled:false`, matching live window 0x10005/generation 5, and arrival guest
time 70570354. At 107523 guest time 72206440 was well beyond the 30 ms hover
floor, physical buttons were 0 and Enter was released, but WM_LBUTTONDOWN
and WM_LBUTTONUP remained behind the hover barrier. Rendering continued to
10602 presentations with zero stale presents. Thus neither missing media,
render cessation, a held physical button nor insufficient hover time explains
this click's failure. Button dispatch was not observed.

A bounded existing native USER diagnostic sampled 64 records over ten batches:
the actual main thread alternates `PeekMessageA(hWnd=0x10005,min=0,max=0,
PM_NOREMOVE)` with removing `GetMessageA(hWnd=0,min=0,max=0)` when a message
is available; filtered peeks also return empty. Host input polls return 0
while the renderer retains the button pair. `renderer-input.js:takeInput`
requires a native idle acknowledgement for this move;
`nativeInputPumpIdle` supplies it only after the WAT USER pump calls the
host idle import. Empty window-filtered peeks deliberately do not call it.
An earlier unfiltered idle has enabled this native barrier for the window,
but its current filtered pump cannot finish the pending hover. This identifies
the incompatible hover/pump contract; it does not justify acknowledging an
arbitrary filtered query or inventing a guest-state bypass.

Protected Peek/GetMessage/blit and runtime sources remain unchanged. The
existing `test-disciples2-native-hover-pump.cjs --unit` passes on the loaded
module and explicitly reproduces this filtered-empty refusal, with unfiltered
owner exhaustion as its positive control. The source-only CLI input trace
test also passes. Resolving this contract requires a separately scoped change;
no fabricated fix, clock change or gameplay claim is published here.

Evidence: `scratch/runs/crusaders-native-20261211T2904/`, including the command
journal, scalar Map-based thread observations, bounded native USER records,
hover state, two reviewed title PNGs and supervisor exit 0/leaked false receipt.
All 158 recorded tracked source reads, 157 build inputs and 356 original media
hashes pass audit; the load-pinned module is unchanged `04160ae19f0adaf6...`,
recovered from the retained 2876 module without duplication. Longest ACK 43455 ms
is below the unchanged 60000 ms deadline. The run quit normally at 107523; all
tracked and receiver PIDs are absent. Prior failed scopes were never reused.

## Fresh default D3D title verified, 2026-12-11

On main `fc449be49a9b8c0d6d85c43acb96ad2f6884e6fe`, a fresh Node
24.18.1 registered CLI run reached the actual illustrated **Crusaders of
Might and Magic Demo title**, personally reviewed at batch 105502. It used
the original recovered 356-file installation, default clock, batch size and
headless renderer, and the original **gfx_d3d.dll** selected by focused
Enter down at 500 / up at 501. No software guest DLL, timing change,
snapshot, guest patch or automatic dialog answer was used. This is a D3D
guest / default headless GPS executor observation, not a new browser/WebGL
or playable-gameplay claim.

A read-only preload hook hashed the exact Wasm buffer returned to the loader:
SHA-256 `04160ae19f0adaf6e4857ccc02194f715e2c663bcb67fab97eeb63f7c61c3f34`,
2,755,340 bytes. It also recorded host-source reads as they loaded; all 149
tracked host-source reads match the recorded main commit. All 157 inputs in
the matching build facts match that commit, and all 356 installed payload
hashes still match the released2884 media manifest. The identical module is
already retained at `scratch/runs/starcraft-loading-20261211T2876/tested.wasm.gz`;
no duplicate module or media was copied.

Completed control requests distinguish the earlier ACK failure from a guest
stall: use 10000-batch slices through 55502, then 5000-batch slices through
105502, each with the unchanged 60000-ms ACK deadline. The longest completed
request was 45437 ms (100502 -> 105502). Texture ZIP reads advance, the main
thread executes in `uz.dll` during loading, and the Miles thread alternates
between runnable and event-wait states. By 105502 the main PC maps to original
`gfx_d3d.dll:0x10005bea`, the GPS bridge has consumed 40449 records and shown
8087 presents, with zero stale presents. Thus no post-DLL startup API/resource
blocker is demonstrated on this main; the prior single 50000-step request's
UNKNOWN completion remains a controller-limit observation. Its closed scope
was never reused. The first meaningful-frame boundary was not sampled exactly;
105502 is the verified title checkpoint.

One subsequent balanced title click was queued at 105512/105513, but by
105613 the capture still shows the title and cursor, and the trace has not
proved dispatch of the button pair. Menu access and playable input remain
unverified. A final read-only observer incorrectly called `.map` on the thread
collection; that TypeError closed the controller with exit 1 after the saved
captures (guest close reported 0). The supervisor reports `leaked:false` and
all tracked/receiver PIDs are absent. An initial stdin-closed, unstepped scope
was separately terminated (143, `leaked:false`); it was never reused. Both
failures are retained, and no new guest run followed the title verdict.

Evidence: `scratch/runs/crusaders-postdll-20261211T2896/`, including load-time
identity records, command/ACK journal, loader/scheduler/display observations,
two reviewed title captures, source/media audit and terminal supervisor receipts.
Only this note changed; no runtime fix or new build was necessary.

## Original media recovered, 2026-12-11

The missing fixture is recoverable from the public 3DO demo archived as
[Crusaders of Might and Magic Demo](https://archive.org/details/cmm_full).
Download: https://archive.org/download/cmm_full/cmm_full.exe (26,913,995 bytes),
SHA-256 `380a6c8d9a5e19cd038e288da48766b15b8ca2e2c46b78b8a515492d74de9932`;
SHA-1 `eb9e907bcbfa45068a199a4d6e032f73a23ab9e5` matches the archive metadata.
The retained installer and `RECOVERY.json` live in the registered fixture root.
No Wine, replacement executable, patched payload or preselected renderer config
was used. The original EXE is 1,077,248 bytes, SHA-256
`781442e29b1d2353ddfeea803fb4b3dbbfa81ca7436968f55c6d4b928690be70`.

Recovery uses 7z for the outer MSZip CAB, then the existing
`tools/is5-extract.js` decoder. Its stock CLI stops at `textures.zip` because
`compressedBytes` joins only two volumes. Six payloads span cabinet boundaries;
`textures.zip` spans data4 through data11 and `CaDEMOb.msh` spans data12 through
data14. The retained `recover.cjs` joins every containing volume's recorded
last fragment (or final first fragment), requires the concatenation to equal
the catalog's compressed size, decodes it with `inflateChunks`, and requires
the exact expanded size. Other files use `extractFile` unchanged. All 356
payload files total 31,993,173 bytes; 350 independently extracted by unshield
match byte for byte. All 384 members of the recovered texture ZIP pass CRC
validation. The 355 companion manifest entries use the registered guest
installation directory. The old 358-file observation has no retained complete
manifest here, so equality with that historical mounted tree is unverified.

Current-main Node 24 ordinary registered launches now load the original guest.
The EXE enumerates both `gfx_*.dll` files and deliberately prompts when there
is more than one (`0x47508b`); `0x4750a6` and `0x4750c8` compare the native
MessageBox result against IDNO=7 before choosing a renderer. In one fresh run,
focused Yes accepted balanced Enter at batches 500/501 and the guest called
LoadLibraryA("gfx_d3d.dll"). In the separate software-choice run, balanced No
mouse down/up at (355,277), batches 100/101, produced the `gfx_sw.dll` prompt;
balanced Enter at 102/103 selected its focused Yes button and the guest called
LoadLibraryA("gfx_sw.dll"). No direct dialog command or automatic DLL response
was used. These are actual guest branches, not an inference from the older
IDNO/Worker-shadow tests. The immediate API trace return line precedes deferred
modal completion and must not be read as a final asynchronous result.

The D3D run's 50,000-batch control request exceeded its 60-second ACK deadline
and closed; its completion is UNKNOWN (actual terminal batch 103973). No
subsequent command contacted that scope. An earlier stdin-closed launch was
also deliberately terminated before taking guest steps. Both native supervisor
receipts report no tracked leaks. The fresh software run completed through
109104, after original data reads advanced through the texture ZIP; its sampled
PC is in the original software DLL's RGB pixel conversion, with two queued
flips and a blank canvas (the final retained PNG is black). It was parked upon discovering a new active UT2003
browser task, to serialize execution, then closed with ordinary quit at
109104 (exit 0, supervisor leaked=false). The DLL prompt is passed, but the
requested next title/menu or playable state remains unverified. The remaining
investigation is post-load rendering/startup, not missing media or a rejected
native dialog result; no specific runtime defect has been established.

Evidence and the reproducible extraction script:
`scratch/runs/crusaders-startup-20261211T2884/` (source metadata/headers,
per-file SHA-256 manifest, extraction audit, native input commands and logs).
No startup-input defaults or runtime source changed.

## Current-main startup investigation, 2026-12-10

The bounded registered Node 24.18.1 launch
`node test/run.js --app=crusaders_mm_demo --no-build --quiet-api --max-seconds=30 --max-batches=50000`
fails before PE loading with `ENOENT` for `installed/crusaders demo.exe`.
The installed directory contains zero files; its manifest is also absent.
The native supervisor closed with exit 1 and `leaked:false`. No Wasm module,
guest dialog, DLL enumeration or title/menu transition was executed in this
run. The current prompt problem's runtime cause remains unknown.

Laptop sync requested on the messageboard: the exact complete
`test/binaries/win98-games-a-d/Crusaders MM demo-D3D/installed/` tree and
`.wine-assembly-browser.json`, including `crusaders demo.exe`, `gfx_d3d.dll`,
`gfx_sw.dll`, `uz.dll`, `mss32.dll` and the original data directories. The
historical browser run counted 358 fixture files; the missing manifest
prevents verifying today's complete mounted-file list. No substitute binary
or protection change was used.

Source review finds `MessageBoxA` calls the common native modal implementation
(`src/09a5-handlers-window.wat`), `MB_YESNO` creates IDYES=6 and IDNO=7
buttons (`src/09c3-controls.wat`), and modal completion restores the chosen
result to EAX (`src/09c3a-dialog-runtime.wat`). CLI `dlg-cmd` sends
`WM_COMMAND` to the active native modal. These are source observations, not
an execution trace of this game's enumeration or response branch. Historical
No/Yes software selection and browser Yes D3D selection below remain separate
ordinary choices; they do not justify adding automatic prompt answers.

The existing IDNO regression initially failed compilation because its helper
still referenced retired `$esp`. Migrating that helper to the current
`reg_base` stack register makes it pass: IDNO closes the modal and returns 7
despite a visible edit control competing for command 7. The existing Worker
shadow click/Enter regression also passes. This repairs regression coverage,
not the game's runtime. No guest runtime or registered configuration changed.

Evidence: `scratch/runs/crusaders-startup-20261210T2668/` (fixture audit,
ordinary launch failure and supervisor receipt, before/after focused logs).
The [performance preparation entry](../perf/crusaders-startup-preparation-20261210.md)
records the remaining route prerequisites; no timing or current menu claim.

3DO, 1999. Fixture: `test/binaries/win98-games-a-d/Crusaders MM demo-D3D`,
installed tree at `installed/` (`crusaders demo.exe`, `gfx_d3d.dll`,
`gfx_sw.dll`, `uz.dll` = Info-ZIP UnZip32 5.4, Miles `mss32.dll`;
data in `caps\`, `meshes\`, `models\`, `script\`, `textures\textures.zip`).
Image base `0x400000`, no relocations needed.

Registered as `crusaders_mm_demo`: exe `crusaders demo.exe`, the install
dir's `localFileManifest`, workingDirectory/exeGuestPath
`c:\program files\3do\crusaders of might and magic demo`. The manifest
predates a `tools/gen-win98-games-a-d-manifests.js` entry; adding one needs
a regenerate, which that tool refuses below 2 GiB of free disk.

## Route

At boot it asks "Use This DLL?" for `gfx_d3d.dll`, then `gfx_sw.dll`
(`MessageBoxA` MB_YESNO). `--input=20000:dlg-cmd:7,40000:dlg-cmd:6` picks the
software renderer. Title (any click) -> main menu (Play Game 132,175) ->
Play Game screen (New Game 158,115). Title and both menus render correctly
in software DirectDraw with its own drawn cursor.

New Game loads the level (~240k batches at the defaults) to the hero in a
stone corridor with HUD health 50 / mana 25. Held arrow keys play: Left turns
him (`keydown:37`, ~6000 batches, `keyup:37`), Up walks. Driven as a
frozen `--control` session with `tools/ctl.js` (step / click / cmd
keydown / png). Evidence: `scratch/runs/20261010T0145Z-crusaders_mm_demo-prototype-w6`.

## Fixed on the way (commit with this note)

- `VerQueryValueA` returned every ANSI string in one scratch slot. The game
  keeps `FileVersion`, queries `CompanyName`, then compares the first against
  "5.4" (`0x4cbf01`), so it read "Info-ZIP" and refused `uz.dll` ("has the
  wrong version number"). Each string now gets its own slot at half its
  UTF-16 offset.
- A fixed-address `MEM_RESERVE` past the image window (guest `0x04000000+`
  with image base `0x400000`) used to "succeed" with the literal address --
  which `$g2w` translates onto emulator tables (`$TITLE_TABLE` for
  `0x04000000`) -- or fail by accident. It now fails with
  `ERROR_INVALID_ADDRESS`, as Windows does for a range it cannot place.

## The fixed pools, and why the memory map has holes for them

`0x450ea0` reserves three pools at fixed addresses: `0x04000000` (512 KB),
`0x06000000` (0xEE1000) and `0x08000000` (1 MB), storing the results at
`[obj+0/0xc/0x18]`, then (`0x450fc0`) reserves AND commits a fourth,
`0x29040` bytes at `0x05000000` into `[esi+0x24]`, and exits(-1) quietly
if that one fails. They are not hints. The level files (`caps\CaDEMOa.cap`,
`meshes\CaDEMOa.msh`) are memory images whose embedded pointers are already
relocated to those bases: with the pools relocated into the sparse arena, the
command list at `0x58ca48` holds records like `0x0609c0e2` (= pool base
`0x06000000` + `0x9c0e2`), the texture-register caller at `0x4783ff` passes
records with a NULL name 49 times (`0x4c34f0` builds `"Textures\" + name`),
and the interpreter switch around `0x4787ae`-`0x478bac` finally calls
through a NULL vtable at `0x4cb57a` (record `0x0800e37d`, a pointer into the
`0x08000000` pool), batch ~435150 on the route above.

Guest `0x04000000`-`0x08100000` is inside the direct window, which used to
translate those four ranges onto emulator tables (window tables, the thread
cache, DX/GL tables). The fix is four `region.declare-derived`
`$GUEST_FIXED_POOL_*` holes at `(g2w 0x04000000/0x05000000/0x06000000/0x08000000)`
in `src/00-regions.wat`, so those addresses are plain guest memory through the
existing one-compare `g2w` fast path, and `VirtualAlloc` returns a fixed
request wholly inside a hole (`$guest_fixed_pool_of`). Room came from pinning
`$THREAD_CACHE_BASE` at `0x1A000000`, in a tail carved from the sparse pool
(316 -> 288 MB for every app). A 42-app coop/threads crash sweep found no
regression: `scratch/runs/20261010T0155Z-crusaders-pool-sweep-w6`. Rejected:
an app-scoped mutable `g2w-fast` bound (a global load in every translation for
every app, plus Crusaders' heap/stack on the slow path). None of the pools
overlaps the heap (`0x04100000`), stack (`0x07400000`) or thunks (`0x07500000`).

Unrelated noise seen: `\\.\ramlockC.vxd` CreateFile fails (it falls back);
loose `Textures\*.tga` misses are normal, it then reads `textures.zip`.

## Ordinary browser gameplay verified, 2026-11-02

One original invocation of the registered `crusaders_mm_demo` app reached
controllable corridor gameplay in a visible, headful browser. The ordinary
`?candidates&app=crusaders_mm_demo&no-log` route used the unchanged installed
fixture, manifest and registered defaults. At the visible native “Use This
DLL?” prompt for `gfx_d3d.dll`, the focused **Yes** button was clicked. No
software-DLL prompt followed. Title click -> Play Game -> New Game, retaining
the default Knight difficulty, reached the stone corridor; the settled HUD
read health 50 / mana 25. This run selected the **D3D guest DLL**, with the
host's default WebGL renderer. The historical CLI software route above is a
separate observation; this run establishes no both-backend parity.

Personally reviewed full-page and present-canvas captures show the hero's
heading and corridor view changing during held Left, followed by held Up
movement toward the wall. A short Left alignment exposed the corridor's
arches, then another held Up moved the hero alongside the wall toward its
decorative panel. Before, held, released and later settled captures preserve
these changes. Native keydown-to-keyup durations were 977 ms Left, 2275 ms Up,
202 ms Left, and 1753 ms Up (requested 700/2000/200/1500 ms; held-capture
overhead accounts for the longer observed holds). All 20 browser input events
were trusted, with four balanced click pairs and four balanced key pairs.
Consumed key releases followed browser keyup by 10/39/51/15 ms. Final input
inspection found an empty queue, no active input, both physical/asynchronous
arrow states false, and zero mouse buttons; the later neutral capture retained
the final location.

The final camera is very close to the ornamented wall, with an overhang
obscuring the upper scene and a leaning/raised-knee pose persisting after
release. The bounded result proves menu access, turning and movement in this
corridor; it does not establish general rendering/animation correctness,
FPS, audio, combat or full-game completion. No guest files, registered
defaults, renderer settings, guest state or clocks were altered, and no
recovery download or second original invocation was used.

Evidence: `scratch/runs/20261102-crusaders-native-browser/`, particularly
`review.json`, `retrieved/native-input.json`, `retrieved/input-state.jsonl`,
`retrieved/09-corridor-before{,-canvas}.png`, the held/released/settled pairs
for `10-left-turn`, `11-forward-movement` and `13-corridor-forward`, and
`retrieved/14-final-neutral{,-canvas}.png`. All 53 PNGs passed chunk CRC checks;
777 served-file receipts matched immutable pins. The actual gameplay page's
Wasm response was SHA-256
`307168f9e0475fd3c10f87cbc5d98f05006c6d4494d2f564381a9a0ebe289fe6`
(2,071,475 bytes). All 3,936 accepted locked-build inputs were refreshed before
execution and checked afterward, along with exact source/compiler snapshots,
`src/api_table.json`, module, installed manifest and all 358 fixture files.
The coordinator's root observed-file hashes establish local identity, not
upstream provenance. This docs-only run reused the matching accepted locked
build; it made no production changes or new build.

Immutable transfer member checks and independent SHA verification of all 123
retrieved evidence files preceded explicitly delegated shutdown of boat
`bx_226wj2x7`. Its original expiry was `2026-11-02T19:30:06.449Z`, recorded
before use; STOPPED was confirmed at `2026-11-02T18:38:31.947Z`, with scoped
remote helpers/profile absent. Controller and Chrome exited 0. The local
launch wrapper and original messageboard watcher returned 143 without an
intentional stop or a saved wrapper terminal status; the cause and remote
supervisor's raw exit status remain unknown. This monitoring limitation is
preserved rather than inferred away. The independent live disk guard stayed
running throughout transfer/runtime/retrieval, with no observed floor breach.

## Compatibility list screenshot (2026-12-15)

The compatibility page uses an earlier reviewed picture. The bounded capture commands and observations are recorded in `scratch/runs/20261215-compat-screenshots/inventory.json`.
