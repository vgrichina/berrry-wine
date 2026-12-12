# Age of Empires II Trial

## 2026-12-05: current ordinary central-villager mouse selection blocked

A fresh normally admitted S2101 restore with its matching retained module
and current host dispatches MOVE to the central villager, but the original
balanced LEFT edges remain host-owned at 2116 (`pending=true, polled=false`).
The reviewed frame still selects Town Center and asks to select the villager.
The finite actual CLI fixture passes normal restore, both memory/global
endpoints, END/writer closure before quit and strict FULL V8/SM. No safe input
policy repair or gathering response is established. An early external SIGTERM
with unknown sender closes the sole game scope before its diagnostic save;
no gameplay WARP or CPU is qualified. See the
[current selection blocker and recovery evidence](aoe2-current-mouse-gather-gameplay-20261205.md).

## 2026-12-04: representative production WARP captured

T-797f7d86 now has a qualified `scratch/perf-suite/aoe2` capture: batches
2001–2101 span villager training through completion, with 10000 guest
milliseconds and 45 presentation events. Strict FULL replay, all mutable
globals, original boundary snapshots and exact restore/continuation checks
pass. This is a reusable historical-module capture awaiting a matched quiet
corpus batch; no CPU measurement or mouse/gathering qualification is claimed.
See [capture, identities and limits](aoe2-gameplay-perf-capture-20261204.md).

## 2026-12-04: villager production completes

The ordinary H/C Coastal route now has a reviewed completed-production
checkpoint: food 200 → 150, training 14%, then population 4/5 → 5/5 and a new
villager. Fresh retained saves at batches 1800/2201 and a 22-chunk exact
non-META completed-state roundtrip are documented in
[completed villager training](aoe2-villager-completion-20261204.md).
No emulator repair was needed; mouse selection/movement remain unqualified.

## 2026-12-02: emulator DirectPlay identity and current gameplay

The shared boot helper now provisions the existing bounded DirectPlay2/3/4 A/W
implementation with an explicitly Wine Assembly component identity. Its
DirectPlay4 compatibility file version and separate emulator product revision
pass the original post-EULA startup check through the real VERSION APIs.
Installed files remain authoritative; no guest patch or Microsoft runtime
installation is used. The maintained route reaches Trial Coastal Map, H selects
the Town Center, and C spends food and trains a villager. Corrected 100-batch
A/C/R passes memory, crossings, 19 parts, PNG and all non-META chunks. Mouse
selection/movement and perf-suite qualification remain separate requirements.
Current details, evidence and limitations:
[DirectPlay provisioning](aoe2-directplay-provision-20261202.md).

## Verified state (2026-08-26)

`binaries/shareware/aoe2/aoe2_ex/EMPIRES2.EXE` now reaches live Random Map
gameplay through the registered `aoe2` app on the same asset manifest used by
the web host. The verified frame contains villagers, a town center under
construction, explored terrain and fog, the resource bar, command panel, and
minimap. `test/test-aoe2-gameplay.js` reproduces first run and checks the frame.

## Web clean-exit cause

The old app entry mounted 25 files. It included the core DRS archives and
`language.dll`, but omitted `EBUEula.dll`. The trial loads that DLL dynamically,
so it is not listed in the EXE import table. A local CLI run could find the
sibling file from the checkout; the web VFS could not, and `EMPIRES2.EXE`
returned through `ExitProcess(0)` before creating the main game window. The
clean status made this look like a successful smoke run.

The same manifest also omitted the files enumerated only after player creation:

```text
FindFirstFile("campaign\\*.cpn")
FindFirstFile("scenario\\*.scn")
```

Both searches failed even though the trial payload ships `campaign/cam8.cpn`
(the embedded William Wallace scenarios) and the coastal-map scenarios.

## Player-name field

The new-player EDIT accepted characters but looked blank during typing. API and
surface traces showed each prefix reaching the native control and being painted
into the top-level GDI surface. The exclusive compositor subsequently placed an
opaque DirectDraw frame layer over it. AoE I uses the same subclassed-native-
EDIT arrangement and exhibited the same rendering bug.

