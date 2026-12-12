# Max Payne original full demo: local startup (2026-12-12)

Source history and exclusions: [full source note](max-payne-demo-source-20261202.md).
This task concerns Win98 emulator compatibility using UI, host API and renderer
observations. No guest disassembly, dumps, patches, substituted DLLs or Wine
reference behavior were used.

## Exact recovered original

Selected catalog artifact: `MaxPayneDemo1-05.exe`, downloaded from
`https://www.classicdosgames.com/files/games/remedy/MaxPayneDemo1-05.exe`.
Actual size **137,198,704 bytes**, MD5
`0a8cc6e413c6d60196b449fc327ed155`, SHA-256
`53da5b715d22dd0b4eb4eb5f7127815d074653dfc263fc4a08c6d39bb7e4dc8e`.
The size and MD5 match the selected catalog entry. That catalog hash is not a
publisher signature; equivalence to the period official/FTP mirror remains
unproven. The actual main executable resource reports file 1.0.1.0,
product 1.0.4.0 and FileVersion string `1, 0, 4, 0`, despite the catalog's
v1.05 label. These are observations of the chosen matching package, not a
claim that the resource and catalog versions agree.

`7z t` verified the outer self-extractor; `7z x` recovers the embedded MSZip
CAB (offset 168733), and `unshield x package/data1.cab` recovers the original
InstallShield payload, including `data2.cab`. The complete original
`Program_Executable_Files` group has **35 files / 176,977,155 bytes**, including
`MaxPayneDemo.exe` (4,943,872 bytes, SHA-256
`efeea10d09171d80c531905a8b7ce0973fc121ec16abe4681e11630c4f8bc002`),
eight adjacent shipped DLLs, the shipped D3D8 driver, two `.ras` data files,
help and savegame directory contents. All 35 original member hashes are in
the ignored run's `original-members.json`.

Local recovery paths:

- `test/binaries/candidates/max-payne-demo/MaxPayneDemo1-05.exe`
- `test/binaries/candidates/max-payne-demo/package/`
- `test/binaries/candidates/max-payne-demo/extracted/Program_Executable_Files/`

The shipped license was read in full. It permits personal local use and
restricts redistribution/public display; media and captures stay local. The
native installer was **not run**. This is verified original-member recovery,
not a claim of installer completion or provisioned DirectX/registry state.
No generated runtime file was written back over the original fixtures.
`maxpayne_demo` is a local-only candidate using 34 original companion members
and eight original DLL preload entries; no command-line, clock, CPU capacity,
audio, renderer, thread, game setting or save override is supplied.

## First demonstrated emulator blocker

Fresh ordinary browser startup on main `78dde651f059796866f034426c2af14d2e8784c6`
with freshly compiled canonical module
`e5548911c3122fdd5792ade72d2db3abdc5d0da557c48e7e2f2105cbc6091c27` failed before the
configuration UI: a shipped DLL initializer parked with **yield 12 / halt 4**,
and the loader reported `DLL initializer did not return: module=0xb39000`.
The failed guest scope was closed normally and its memory released before
further investigation.

Yield 12 is an emulator lazy-file-read wait. The async DLL loader already
retains its callback frame and owner across supported blocking yields, but
the production Worker's resolver admitted only critical-section waits.
The repair services the parked owning thread through the existing
`io_fill_sync` broker. It keeps the DLL gate and continuation, checks owner
retirement plus exact instance, transport, memory, TID, EIP, ESP, halt and
yield after the fill, then admits the identical public `ReadFile` retry.
The retry consumes filled bytes or a latched provider fault. No guest work,
callback or timer is skipped and no clock is advanced by this branch.

`test/test-worker-dll-io-wait.js` uses a real production Worker and authored
interpreted PE/DLL fixtures calling public `CreateFileA`, `ReadFile`,
`CloseHandle` and `GetCurrentThreadId`. The unchanged baseline Worker is RED
at the same yield/halt before provider entry. The repaired Worker is GREEN
for Win32 TIDs 1–16, two independently parked reads, exact bytes/counts,
no duplicate initializer work, a retained callback gate, caller restoration,
and provider failure. Separate guards reject stale frames/memory/instances,
changed threads/transports, retirement, failed brokers and invalid IDs.
Final RED/GREEN use the same fresh current-main wasm; baseline Worker bytes
are identical across the intervening main advance.

Evidence: `scratch/runs/maxpayne-original-startup-runtime-fix-20261212T3792/`.
Original before/after observations and final validation are recorded there;
startup progress does not qualify player-world movement or gameplay.

