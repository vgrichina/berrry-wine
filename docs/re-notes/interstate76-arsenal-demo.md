# Interstate '76 Arsenal (demo)

Activision, 1998, car combat. The demo is "3D accelerated only" (readme): its
two missions exist only for the hardware path. **Registered as
`i76_arsenal_demo` (candidate `i76-arsenal-demo`, local only), playable in
the browser** after the DirectDraw GetCaps fix (2da06701f, see below).

## Source and layout

- archive.org `Arsenal_201610`, `Arsenal.zip` (36,540,069 bytes, sha1
  c014b6e81ba1794211cf6b762045d412979345be). No licence or redistribution
  grant, so local-only.
- CD-style tree like Battlezone (same Activision engine family, see
  battlezone-demo.md): `Arsenal.exe` autorun, `Arsenal Files\Splash\` (the
  installer front end, `Strings.txt` holds its settings), an InstallShield
  `Install\` folder, and `Install\Data\`, which already is the game:
  `Nitro.exe`, `NITRO.ZFS` (19.6 MB) + `NITRO.ZIX` index, `Addon\`,
  `Miss16\` (`p09.MSN`, `t03.MSN`), `Miss8\` (only `dummy.txt`), `Smk\`
  movies, renderer `ZDX5DRAW.DLL`, and its own `smackw32`, `Strlkup`,
  `anet2`, `Nitshell` DLLs. No installer run needed; run `Nitro.exe` from
  `Install\Data`.
- `Nitro.exe` imports `Strlkup.dll`/`anet2.dll`/`smackw32.dll` and
  LoadLibrary's `NITSHELL.DLL`; declare them (`--dlls=` on the CLI) or
  `StrLookupCreate` hits `crash_unimplemented` at batch 0.

## Command line (parser 0x498d90)

- A bare token is the mission: only `t03` (I'76 Gold) or `p09` (Nitro Pack)
  are accepted (strings at 0x512c08/0x512c0c). Anything else, including no
  argument, gives "Sorry, this version of I'76 Nitro Pack will only work with
  the demo missions." -- the Splash front end passes the mission.
- `-`/`/` switches pick the renderer: `-d3d` -> `ZDX5DRAW.DLL`, `-glide` ->
  `ZGLIDE.DLL`, `-redline`, `-powervr`, `-gdi`. Each sets the renderer name
  (0x66a040) and the 3D flag `[0x53c4f0]`. Without one the game runs its
  8-bit software path: `SetDisplayMode(640,480,8)`, the intro and credits
  Smacker movies play (frames in the evidence), then mission load looks in
  `Miss8\` (empty), the "mission running" flag `[0x554d1c]` stays 0 and the
  main loop calls a NULL error hook `[0x5056b0]` (eip-zero, ~b1284). Esc during
  the movie also ends the process.

## Fixed: `-d3d t03` exited with code 5 (our GetCaps)

**Cause (fixed 2da06701f):** the caps-logging function 0x486910 calls
`IDirectDraw::GetCaps` with two stack DDCAPS whose dwSize it never sets. On
Windows that is DDERR_INVALIDPARAMS and nothing is written (the log then
prints stack garbage, which is why the "SELECTED D3D HW DESC" section reads
"None" -- a red herring). We treated an invalid dwSize as 380 and wrote 380
bytes, over the return address; the function "returned" into the CRT exit and
WinMain looked like it returned 5. Found by a block-entry trace of the last
batch (`--trace-eip-range=0x401000-0x4d0000 --trace-eip-from=1`): the caps
log's `ret` went straight to 0x4c323f. `test-directdraw-getcaps-size.js`.

The notes below were the investigation before that:

- zdx5draw initializes cleanly through our D3D: DirectDrawEnumerate,
  IDirect3D(v1) EnumDevices probe, SetDisplayMode 640x480x16, flip chain,
  IDirect3D2 EnumDevices, CreateDevice (HAL), EnumTextureFormats, viewport,
  render states. Its EnumDevices callback (`ZDX5DRAW+0x2990`) keeps devices
  whose HW desc has dwFlags != 0 (so only our HAL) and copies 0x33 dwords
  (the DX3 0xCC-byte D3DDEVICEDESC) into its own device table (stride 0x140,
  desc at +0xf0).
- Then `Nitro.exe` writes `VIDEOLOG.TXT` (0x486910; text recovered from the
  stack in `d3d-exit5-videolog-run.log`): "SELECTED D3D HW DESC CAPS" are all
  "None", and the DirectDraw driver name/desc fields are garbage. Right after,
  the code at 0x487c47 copies `dpcTriCaps` from the exe's renderer state
  (`0x622e60`, desc at +0x690; `dpcTriCaps` at `0x623558`) and requires
  `dwTextureCaps` bit 0 (PERSPECTIVE); the whole block is zero at exit, so
  WinMain returns 5.
- So the exe's copy of the selected device desc is never filled, although
  our enumeration supplies full caps (`$fill_d3d_device_desc`/`$fill_primcaps`).
  Next: find which zdx5draw export fills the exe's state (`GetFuncDesc`
  0x10001000, `CheckFunc` 0x10001060, `FirstDevice` 0x10001290 -- it bails on
  `[esi+0x20] == 0` --, `GetNumDevice` 0x10001390) and why it copies nothing;
  compare with Battlezone's `plugin\dx5draw.dll`, which reaches gameplay
  under the same emulator. Also check the garbage DirectDraw driver name in
  the log against our `DirectDrawEnumerateA` callback strings.

## Route (browser) and controls

- No input needed: logo ~58 s, intro flyover ~69 s, cockpit ~80 s (Chromium).
  The car starts facing a canyon wall: steer before throttling.
- Up throttle (the view drops to the dashboard while accelerating), Space
  fires, S starts the engine. Evidence:
  `scratch/runs/20261011T2240Z-i76_arsenal_demo-browser-gameplay-w5`.

## Registration notes

- `exe` `Install/Data/Nitro.exe`, `args: '-d3d t03'` (or `p09`), the four
  DLLs in `dlls`, working directory = the data dir.
- Controls are in `Install\Data\KEYBOARD.MAP` / `INPUT.MAP`; use the driving
  touch template (`drivingTouchControls`) with the fire key from the map.

## 2026-12-10: PIT mode 4

Programs PIT counter 0 with control 0xb8 (binary mode 4) at batch 5; that
crashed until 58fe573c4. Now a 60 s `--headless-gl --no-threads` run reaches
the in-car driving view (gauges, weapons panel, desert road). Evidence `scratch/runs/20261210T0630Z-corpus-fixes/`.

## 2026-12-12: current default browser, steering unproven; no fix

Evidence: `scratch/runs/interstate76-browser-first-driving-runtime-fix-20261212T3940/`.
Published runtime `56d20eaed92e756aa4fbb3cf202cee8399d59c9f` (runtime-identical
to launch HEAD `f8a5c8f6f`), loaded module SHA-256
`f7b6c006aa74b60e3d61e312848056b8029d731e2c3811664c870044eb00e265`.
Both fresh Chromium sessions reached the original canyon-wall cockpit without
startup input, using registered `Nitro.exe -d3d t03`, its DLLs and `c:\data`
working directory. Default guest Workers/deadline clock and running 22050 Hz
audio were observed. Default WebGL selection fell back to the software GPU
stream executor on this host; no renderer override was supplied. The passive
endpoint enumeration was empty, so no independent live executor-identity claim
is made. Audio audibility/quality was not tested.

The requested first **steering** response was **not established**. The first
821 ms balanced navigation ArrowLeft press produced a side-window glance and
returned on release. This is not steering evidence: original `INPUT.MAP` and
`KEYBOARD.MAP` distinguish `LeftArrow` steering from `GreyLeftArrow` glance.
That session was fully stopped. A fresh ordinary session received one 832 ms
balanced nonextended `Numpad4` press (trusted DOM key `ArrowLeft`, code
`Numpad4`); ordinary WM_KEYDOWN/UP with VK 37 were consumed and the queue
emptied. Its retained baseline/held/released images do not clearly show
steering while stationary at the wall. The second diagnostic incorrectly
sampled VK 100 instead of VK 37; those zeros prove no held/released VK 37
state. No additional input was sent. No throttle, firing, deeper route,
guest disassembly or memory patches were used. No generic emulator blocker
reproduced, so there is no production fix or RED/GREEN claim.

The exact original Arsenal.zip SHA-1 was verified. All 14 surviving files
matched; 144 missing original files were restored. All 158 remained unchanged
after both sessions. The missing browser manifest was served only from this
run, using the existing corpus `fileRoot`/EXE recipe; no candidate manifest,
generated configuration, installer run or new licence acceptance was written.
All served bytes are hashed. The shared `binaries/dlls/msvcrt.dll` was not
preflight-pinned; its identical served bytes from both scopes were retained
as a unique input and checked against the surviving file.

Node 24 locked full build passed with foreign shared WIP preserved; published
source was separately compiled through an in-memory Git read view and all
157 compiler-input hashes checked. LoadPE callers, public DirectInput across
real TIDs 1–16, terminal stop, forced retirement, PIT mode 4 and buffered
keyboard checks passed. An extra existing keyboard snapshot extraction test
failed before execution with `Missing function input_sync_toggle_mask`; it
was not changed. Download timeout/resume and the initial incomplete evidence
audit are also retained as harness limitations, not game failures.

Both game scopes exited normally: browser exit 0 with both output streams
closed, guest memory released without pins, local server closed, temporary
profiles removed and native supervision reporting no leaks. No remote box
was created. CI status is recorded separately in the run; local checks do
not establish CI success. The result remains a cockpit/no-fix observation
with steering unproven, not a driving qualification.

## 2026-12-13: native throttle/reverse consumed; translation unproven (5256)

Evidence: `scratch/runs/i76-causal-browser-first-driving-20261213T5256/`.
One fresh default `Nitro.exe -d3d t03` browser scope reached the canyon-wall
cockpit. Published source pin `905d2eb7496508b9eabdab1d6981b4d0149141fd`,
canonical module SHA-256
`3929c59921b0a1820da220be89352d40ca3633a96f6686125df7a56233474553`;
160 compiler inputs and compiler hashes are retained. The physical shared
checkout includes foreign/frozen WIP, preserved as a relevant binary diff;
the server served committed runtime bytes and the separately compiled module.
This does not qualify the physical shared build. Worker memory was 512 MiB,
default deadline clock/audio/backend configuration was unchanged, and
`defaultViewport:null` produced a 937×773 viewport with a 640×480 game canvas.
The private VirtualFS reported `c:\data\`. Default WebGL creation failed and
logged selection of the software executor; there is no GPU qualification.
Audio configuration was unchanged, but the sampler returned no live audio
identity, and audibility/fidelity was not evaluated.

The shipped INPUT.MAP/KEYBOARD.MAP distinguish `UpArrow` throttle from
`GreyUpArrow` glance and name `Tab` as `reverse_direction`. Before the game,
a fresh authored public Win32 PE in actual Chromium proved trusted balanced
Numpad8 → VK 38/scan 0x48/nonextended and Tab → VK 9/scan 0x0f/nonextended,
held/released GetAsyncKeyState high bits, consumed messages, an empty input
queue and real guest TIDs 1–16. LoadPE used `checkLoadPeEntry(e.load_pe(n))`.
That control and its browser/native custody exited 0.

Only two original actions were sent: Numpad8 for 483.31 ms (trusted DOM
down-to-up), then, with the car still facing the nearby wall, Tab for
458.26 ms. Both balanced message pairs were consumed with their expected
VK/scan/nonextended values; the final queue was empty. Five named frames
(idle, held, released, settled, later-neutral) were retained per action.
The visible transmission marker changed from D to R after Tab. Neither
sequence establishes causal vehicle translation: no-input arrival/drift and
cockpit/terrain bobbing already occurred, the nearby wall continued to fill
the view, and no readable numeric speed was obtained. Pixel differences
alone do not distinguish translation from camera/neutral motion. The held
frame composition also preceded the recorded host dequeue of keydown; the
later frames are after dequeue/release, without a render-producer ordering
proof. There was no third action, steering, firing, engine-start sequence,
configuration edit, guest patch or original rerun. No independent emulator
RED appeared, so there is no root fix or RED/GREEN claim.

The complete Arsenal.zip SHA-1/256 and unzip integrity were verified; all
158 extracted original files matched their archive bytes. All 57 manifest
entries and five shared DLLs (including preflight-pinned msvcrt) were checked;
all 163 media/DLL files remained unchanged afterward. The missing browser
manifest was served only from the evidence directory, using the prior
original layout recipe. No installer or new terms were involved.

Stop completed after the two actions, well before the fixed 12-minute
primary deadline plus 30-second cleanup allowance. Browser and native
primary exited 0, both browser streams closed, memory was released without
pins, the local server closed and the temporary profile was removed.
Native root PID/start `411375:100840011` has a normal terminal receipt with
no incoming signal or tracked leak. However, the enclosing launcher tool
returned 143 and its own terminal receipt is absent; sender/cause are unknown.
This outer qualification gap is retained separately from the clean native
primary, with no extra original or stale endpoint contact. No remote box,
Windows reference, CI, sustained driving or performance claim is made.

## 2026-12-13: reverse then throttle exposes road; observed retreat (5264)

Evidence: `scratch/runs/i76-reverse-gear-then-throttle-20261213T5264/`.
One fresh default original supports **backing away from the initial wall**.
Three no-input cockpit observations over about 89 seconds already showed
wall-texture drift and small hood/sight bobbing, with the wall filling the
windshield. One balanced Tab held 305.59 ms visibly moved the transmission
marker from D to R. Its down/up messages were consumed and the queue emptied;
the actual R image was reviewed before the next action. One balanced native
Numpad8 throttle held 553.61 ms then produced VK 38, scan 72, nonextended
down/up, both consumed, with an empty final queue. There was no third gameplay
input, steering, engine-start guess, firing or deeper route.

The throttle's initial released frame includes a camera dip. In settled and
later neutral frames the hood/sight return near their previous screen
positions while the curved road enters from the left, its bend becomes
exposed, and more distant wall/sky appears. This persistent change in terrain
relative to the cockpit supports retreat beyond the earlier neutral drift
and bobbing. It is an observed movement inference, with no measured physical
distance or readable numeric speed. All ten named action-phase images and
the later neutral image were reviewed. Host composition/sample timestamps
and input dequeue order are retained: held compositions follow keydown
dequeue; the immediate released compositions slightly precede keyup dequeue;
settled/later compositions follow both. Independent guest render-producer
ordering remains unproved, so fresh host screenshots are not themselves a
producer-frame receipt.

Published runtime pin `d01d531ac7083a26c6a1addd93b828775d08602c` was separately
compiled with Node 24 from 160 pinned committed inputs; canonical module
SHA-256 `3929c59921b0a1820da220be89352d40ca3633a96f6686125df7a56233474553`.
The shared physical tree includes preserved foreign/frozen WIP and is not
qualified as a clean published build. Defaults remained `Nitro.exe -d3d t03`,
`c:\data`, private VFS, 512 MiB Worker, clock/audio/renderer unchanged and
`defaultViewport:null` (937×773, logical 640×480 canvas). Default WebGL failed
and selected the software executor; no GPU or audio-fidelity claim. All 158
original files matched the pinned Arsenal.zip bytes; the 57 manifest entries
and five shared DLLs including msvcrt were pinned, and all 163 files remained
unchanged. No game/configuration/map/asset patch or new terms were involved.

The fresh authored public Win32 Chromium control passed trusted balanced
Tab/Numpad8 VK/scan/extended bits, held/released async state, consumed input,
empty queue, real TIDs 1–16 and `checkLoadPeEntry(e.load_pe(n))`; the LoadPE
callers gate also passed. An initial authored scope started before its media
metadata was ready and closed before Chrome launch; that harness failure is
retained separately. No wrong emulator operation was demonstrated, so this
is notes-only progression with no production fix or RED/GREEN claim.

Stop followed the one gear+throttle sequence and later neutral observation,
about 257 seconds into the fixed 12-minute primary plus 30-second cleanup
allowance. Native primary `435980:100919067` exited 0 with null signal,
no termination cause or tracked leak; Chrome exited 0, both streams closed,
memory released without pins, server closed and profile removed. However,
the enclosing tool returned 143, sender unknown, and the launcher terminal
receipt is missing. This is a separate unresolved qualification limit,
as in 5256, not clean whole-run acceptance or a known primary runtime failure.
Render/audio ACKs remain null (memory release is observed). No further
original or stopped-endpoint contact occurred. No remote box, Windows
reference, native CI parity, sustained driving or performance claim is made.