The renderer now retains that otherwise-suppressed GDI surface and composites
only visible native-child rectangles above DirectDraw. This keeps the game
frame authoritative outside the child while making the live name and caret
visible. Retention is intentionally independent of whether the child already
exists: in browser worker mode the surface attachment can arrive before the
later `CreateWindow(EDIT)` host notification. The focused regression creates
the child after both surfaces, and the AoE II acceptance captures `Codex`
before clicking OK and rejects the old uniformly black field.

## EULA text

The trial passes RichEdit `EM_STREAMIN` an `EDITSTREAM` whose `dwCookie` is
opaque state and whose `pfnCallback` supplies `EULA.RTF`. The control shim had
treated `dwCookie` itself as a C string and ignored the callback, so the dialog
created a correctly sized but empty text box.

The edit control now invokes the documented guest callback synchronously,
streams bounded chunks, reports callback errors through `dwError`, and projects
visible RTF text into the native control while dropping formatting destinations
such as font/color tables and pictures. The real web EULA streams 6,449 bytes
and displays 4,793 visible characters. `test/test-richedit-stream-callback.js`
covers both direct-cookie compatibility and a real x86 stdcall callback.

## Camera-pan terrain rectangles

Holding a camera key into unexplored fog exposed repeated 24x32 terrain islands
in both AoE I and AoE II. They were not compositor overlays or bad texture
coordinates. DirectDraw traces identified the rectangle as the game's software-
cursor background surface:

```text
Blt render <- saved background    (restore old cursor rectangle)
Blt saved background <- render    (save new cursor rectangle)
Blt primary <- render             (present frame)
```

AoE CPU-redraws the render surface through `Lock`/`Unlock` before the first
restore. Replaying the prior frame's saved background therefore stamps obsolete
terrain onto the new world; subsequent camera motion carries each stamp across
the fog. DirectDraw now records bounded small-surface save provenance and a
per-surface CPU-write epoch. Only an exact inverse restore whose source surface
was saved before a later `Unlock` becomes a successful no-op. Same-epoch cursor
erase and non-inverse surface copies still execute normally.

The focused DirectDraw regression covers all three cases. The AoE II acceptance
also holds Left through gameplay and checks the central fog band: the broken
frame contained 1,800 colored pixels in repeated islands; the fixed CLI and web
captures contain none.

## LAN multiplayer over the virtual LAN (works 2026-10-06, 904b5e50)

`test/test-aoe2-vlan-gameplay.js` (heavy, run on a boat): seat 10.0.0.1 hosts
as "Host", seat 10.0.0.2 finds "Host's Game" and joins as "Guest", and both
lobbies list both names. Evidence `scratch/runs/20261006T1450Z-aoe2-w4-vlan`.

- **Route.** EULA Accept (161,433), Multiplayer (248,185), name field
  (335,240) + OK (259,284), Local (LAN) TCP/IP Connection (430,102); host
  Create (480,365); guest selects the list row (480,195) then Join (480,318).
- **IDirectPlay4W only.** `EnumSessions(DPENUMSESSIONS_ASYNC|AVAILABLE)` polled
  from the UI loop, `Open`, `CreatePlayer`, `GetCaps`/`GetPlayerCaps` into a
  **40-byte** stack local (a fill of 64 bytes smashed the return address),
  `GetSessionDesc(NULL, &size)` as a size probe (an unwritten size became a
  SmartHeap out-of-memory), `GetPlayerName` on the remote player, then its own
  lobby protocol over `Send`/`GetMessageCount`/`Receive`.
- **1252 bytes in W fields.** `lpszSessionName` and the player DPNAME point at
  ANSI buffers passed as UTF-16. Real DirectPlay copies W strings opaquely, so
  they round-trip; a provider that narrows to 1252 and widens back shows "?".
  The dpl/1 session record and PLAYER_ADD now carry the W units verbatim.

## Manifest and acceptance route