## Original advancement and stop

After the repair, a separate fresh ordinary launch used then-current main
`7d1a3345bd0c0e215893d4709870c18d26063fe1`, canonical module
`eea3441213766a10d303395cfa33bf914bc0d02d6601c1b7024f58df38b8b7cb`,
and the recorded owning-Worker JS delta. HEAD at actual admission matched
that pin. All 157 compiler inputs matched main. Main advanced between the
original runs (ReleaseCapture and uop ring eviction); the causal real-Worker
RED/GREEN comparison separately uses the same final module and proves the
specific resolver change.

The formerly failing DLL entry `0xb4a627` returns `EAX=1`, remaining startup
initializers complete, and the original **“Max Payne v1.05 (Demo)”**
configuration window appears with Play, Options, Parental Lock and Quit.
Its untouched video selections are Wine Assembly D3D8, 640×480×32 and
D3D Software T&L. This is the game's observed default configuration UI;
no acceleration setting was forced or changed. **Stop here: Play was not
pressed.** No player world, movement, combat, mission or performance claim.

The configuration UI is visible through the ordinary host desktop canvas.
The allocated render Worker endpoint reports `d3d9-gps`, actual WebGL1 via
ANGLE/Intel Mesa, no context loss/error, and zero rendering records/draws/
presents. This allocation does not establish a rendered D3D8 game backend.
Audio context is null at this checkpoint; audio was not disabled or changed.
Default main guest Worker/Worker backend and service/deadline clock are
preserved. The shell's default Skip intro checkbox stays untouched and the
Max Payne entry has no skip-intro recipe.

Before and after scopes both close normally: browser exit 0 with both pipe
EOFs, released guest memory, no pinned memory, closed local server/profile,
and native supervisor exit 0 / `leaked:false`. No stale endpoint is reused.
Final Node v24.18.1 locked full build passes, along with seven startup/IO/CS/
callback lifetime checks and eight refreshed actual D3D8/input/clock/host-stop/
render-lifetime checks on final current-main module. The final regression is
RED with the unchanged Worker and GREEN with the repair. Intermediate fixture
and slot-admission failures remain disclosed in `validation.json`.

## Default Play: PCM byte-rate rejection (2026-12-12, T3804)

A separate fresh registered launch pressed ordinary Play with the original
Wine Assembly D3D8 / 640×480×32 / D3D Software T&L selections untouched.
The original loading picture rendered through the actual render Worker:
`d3d9-gps`, WebGL1, ANGLE/Intel Mesa UHD 620, with nonzero draw/present records.
That is advancement beyond the earlier configuration-only checkpoint, not
player-world gameplay. Audio, Workers and the default service/deadline clock
were retained. No guest code inspection, memory patch, snapshot or settings
override was used; observations concern the emulator's public API boundary
and UI only, for local Win98 compatibility engineering.

The loading sound Worker requested a real secondary DirectSound PCM buffer:
stereo, 44100 Hz, 16 bits, four-byte frames, 88720 buffer bytes, and descriptive
`nAvgBytesPerSec=177436`. The emulator rejected it with `DSERR_BADFORMAT`
(`0x88780064`) and cleared the output pointer because 177436 differs from
44100×4=176400. The Worker then failed at EIP zero. A narrow, forwarding public
API observer reproduced the exact request/rejection immediately before the
failure and automatically closed that scope. An earlier broad trace missed
the failure notification; its subsequent observations are explicitly invalid
as advancement and retained as such in this run's evidence.

`ds_pcm_format_wa` now accepts descriptive average-byte-rate differences when
the PCM decoder fields are supported. It still validates PCM tag, nonzero
rate, mono/stereo channels, 8/16-bit samples and exact frame alignment. Buffer
storage and host playback use the actual nominal rate and frame size;
`GetFormat` derives their canonical average. Caller input is never rewritten.
This is implemented PCM playback, not an unsupported-success stub. No Windows
VM reference run or native installer verification is claimed.

`test/test-directsound-pcm-average.js` calls the public x86 COM vtables with
real TIDs 1–16 and the real host voice bridge. It checks the observed byte
rate, an independently lower metadata rate, canonical PCM, rejected decoder
formats, stdcall continuation/nonvolatile registers, canaries, immutable
caller input, actual locked PCM bytes delivered to the voice, nominal playback
rate and complete release. The matched current-main baseline has 32 failing
metadata cases; the candidate passes all 418 calls. All 157 compiler inputs
match main `423dcb33144890b123309ddfbd2d59df5eee513e` except this helper's file.
The matched baseline/candidate module hashes are `80fabb1f…` / `48a68bbf…`;
the locked Node v24.18.1 full build produces the identical candidate module.
The actual Worker DLL IO regression preserves the earlier `ea1f69e06` repair;
eight additional DirectSound, D3D8, input, clock and lifetime checks pass.

Evidence: `scratch/runs/maxpayne-play-next-runtime-blocker-fix-20261212T3804/`.
The original package and all 35 original members were reverified in place;
no download, reinstall or generated game-state rewrite occurred. The existing
resource/catalog version discrepancy and unproven publisher equivalence
remain unchanged.

The fresh after-run admitted exactly main `423dcb33144890b123309ddfbd2d59df5eee513e`
and candidate module `48a68bbf18a511629c70d924103772851425986a664ffd7f211dab5df8d675f0`.
Ordinary default Play advances past the failed buffer creation and Worker
crash: ten real host voices exist, and the exact 88720-byte replacement is
playing at 44100 Hz, stereo, 16 bits. Two read-only host voice observations
show its circular byte cursor changing from 5488 to 3104 while the audio
context advances normally. The sound Worker stays active. Rendering reaches
368 records, 96 draws and 12 presents with actual WebGL1 and no context/error.
The host voice's internal `snapshot` mode names an AudioBuffer playback mode;
no emulator snapshot was saved or restored.

**Stop at this one repaired blocker.** The loading picture remains visible;
the menu and player world are unproven. No further input, movement, combat,
mission, deeper initialization repair or performance claim. The advancement
is actual sound-buffer creation/playback and further loading renders, not a
claim that the loading UI finished. Browser and native scope both close
normally with exit 0, both browser pipe EOFs, released guest memory, no pinned
memory, removed profile/server and `leaked:false`. A concurrent AVP2
documentation-only commit lands after admission; no post-publication runtime
is claimed. Final evidence retains the original before/after pins and the
separate matched RED/GREEN proof.

## Loading follow-up and bounded granularity repair (2026-12-12, T3824/T3840)

**The requested loading advancement is not established.** A fresh registered
current-main browser run used the untouched Wine Assembly D3D8 / 640x480x32 /
D3D Software T&L configuration and ordinary Play. Five ordinary minutes still
showed Loading and twelve Presents. Both guest Workers remained live; archive
reads and real PCM playback continued. The owning main Worker's tick count
advanced 259264 → 260775 across approximately 1.527 seconds. Later public API
samples showed successful input acquisition/state/buffer reads, an advancing
sound cursor and QPC, and no new Present calls. Static Loading alone was not
classified as a clock, wait, capacity or renderer fault.

A separate fresh forwarding API observer found a specific rejected input query:
`GetProperty(mouse, DIPROP_GRANULARITY, {20,16,8,DIPH_BYOFFSET,0})` returned
`DIERR_INVALIDPARAM`. The public structure requests the mouse Z object's
smallest movement unit. The existing handler accepts only device-wide DWORD
properties. Microsoft's [GetProperty contract](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee417908(v=vs.85))
describes granularity as a read-only object property. The production browser
mouse route reports wheel increments of ±120 (`renderer-input.js:handleWheel`),
while X/Y movement uses integer mickeys.

The bounded repair implements this object-scoped property for the supported
legacy system mouse. X/Y report one mickey; Z reports 120, matching the
browser wheel producer. BYOFFSET uses the device-owned installed format map,
including reordering and omitted objects. BYID uses physical object IDs,
independently of whether the current format includes the axis. Keyboard keys
and mouse buttons do not acquire axis granularity. The supported inventory
exposes no joystick or HID-usage device; this repair adds neither. Invalid
headers/selectors and unsupported objects fail without writing property data;
DIPH_DEVICE requires dwObj zero and does not select an axis. Only the output
DWORD at +16 changes on success. SetProperty remains unable to change this
read-only property. No LastError contract or exact historical failure
precedence is inferred, and no Windows VM reference result is claimed.

Microsoft's [DIPROPDWORD description](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee416636(v=vs.85))
specifies structure sizes and selector interpretation. These documented
contracts and the emulator's real input units support the repair; 120 is the
emulated wheel's unit, not a universal value for every physical mouse.