`lib/apps.js` now mounts 95 required files (68.8 MiB): the EULA DLL/document,
core data and fonts, the complete trial campaign media/audio, both loose trial
scenarios, and MIDI music. `requiredFiles: true` turns a missing payload file
into a launch error instead of silently exposing empty gameplay choices.

The acceptance route is:

```text
EULA Accept -> Single Player -> create player -> Random Map -> Start Game
  -> Trial Coastal Map -> OK -> live map
```

With 50,000 interpreter steps per batch and 100 ms of guest time per batch, the
first terrain-and-HUD gameplay frame is stable by batch 1600. The test requires
a 640x480 capture with a substantial green terrain region, detailed world
pixels, and the dark lower command/minimap HUD; it also rejects clean early
`ExitProcess` as a failure. It then pans from batch 1602 through 1640 and rejects
stale cursor-background rectangles in the fog.

## 2026-10-06: startup regressions and the invisible cursor

Three things had broken the trial on main, all fixed:

- **"requires DirectX 6.1a or higher".** `DirectPlayCreate` then QueryInterface
  for the Unicode `IDirectPlay4` {0AB1C530-…} returned E_NOINTERFACE (since the
  2026-09-09 QI validation). Codex's DPLAY4W-UNICODE implementation, never
  committed, was landed in 91bbc717.
- **"Could not initialize graphics system".** The game opens `data\*.drs`
  relative to its directory. The manifest's bare URLs mount at
  `C:\<basename>`, and the VFS basename fallback that used to bridge that had
  been narrowed. Subdirectory files now mount at their relative paths too
  (a87fced6).
- **The EULA Accept button** moved to about (161,433) when dialogs started
  being centred; the test clicks there now.

The in-game cursor shares AoE I's mechanism and its fix (see
`age-of-empires.md`: `GetClipper` must answer DDERR_NOCLIPPERATTACHED).

Open: on the test route the frame stops changing after batch 1600 (byte-identical
captures with full 50k-block batches and few API calls), so the camera-pan
check fails. This is independent of the cursor fix (A/B).

## 2026-10-10: frame counter, page measurement, the page-only camera jump

**Route correction.** `test-aoe2-gameplay.js` clicks the EULA at (104,415) at
batch 10; the Accept button is at (161,433) (a capture at batch 30 shows the
centred dialog), so on a fresh worktree that run sits on the EULA (288 API
calls) and only passes when an earlier capture is lying around. Clicking
(161,433) at batch 30 reaches the live map by ~1800 batches and every later
frame changes -- the "frozen after 1600" note above was the EULA, not the map.
CLI mouse coordinates on the map are in the 640x480 exclusive-transform space
(a villager at 1024-space (175,340) is clicked at (109,213)).

**Frame counter.** One drawn frame is `0x005d27e1 call 0x00444100`; inside
it `0x004441fb call 0x00444420` Blts the frame to the primary (the only Blt in
steady gameplay, all from one stack: `0x44445a <- 0x444200 <- 0x5d27e6 <-
0x5aec3e <- ... <- 0x4202cc`). `--count=0x444100,0x5d27e6,0x444420,0x44445a`
keeps all four equal (16 / 16 / 16 / 16 by batch 1700). `lib/apps.js` now
declares `aoe2.perf.logicalFrame` `{ label: 'FRAME', address: 0x00444100,
verifier: 0x005d27e6 }`. `0x4202cc` (~54k by batch 1700) is the outer loop.

**Page measurement** (headful Chrome, GPU-less 4-vCPU boat, wasm f873b89e):
2.79 / 2.81 / 2.72 FRAME/s over three ~11 s samples on the untouched live map,
verifier 1:1, ~3.6 presents/s, ~1.2-1.4M blocks/s with the guest ~90% of each
step -- CPU-bound, against ~5M blocks/s for StarCraft on the same box type.
Keyboard control works: H selects the Town Center, C queues a Villager (food
200 -> 150). Evidence `scratch/runs/20261010T0345Z-aoe2-gameplay-fps`.