The predecessor's public-vtable test made 375 calls on real TIDs 1–16,
with 432 failed baseline checks and none on its candidate. The completed
regression also obtains physical IDs via public GetObjectInfo, checks separate
device maps, omitted axes, real buttons/keys, a refused joystick creation,
read-only behavior, malformed headers, immutable input, output canaries and
stdcall register/stack restoration. It loads a PE through checkLoadPeEntry
and calls actual x86 COM vtables in the full production module.

A fresh original predecessor candidate run receives DI_OK with the exact
original query's dwData=120. Both its plain and candidate runs still show
Loading with twelve Presents after five ordinary minutes. Menu, player world
and movement remain unproven. This demonstrates correction of the public
query rejection and does not establish Loading causality. T3840 completes the
generic property repair without another loading run, a second emulator repair,
settings override, guest RE, patch, snapshot, native Wine run, deeper play or
performance claim.

Evidence: `scratch/runs/maxpayne-loading-next-runtime-blocker-fix-20261212T3824/`.
The initial plain scope and corrected observer scopes closed normally. One
intermediate observer failed because its own TextDecoder tried to decode a
shared buffer; its scope was closed immediately, its later capture is UNKNOWN,
and guest memory-release acknowledgement is unverified. It is not an emulator
RED. A broader startup collector was oversized by allocation-result cardinality;
its timing is excluded and a compact API summary is retained. Other fixture
preparation failures and the canceled pre-test lock wait are recorded separately.
All 35 original members and source-package pins remain unchanged. The earlier
version discrepancy, unproven publisher equivalence, local licence restrictions
and untested native installer remain in force.

Final T3840 validation: the unchanged regression makes **695 public COM calls**
on real TIDs 1–16. A same-core baseline, removing only the owned granularity
helper and dispatch branch, has **520 failed checks**; the candidate has zero.
The real browser producer also delivers X/Y counts and wheel steps of ±120
through public GetDeviceState, with pending movement retained across property
queries. The ordinary locked Node v24.18.1 full build passes (157 inputs,
310.4 MiB compiler), plus fourteen focused DirectInput/property/format-range/
host-bridge/Worker-I/O/PCM/lifetime/clock checks and the LoadPE gate. Candidate
module: e267d568ef1f80801981c0ae21b180e66c8b4889f5cc5a72784dfd45a2ad53cd.
The initial causal-preparation comparison failed on comment decoding before
compilation or emulator execution; it was corrected to use the compiler's
byte boundary for both sides. No production source changed during that correction.
All 22 native validation scopes report no leaks; all 177 tracked/receiver PID
observations are independently absent. No browser scope was opened by T3840.
Evidence: scratch/runs/maxpayne-granularity-runtime-fix-20261212T3840/.


### 2026-12-12 T3876: startup application activation reaches the main menu

The next demonstrated Loading cause was a missing USER notification. The first
normal x86 ShowWindow activation sent WM_ACTIVATEAPP(TRUE) only to the shown
window. Max Payne had already created a hidden top-level game window before
showing its configuration dialog; the hidden window received no application
activation notification. Public message forwarding, emulator window ownership
and an independent public-API fixture established this boundary without guest
code inspection. Microsoft describes application activation in
[WM_ACTIVATEAPP](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-activateapp);
the [Microsoft Windows Programmer's Reference, volume 3, page 88](https://bitsavers.trailing-edge.com/pdf/microsoft/windows_3.1/Windows_3.1_Programmers_Reference_Volume_3_Messages_Structures_and_Macros_1992.pdf#page=97)
explicitly includes every top-level window of the activated task.

The repair snapshots the other existing top-level windows on the current input
thread before the first normal x86 activation callback, including hidden,
disabled and owned popup windows. Children and message-only windows are excluded.
Real callbacks return through an invocation-owned continuation across ordinary
yields. HWND generations exclude destroyed or recycled recipients, and windows
created during delivery are outside that snapshot. The existing activation and
focus continuation follows notification delivery. This is a startup-path repair;
it does not qualify every dialog-only or cross-thread application transition.

The identical 267-check actual-core fixture has 61 failed checks on the baseline
and zero on the candidate. It exercises real TIDs 1–16, public window APIs,
callback order, repeat-show suppression, hidden/disabled/owned eligibility,
child/message-only negative controls, destruction and callback-created windows,
Sleep(0) in a later recipient, a genuine later-callback trap, a legacy cdecl
return, caller storage canaries and stdcall register/stack restoration. PE entry
is checked with checkLoadPeEntry. The trap is propagated, not converted to
completion. Baseline and candidate use the same pinned JavaScript host.

A fresh original default Play run with only this core repair reached the actual
main menu: the first menu observation was 82.3 seconds after Play, with 2,498
Presents. The selected screenshot shows Tutorial, New Game, Load, Options,
Credits and Quit. The run stopped immediately after observing that advancement;
no menu item, mission, movement or combat was attempted. The fresh plain baseline
remained at Loading with twelve Presents over its bounded ordinary window;
longer diagnostic observations retained twelve Presents while archive/audio and
charged work continued. These timings are observations, not performance results.

The original comparison pins published 8fdbd5b8e and fresh baseline module
85dfdad5849dfdc52008f6047286cd0bd48ff795675e496fe470a624cadf4d83;
the successful original uses candidate module
aaedb38c48770c940c542d7798e439de927956ec5a8d0d74557826efecf2f548.
Concurrent mouse_event changes were excluded from that comparison. The subsequent
combined-main build and regressions are separately identified in the evidence;
the original run is not relabeled as having used that later module.
All 35 original files (176,977,155 bytes) and the installer package remain
unchanged. Earlier version, publisher-equivalence, local-only and native-installer
limitations remain in force. No settings seed, loader bypass, fake API result,
guest patch, snapshot, Wine reference or clock override was used.

Evidence: scratch/runs/maxpayne-loading-runtime-blocker-fix-20261212T3876/.
All four original browser scopes closed normally with memory-release acknowledgements.
Fixture preparation failures, an initial render-artifact manifest setup failure
and an initial static region-check failure are retained separately from emulator
failures. The bounded diagnostic observer's cost is excluded from performance
claims; its first terminal reserve was incomplete, and the later narrow observer
used per-endpoint reserves. No missing or stale observation is upgraded to success.

### 2026-12-12 T3896: ordinary Tutorial, first controlled movement

A fresh browser run admitted published main `761f8ece6344b485a0c7ba9d7aaa42126974ec82`
and a newly compiled canonical module
`a3bf2c06da3a7d1bdd86a46b71fce027e681ffc9e5bfea3659376a067608ff7c`.
All 157 compiler inputs and served runtime source responses match that pin;
concurrent keyboard-worker host changes were excluded through pinned Git bytes.
Normal Play retained Wine Assembly D3D8 / 640x480x32 / D3D Software T&L,
default Workers, audio, deadline clock and browser renderer. The original
35 files / 176,977,155 bytes and source package remain unchanged.

The main menu appeared at 08:15:17 UTC with Tutorial highlighted by default.
One balanced Enter selected that visible choice. The tutorial first rendered
a cinematic close-up; that observation is not control proof. At 08:16:44 the
third-person courtyard, player and health/ammo HUD were visible. A later
stationary observation retained the same courtyard viewpoint with no held keys,
no mouse buttons and an empty input queue.

Exactly one forward `W` press followed: requested 500 ms, observed production
keydown-to-keyup interval 509.575 ms. The player/camera advanced relative to the
door, van and courtyard walls. A forwarding renderer-input observer recorded
the physical key state `0 -> 32768 -> 0`, then no held keys/buttons and an empty
queue. The moved viewpoint persisted **13.705 seconds after keyup**, with the
player's ordinary idle animation and snow continuing. These observations,
together with the paired input, establish the first controlled movement;
no guest position, registers, stack or internal game structures were inspected.
The HUD's existing weapon display is incidental; no weapon action, combat,
target interaction, bullet time, mission progress or second movement occurred.
STOP followed the persistence observation. No compatibility repair was needed
or made, and no performance claim is derived from these timings.

The first locked Node v24.18.1 full-build preflight stopped on four raw region
literals in the concurrent worker's uncommitted keyboard test, before producing
a module. That file was left untouched. A fresh pinned-source compile supplied
the game module; after the other worker corrected its test, the ordinary locked
full build passed and produced the identical canonical hash. The LoadPE caller
gate also passed. No code change or new regression test belongs to this task.

Evidence: `scratch/runs/maxpayne-first-world-runtime-blocker-fix-20261212T3896/`.
The scope closed at 08:17:32 UTC: native exit 0 / `leaked:false`, browser exit 0
with both pipe EOFs, acknowledged guest-memory release, no pin, local server
closed and temporary profile removed. Recorded process identities are checked
absent separately; unrecorded outer tool waits are not claimed. Main advanced
with a SimGolf notes-only commit during the run; this does not relabel the
admitted build. The existing resource/catalog version discrepancy, unproven
publisher equivalence, local-only media and untested native installer remain.