**Open, page only: the camera jumps into the fog on mouse input.** Any left
click in the world view (on a villager or on empty sand), or the cursor
resting at the top-left corner, leaves the world area black while the HUD
keeps drawing; H re-centres on the Town Center and the world is back, so the
camera moved, rendering did not stop. At the click the renderer's own state
is right (`sharedRenderer._mouseX/_mouseY` 601,478 in 1024x768, no
`ClipCursor`, button mask 1 then 0). The CLI does not reproduce it: the same
villager click selects the villager and the world stays drawn. Not yet
checked: what `GetCursorPos` and the WM_LBUTTONDOWN lParam return to the guest
in the page (no API trace there), and whether the edge-scroll case is the
guest seeing (0,0) while the page has not sent a move.

**Solved (e84e3bd23): an abandoned synchronous WM_PAINT.** Game start is
`0x5ad7f0` (called from `0x5ad53b`). In order it switches the display mode
through the virtual setter `0x5b04d0` -> `0x421d60`, which suspends the draw
system (`0x489e60` from `0x421da7`: `[P+4]=0`, `P=0x086e2698`) and sets the
resume-pending flag `[0x6582fc]=1` at `0x421dd5`; then `InvalidateRect(main,
NULL, TRUE)` (`0x5ad83d`) and `UpdateWindow` (`0x5ad845` -> `0x41f640`); then
`IsIconic` (`0x5ada03`) and the cursor centring `0x48ad90`, whose branch
`0x48addf` is `SetCursorPos([obj+0x2c]/2, [obj+0x30]/2)` through
`[P+4]`. `UpdateWindow`'s WM_PAINT reaches wndproc `0x41f860` -> vtbl[0xec] =
`0x420690`, which **is AoE II's game frame** (the one with the
`timeGetTime`-at-`0x42069f` profiling): at `0x4208f2` it sees the pending
flag and resumes the draw system (`0x489ec0` from `0x420908`, clear at
`0x420969`). So the centring only reads a live surface if that paint ran to
its end. On the way, `0x4208d0` takes a once-a-second branch
(`call [eax+0x140]` at `0x4208dc`, landing `0x4208e2`) when 1000 ms have
passed since `[0x65831c]`; the CLI's batch clock rarely gets there, the page's
real clock does, and inside it the game busy-waits on `timeGetTime`. The clock
spin detector parked that wait (yield 14) inside `$wnd_send_message`'s nested
`$run`, where nothing takes the yield: 64 rounds, the paint was abandoned,
`UpdateWindow` returned, and the centring read `[P+4]=NULL` -> `SetCursorPos(0,0)`,
the edge-scroll corner. Page counts (probe `arm-aoe2-paint2.js`): the
per-second branch fires in that paint, `0x4208e2` is not reached, game start's
`UpdateWindow` landing `0x5ad84a` is, then the centring. CLI: `--lazy-ranges`
prints `[sync] ABANDONED wndproc ... msg=0xf ... yield_reason=14` right before
the centring. Fix: neither spin detector parks while `$sync_msg_depth > 0`.
Ruled out on the way: the lazily mounted `music1.mid` (eager mount, same
(0,0)), GetWindowRect, ClipCursor, uop tier, x87 fold, a second thread.
Evidence `scratch/runs/20261010T0450Z-aoe2-page-camera-jump`.

## Additional dated branch findings

These historical observations supplement the current facts above; they do not establish a new current-main runtime result.

## Frozen lazy-sync coverage attempt (2026-09-30)

`tools/bench-lazy-games.js --app=aoe2 --shipped-default` on box8 with
`build/lazy-fence-after.wasm` stops after the EULA at "requires DirectX 6.1a
or higher". The URL opt-out produces the same error. This frozen runtime
therefore does not validate the GDI EDIT/gameplay route described below;
it is not evidence of a lazy-sync regression. Investigate the static-DLL
version chain covered by `test/test-static-dx-version.js` before retrying.
The new browser helper's post-EULA route is unverified. Artifacts and limits:
[lazy-sync-game-results.md](../lazy-sync-game-results.md).

## 2026-12-01: DirectX check fails on the perf route; H437 fold live again

- At 5f3979a32 and at fix/branch-clock-exact, the `test-aoe2-gameplay` input
  route stops at AoE II's DirectX-version error on the CLI.
  - The perf sweep worked around it with a bench-only `lib/process-boot.js`
    entry, `'DPLAYX.DLL': [4, 6, 3, 518]` (DX6.1a). That entry was never
    committed: `scratch/runs/20261201-branch-clock-exact/bench-patch/`.
  - The fix belongs in the static-DLL version chain
    (`test/test-static-dx-version.js`), not in a bench copy.
- The H437 grid fill fold fires again: its matcher now accepts H467. On the
  route, the handler-437 count is 542 at head and 0 at base. Perf is in
  `age-of-empires.md` ("Branch-clock-exact perf").

## 2026-12-04: ordinary mouse gathering remains blocked

A fresh compatible 2101 restore reproduces visible villager hover while the
original left DOWN/UP remain in the host FIFO through 2201: all 82 unfiltered
peeks return messages. Fresh locked full build and unchanged consumer/hover/
callback controls pass; no safe admission repair or gathering progress is
claimed. See [mouse gathering investigation](aoe2-mouse-gathering-20261204.md).

Further [native queue ownership and reentrant empty-query evidence](aoe2-native-hover-delivery-20261204.md) preserves the original controls; no gathering repair is claimed.

[Public move identity and dispatch contract audit (2026-12-05)](aoe2-public-input-contract-20261205.md) preserves the original controls; no safe completion repair or new gathering qualification is established.

[Ordinary gather admission (2026-12-05)](aoe2-ordinary-gather-20261205T001430.md): the single 300-second exclusive budget-lock wait expired before guest execution; no new restore or gathering observation.

[Ordinary right-order attempt and normal restore (2026-12-05)](aoe2-gather-delivery-20261205T003731.md): Period selects a villager and the tree shows its gathering tooltip, but original right DOWN/UP remain host-owned through 2701; wood stays 200. Diagnostic save restores normally to 2707; no gather/delivery or safe repair is qualified.

## 2026-12-05: ordinary RIGHT consumption boundary

The preserved diagnostic2701 order stalls in the renderer's native hover gate,
before RIGHT DOWN is dequeued or native USER can retrieve it. See the
[queue-to-consumer diagnosis and bounded continuation](aoe2-input-consumption-20261205T0046.md)
for the exact route, protected-contract limits, fresh-check outcomes and closure.
Host queue retention and normal restore are not gathering progress.

## 2026-12-11: fresh ordinary villager selection and first movement

Run `aoe2-native-villager-selection-runtime-fix-20261211T3596` starts from the
original registered media, without a snapshot, state patch, clock override or
H/C selection shortcut. All 96 registered file hashes remain unchanged. The
normal default cooperative threads, sound and software renderer are retained.

The current 5,000-block/s default reproduced starvation even at Single Player:
600,000 charged blocks consumed 120,000 guest milliseconds, during which 362
unfiltered PeekMessage calls and 362 real timer dispatches never reached an
empty query. The original LEFT down/up stayed in the renderer FIFO. The owning
window's 50ms USER timer was continually due. Registered `aoe2` now uses
5,000,000 blocks/s, following the existing app CPU-capacity policy. Work remains
fully charged; timer periods, deadlines, callback delivery and native hover
completion are unchanged. An independently authored x86/USER control reproduces
the old starvation and proves a real empty query at the registered capacity,
with retained original DOWN, the hover floor and a subsequently delivered 50ms
timer. Elapsed time, MOVE dispatch and callback return still cannot acknowledge
hover by themselves; the existing deferred-consumer negatives also pass.

The faster capacity exposed a separate CLI parking defect: an observed local
WaitForSingleObject or empty GetMessage was re-entered once per batch. That
charged a polling thunk block and prevented the no-work service-idle path from
advancing to a real deadline. Both synchronous and asynchronous CLI admission
now honor the existing scheduler's blocked-wait result. Authored x86 controls
are RED before each change and GREEN after: exact finite timeout, actual event
signal, single auto-reset grant, runnable sibling and real posted message,
without executing guest instructions while parked or manufacturing completion.

The final fresh scope `proof2` follows EULA -> Single Player -> Random Map ->
Start Game -> Trial Coastal Map -> OK. Actual mapping was checked at both
800x600 menus and 1024x768 gameplay, presented on a 640x480 canvas. At batch
167040 an observed villager is at canvas (171,274). Ordinary hover produces
“Click to select this villager”; LEFT down at 168040 and up at 168340 yield
the Villager / Britons / 25/25 panel at 169340, with no pending renderer input.
ONE ordinary right-click at (350,295), batch 170340, moves that selected unit
to about (218,286) by 171340. The Town Center, trees and camera remain fixed.
The run stops at this first response, before production or economic play.

Node 24 locked full build, both new controls, original native consumer/hover
and callback-readiness controls, service-clock/audio/rate/WAT-tick tests, USER
timer starvation and the LoadPE caller gate pass. Final original quit is
acknowledged, child/controller/native and the recorded supervisor wrapper exit
0, both gzip streams reach EOF and fsync, and the native scope reports no leak.
The enclosing execution-service session later returned 143; its cause is
unknown and that outer layer is not certified as a clean exit. Earlier invalid-command,
unavailable-lock and pre-fix incomplete scopes remain recorded as such; they
are closed and their endpoints were retired. This establishes first ordinary
selection and movement, not gathering delivery, production or deeper gameplay.

## 2026-12-12: default-browser first-unit attempt parked after unknown SIGTERM

Run `aoe2-default-browser-first-unit-runtime-fix-20261212T4248` makes one
actual AoE2 launch through the public browser shell's registered `aoe2` entry,
with no launch options or app overrides. All 96 original 3596 media pins match
before and after. Default guest Worker, threads, deadline clock, audio,
renderer selection and Skip intro remain unchanged. The retained original
EULA route reaches the rendered Single Player main menu; Coastal gameplay,
villager selection and the one ground order are **not verified**.

At `2026-12-12T16:25:47.017Z` the native supervisor receives SIGTERM with
unavailable sender information, before its future deadline. Its receiver is
PID/start `1710032:91871668`, target root `1710313:91871811`; the browser
controller records the signal at `.021Z`. The attempted subsequent Single
Player command is refused locally by the closed-scope guard and never reaches
the browser. The native receipt records SIGTERM/143 and `leaked:false`; the
browser receipt records SIGKILL and both pipe EOFs. All recorded native PIDs
are absent after closure. Server/profile cleanup completes, but guest-memory
release ACK and collector flush before browser close are unknown. No stale
endpoint is contacted and no original retry is made. Enclosing-manager signal
logs are needed before another original attempt; no sender is inferred from
the subsequent supervisor forwarding audit.

Before that original, a harness mistake tried to select the absent curated
dropdown option and instead launched Notepad, which was stopped normally;
its erroneous original-invocation label is explicitly corrected in evidence.
A second pre-original admission refuses a concurrently changed support-file
pin, with zero guest launches. Both closed scopes remain recorded. The actual
AoE2 scope passes all 678 support/media/source/module hash/status checks,
three aliases and the 206 range probe. Capture-helper controls pass with
unchanged `defaultViewport:null` geometry (937x773), as do structured pageerror,
CDP caller-stack, async rejection and Worker source-identity positives and the
String-only negative. The original collector has three startup records and
no captured exception; its unflushed termination cannot certify exception
absence for the whole lifetime. The actual menu backing layer is 800x600;
world 1024x768 mapping is not reached or qualified.

This is notes only: no runtime fix, new build, protected-test rerun or CI
qualification. Served module SHA-256 is
`228edde244173e4d958bcc481cb4b7956cddbcc7097aa12530f86354f5f8544a`.
Its 158 actual compiler-input pins and source diff retain the concurrent
MoveFile4240 WIP in two WAT files, rather than claiming published-source
equivalence. Every actually served pinned file matches its preflight hash.
There is no WebGL execution, audio-quality, performance or Windows-parity
claim. The 3596 CLI proof and its native-hover, timer and parked-wait contracts
remain unchanged. No Boat box is created.
