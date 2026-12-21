# Populous: The Beginning demo (Bullfrog, 1998)

`lib/apps.js` id **`populous_tb_demo`** (localhost-only), exe
`test/binaries/candidates/populous-the-beginning-demo/extracted/popTBDemo.exe`
(software renderer, DirectDraw 640x480x8, `imageBase` 0x400000) with the bundled
`WEANETR.dll` (Bullfrog's MLDPlay network layer, origBase 0x10000000) and
`QMixer.dll` (QSound mixer, origBase 0x18000000) as app DLLs. `SFMAN32.DLL`
(SoundFont manager) is only reached through LoadLibrary and comes from the VFS.
Source: archive.org item `POPULOUS` (`POPULOUS.EXE`, WinZip SFX, md5
5328fd544622c74cc649114dd9e1fe2c). Fetch/prepare:
`node tools/fetch-candidate-corpus.js --id=populous-the-beginning-demo [--prepare]`.
The SFX holds the InstallShield 5 setup *beside* the uncompressed game tree,
so the game runs from `extracted/` without running setup. `D3DPopTBDemo.exe`
(the hardware renderer) and `DemoHW_SW_Select.exe` (the chooser) are untested.

## Registry

`popTBDemo.exe+0x41f416` reads `HKLM\SOFTWARE\Bullfrog Productions Ltd\Populous:
The Beginning (Demo)`: `InstallDrive` (only the first letter is kept, upper-cased,
at `0x7afecf`) and `InstallDirectory` (a leading `\` or `/` is stripped, at
`0x7afed0`). Missing either -> "Missing or incomplete Registry information".
`startupRegistry` sets `C:` and `\`, i.e. the game tree is `C:\`.

## Route to gameplay

```sh
node test/run.js --app=populous_tb_demo --quiet-api --control=8187 --frozen --tick-ms-per-batch=20 \
  --max-seconds=900 --max-batches=100000000
node tools/ctl.js -s :8187 step 16600            # main menu from ~15000
node tools/ctl.js -s :8187 cmd relmousemove:-2000:-2000
node tools/ctl.js -s :8187 cmd relmousemove:320:142   # game cursor onto NEW GAME
node tools/ctl.js -s :8187 cmd di-mousedown; ... step 300; ... cmd di-mouseup
```

then NO on the tutorial prompt (+0,+241), a click on the "Journey Begins"
briefing, ~60000 batches of level flyby (one OK on "I have created my
reincarnation site"), and the player has control. Evidence:
`scratch/runs/20261006T1210Z-populous_tb_demo-gameplay-w6`.

- **Input is DirectInput only, on two guest threads.** The window procedure
  (`0x4f6430` -> handler `0x49a360`) passes every mouse/keyboard message to
  DefWindowProc. Threads `0x4fb600` (keyboard) and `0x4fb9e0` (mouse) call
  `SetCooperativeLevel(NULL, DISCL_NONEXCLUSIVE|DISCL_BACKGROUND)`,
  `SetEventNotification`, then loop on `WaitForSingleObject(event, 200)` +
  `GetDeviceData(10 records)`. The mouse object is the thread parameter
  (`0x91f754` in this build); the game cursor is at `+0x20/+0x24`, starts at
  (320,240) and is clamped to the screen, so `relmousemove:-2000:-2000` parks
  it at (0,0).
- **Menu buttons need a held press** (`di-mousedown`, step ~300, `di-mouseup`):
  a down/up pair inside one game frame is not seen. In the world a long hold is
  a drag-select, so use a short press there (~25 batches).
- Camera: `keydown:37` (renderer keydown, which also feeds DI) rotates the
  world; a bare `di-keydown` did not.
- Idle at the main menu for ~2000 batches at 20 ms/batch and the game starts
  its ROLLING DEMO (loading screen, then an attract-mode level with no HUD).

## Emulator fixes this game needed (2026-10-06)

- `timeGetSystemTime` (WINMM) was unimplemented.
- **Unicode DirectPlay.** `weanetr.dll`'s `MLDPlay::AreWeLobbied`
  (`weanetr+0x10010800`) creates `CLSID_DirectPlayLobby` as
  `IID_IDirectPlayLobby3` (W, `2DB72490`, not 3A `2DB72491`) and
  `CLSID_DirectPlay` as `IID_IDirectPlay3` (W, `133EFE40`). When that failed
  the provider returned 0 instead of 0x20 ("not lobbied"), and the exe
  (`0x4cd16b`: `cmp eax, 0x20`) opened the multiplayer "CONNECTED" lobby
  screen instead of the main menu. IDirectPlay2/3 (W) now return the
  IDirectPlay4W wrapper; IDirectPlayLobby/2/3 (W) get the `IDirectPlayLobby3W`
  vtable (test: `test/test-directplay-unicode-lobby.js`).
- **DirectInput cooperative level with a NULL HWND.**
  `SetCooperativeLevel(NULL, NONEXCLUSIVE|BACKGROUND)` binds the desktop on real
  DirectInput (and in Wine); we returned E_HANDLE, so both input threads never
  acquired and `GetDeviceData` returned DIERR_NOTACQUIRED forever (no cursor,
  no clicks, no keys). Test: `test/test-directinput-device.js`.

## Known gaps

- A stale game-cursor sprite stays at (0,0) on the menu after the large park move.
- Not yet checked: browser, audio (QMixer/DirectSound), the D3D renderer, a
  full level.

## Ordinary shaman movement verified (2026-11-01)

Run `scratch/runs/20261101-populous-original-unit-control/` establishes
ordinary input-caused unit displacement, beyond the earlier mission/camera
evidence. One local original execution exited 0 after 387.674 seconds. No
download, installer, EULA replay, guest modification, or registration change.
The October run referenced above is absent from this checkout; no retained
accepted displacement result was found to reuse.

The Homeworld predecessor's fresh worker `final.txt`/`result.json` and explicit
08:33:09 UTC runtime/source/build release were both present before runtime
ownership began at 08:33:34. Actual main was
`f62e481bc9b213db9d83f1f1764266bd0bc570a3`. The accepted locked build from
`d86935e8274cd5d70a53bcc50c5d8bf5632d95c3` was reused: all 4,392 accepted
inputs and 141 prior actual reads matched. The actual loaded 2,026,995-byte
production module was SHA-256
`dd43e4a6624d2449d7133b731d687c32530f7fcf0041a69ba71a09f78c09aaf4`.
Before/after checks matched 4,444 current source/build pins, 386 original-file
and manifest pins (384 manifest entries), and all 220 actual runtime reads,
including 101 original-file reads. The copied read-only identity observer
passed actual sync/async execution, whole shared 512 MB unchanged, native and
host clock identity, and emitted late-event 10,001 checks.

Command: `node --require <run>/observe.cjs test/run.js --app=populous_tb_demo
--no-build --wasm=build/wine-assembly.wasm --quiet-api --quiet-blocks
--tick-ms-per-batch=20 --max-seconds=1200 --max-batches=200000
--control-stdin --frozen --no-close --trace-input-dispatch --png=<run>/final.png`.
Registered originals/defaults, cooperative threads, native CLI, 640x480
software capture; no batch-size override. Full commands and replies are in
`command.json`, `controls.ndjson`, and `manual-controls.ndjson`.

Reviewed route: menu at batch 14,000; New Game held click 16,450–16,750;
NO tutorial 16,900–17,200; Journey Begins 17,400–17,700; actual flyby at
24,700; reincarnation-site prompt at 54,700; OK 64,750–65,050; mission with
no FLYBY MODE label at 121,050. Inspect captures rather than assuming these
timings. A park and positive relative move queued together initially left the
cursor at the corner; a separate relative move and held menu click worked.

The installed `Guide.txt` specifies left-click to select, left-click on the
landscape to move, and right-click to deselect. Earlier world clicks produced
selection changes without the intended shaman displacement, so they are not
the accepted movement evidence. After clearing selection with an ordinary
right-click, the accepted sequence was:

- Hover the central shaman at game cursor (371,218), then left down/up at
  133,575/133,600 (25 batches). `shaman-selected.png` at 134,600 shows the
  gold selection marker and one-unit cursor indicator.
- Move the cursor by (-40,+84) to (331,302), without camera keys or scrolling.
  `shaman-destination-before.png` at 135,100 retains the shaman in the stone
  circle, feet approximately (371,234).
- Left down/up at 135,100/135,125. Read-only DirectInput ring snapshots show
  selection head/tail 41→43, cursor movement 43→45, and destination events
  45→47; retained destination words are `0x10293ab0`/`0x20293ca4`. Pending
  events are zero afterward. Schedule/MSG observations alone are not treated
  as DirectInput consumption proof.
- Reviewed intermediate captures at 136,125, 138,125 and 141,125 show the
  same selected blue shaman walking toward the foreground, approximately
  (354,254) and then (342,280). Arrival at 144,125 and settled at 147,125
  place her at approximately (332,305), beside the requested point.

`landmarks.json` compares the before/intermediate/arrival/settled images:
tree canopy `[428,328,482,363)`, hut roof `[280,392,310,415)`, and terrain
`[110,265,175,305)` each have **zero changed pixels** throughout. Stone
patches have small animation differences, retained explicitly; other followers,
smoke, water, selection markers and tooltips also animate. The fixed landmarks
and moving selected shaman establish unit movement, not camera displacement.

`verification.json`, `input-consumption.json`, `review.json`, original/source
pins, gzip runtime log, captures, and normal exit record retain the evidence.
Startup free disk was 2,349,559,808 bytes; observed minimum 2,287,992,832.
Own runtime/driver/observer/watcher PIDs, process group and new temporary
directories were absent after cleanup. Box ID/state/expiry: N/A. No claim
about audio, FPS, browser/GPU rendering, mission completion, or full playability.

## Default browser: one selected shaman move (2026-12-12)

Run `scratch/runs/populous-browser-first-unit-runtime-fix-20261212T3944/`
reached Journey Begins and proved one input-caused shaman displacement with
ordinary browser mouse input. No emulator blocker required a fix. The game
was stopped after released arrival; no spells, combat, construction, further
mission route or performance measurement was attempted.

The fresh browser served published main
`f8a5c8f6f54bb6de9d5447424cba2df7344d8dca`; all 157 compiler inputs and 264
unique served paths matched their pins. The actual compiled production module
was 2,785,838 bytes, SHA-256
`f7b6c006aa74b60e3d61e312848056b8029d731e2c3811664c870044eb00e265`.
Published source was read from Git in memory to exclude concurrent PostQuit
WIP without changing its files. The browser used the registered software EXE,
default Worker scheduling/deadline clock, original DirectInput threads and
default audio; no frozen batches, forced tick, CLI input, snapshot, camera
keys, scrolling or guest memory modification. The AudioContext was running at
22,050 Hz; audible correctness was not evaluated. This DirectDraw route did
not create a separate D3D render Worker.

The original archive matched manifest SHA-1
`abf9dcba52eac145ae5a893565ec0061c88b6210`. All 385 extracted files were
missing and were recovered unchanged without executing setup. The original
WEANETR/QMixer DLLs loaded; the original SFMAN32 DLL was served/mounted, with
its actual dynamic load unverified. A run-only VFS manifest retained the
registered `InstallDrive=C:` and single-backslash `InstallDirectory` values. No candidate
manifest/config was generated on disk, no native install ran, and no new EULA
was accepted. The recovered original `Guide.txt` is retained as
`originalGuide.txt` in the run.

Route: New Game, tutorial No, The Journey Begins briefing click,
reincarnation-site story OK, then ordinary flyby completion. The first menu
click did not advance: the initial browser pointer and guest software cursor
were offset. Subsequent ordinary mouse motion was guided by the visible
guest sprite, and the next New Game click succeeded. Coordinates were
observed afresh, not replayed from the old CLI route. `control-view.png`
still shows the flyby; `flyby-end-check.png` shows its completed state.

- `shaman-hover.png` shows the white bracket around the central blue shaman.
  One 125 ms down/up selection produced the gold selection marker and
  one-unit cursor indicator in `shaman-selected.png`.
- After moving only the pointer onto nearby open ground,
  `ground-before.png` shows her feet near viewport pixel `(406,456)`.
  One requested 120 ms ground click held for 127 ms. Read-only DI samples
  bracket its type-1/type-2 edges at ring positions 20/21; the consumer
  subsequently reached `head=tail=22`.
- `walking.png` shows the same gold-marked blue shaman near `(383,464)`;
  `arrival.png` and `settled.png` show her near `(323,526)`, 12.042 seconds
  apart, with mouse buttons zero and both host/DI queues empty. The endpoint
  lies left of the visible destination cursor near `(370,525)`: this proves
  a short commanded move and stationary arrival, without claiming exact
  destination placement or raycast accuracy.
- `landmarks.json` compares four fixed half-open viewport rectangles:
  tree canopy `[480,557,534,584)`, hut roof `[368,636,388,650)`, standing
  stone `[526,478,542,500)`, terrain `[184,558,245,584)`. Each has zero changed
  pixels across before/walking/arrival/settled, excluding camera displacement.
  Water, other followers, smoke, UI and tooltips still animate.

The document-level input observer saw trusted button downs; production
window-level capture consumed ups before that observer. Released delivery is
supported by the production input log, cleared button mask and consumed DI
up edge, rather than a claimed document-level trusted-up observation.

Normal Stop completed at 09:33:16 UTC: guest memory released, no pin, Chrome
exit 0 with both output streams at EOF, native supervisor exit 0 with no
tracked leaks, local server/profile gone and actual nonblocking emulator
slot 3 released. No Boat box was created (ID/state/expiry/stop receipt null).
Recovery-path and premature-compile harness errors and initial busy-slot
admission failures are retained; they did not launch a failed game scope.
Node 24 locked full build and focused LoadPE, real-TID 1..16 DirectInput
granularity, terminal Stop and forced-retirement checks passed. Publication
and bounded exact-commit CI observations are recorded separately in the run;
CI remains unverified unless its receipt reports completed success.

## First hut CLI scope, 5776 (2026-12-14): startup UNKNOWN

Run `scratch/runs/populous-first-hut-20261214T5776/` admitted one original
CLI scope, then stopped at its first startup failure:
`Process desktop: ETIMEDOUT`, in `ProcessDesktop`'s authority-ready handshake.
No menu, flyby, Brave selection, hut icon, placement or construction was
observed. No input or control request was sent. The original was not retried,
and the healthy 3944 browser movement evidence above remains historical.

Preparation verified archive SHA-1
`abf9dcba52eac145ae5a893565ec0061c88b6210` and all 385 extracted files against
a fresh static extraction, including the original software EXE,
WEANETR/QMixer/SFMAN32 DLLs and configuration/save payloads. There were no
extra files or candidate writes. The run-only manifest and private registry
kept the registered `InstallDrive=C:` and single-backslash `InstallDirectory`.
No installer, new agreement, substitute binary or disassembly was used.
Original Guide.txt and Readme.txt are retained in the run.

The guide's I.V and I.VI document selecting an owned Brave, selecting a
building icon, moving its white Plan beside an existing building or the
reincarnation site, and left-clicking once to place it. A partially red Plan
is invalid. Selected Braves can then be ordered onto the blueprint; they can
also build automatically. I.III documents tooltips, F1 and question-mark help.
These controls were prepared, not exercised; initial huts and autonomous
construction were not counted as player placement.

The selected source was LOCAL unpublished committed main
`4878be079e3484468302364adf1280799b769627`. A fresh read-only Git VFS compile
excluded physical foreign WIP, retaining all 171 consumed compiler/source
pins. The fresh canonical 2,840,983-byte module was SHA-256
`7e13f829ff1a5c01b8b64212a365163d9ba2d643b23b640843106fa9ec903388`.
The separate Node 24 locked physical full build passed; its identity is not
the canonical candidate's identity. The runtime ledger proves actual reads
of that module, the original EXE and committed host inputs. It does not prove
execution reached the PE entry or that the original DLLs loaded.

After 5768 announced stable helper/supervisor pins, the maintained authored
`test/test-native-owned-command-5768.cjs` passed once locally: output-role
collisions spawned zero children, preserved existing bytes/inodes and closed
partial descriptors; the real winner and failure cases retained actual waits
and both EOFs. The original used this maintained launcher at both outer and
CLI boundaries, with synchronous exclusive output reservations and persistent
claims before child creation. No Outwars controller was borrowed.

Admission had 5,416 MB available RAM and 5,466 MB free disk, took free weighted
slot 1, and used the registered 512 MiB memory/default cooperative threads,
default software CLI renderer/audio, and service clock at 5,000 blocks/s.
Frozen control was requested without tick/rate/batch/render overrides. The
primary epoch was bounded to 600 seconds plus 30 seconds cleanup; failure
closed the CLI after about 14 seconds. Startup failed before a control server
or reviewed capture was available, so effective gameplay clock/render/audio
behavior remains unverified.

CLI PID 2109010/start 106471836 exited 1 with actual close and both output
streams at EOF. Its process-desktop authority Worker had actual exit 1 and a
fulfilled terminate promise. Outer PID 2108999/start 106471829 also exited 1
with actual close/both EOF; both native receipts report `leaked:false` for
tracked identities. Slot 1's owned descriptor was closed. This is CLI
process-exit memory lifetime, not a browser Stop/memory/render/audio ACK or
successful gameplay Stop.

The committed handshake waits three seconds; the authority inherits the
run's source-view preloads. Worker bootstrap delay is a possible harness
cause, but this scope did not establish its exact cause or a Windows API
defect. No emulator source was changed. A fresh original attempt requires a
new bounded assignment; this failed scope and its endpoint are closed.
No browser, GPU/audio correctness, performance, CI or Windows parity claim
is made. No remote box was created (ID/state/expiry/stop receipt null).


## Checked inventory CLI scope, 5796 (2026-12-14): hut UNKNOWN

Run `scratch/runs/populous-inventory-hut-20261214T5796/` passed its authored
startup prerequisite and launched exactly one fresh original scope. The first
reviewed capture, at batch 40,244, already showed **ROLLING DEMO**, without
mission HUD or construction controls. One released DirectInput click and one
released Escape gesture did not return to the menu. The click's two DI edges
were consumed (head=tail=2); mouse buttons, host queue and keys were released.
The final capture still showed the rolling demo. No Brave selection, Hut
identification, white Plan, placement or construction was attempted. The scope
was closed rather than extending it or searching inputs. Hut outcome is
UNKNOWN; no guest API defect or original game fix was established.

The prerequisite used the maintained 5784 Node-only desktop fixture with the
exact planned preload order: startup observer, executed-pins, checked GitVFS,
then the maintained CLI Worker observer. Node 24.22.1 and the same source/helper
versions were used for the original. One parent Git batch populated the
checked shared inventory; authority and clients performed zero Git batches.
One authority and two clients became ready, served the namespace and retired
with three actual Worker exits and terminate-promise joins. The desktop module
SHA-256 was `0fdf2c8be551a4461d06cef23d89715d92903e845826168d9c0f82f014ea023f`
in parent and Workers. The unchanged readiness deadline remained 3000 ms.
No original PE was used by this prerequisite.

Canonical source was LOCAL unpublished committed main
`e7bc5a3d2fa5b32077f40e1b790ae2a67bd3efd3`, read through the existing
read-only GitVFS with the maintained checked inventory helper. A fresh compile
consumed 171 pinned inputs and produced the 2,840,983-byte module SHA-256
`7e13f829ff1a5c01b8b64212a365163d9ba2d643b23b640843106fa9ec903388`.
The runtime ledger proves this module and original software EXE were read;
visible game rendering establishes execution beyond startup. Original
WEANETR/QMixer/SFMAN32 bytes were read, with DLL load/DllMain logs retained.
The runtime also shows one parent Git batch and zero Worker Git batches;
parent, desktop authority and client consumed identical pinned desktop bytes.
Physical foreign WIP was excluded. The separate Node 24 PATH locked physical
full build passed, with its different module identity recorded separately.
No production source was edited.

Archive SHA-1 `abf9dcba52eac145ae5a893565ec0061c88b6210` and all 385
extracted payload files were verified against fresh static extraction before
the scope and rechecked unchanged afterward, including configuration/save
payloads; extracted extras remained zero. Guide/Readme and run-only manifest
are retained. The private C: namespace kept the registered original path and
registry values. No installer, agreement acceptance, candidate write or
copyback occurred. All 23 files in the five retained Windows 98 oracle sets
remain unchanged.

Admission recorded 5,402,570,752 available RAM bytes, 5,382,733,824 free disk
bytes and actual weighted slot 1 for the registered 512 MiB app. The original
used running registered CLI defaults: service clock at 5000 blocks/s,
cooperative threads, software DirectDraw and default CLI audio. No frozen,
tick/rate/batch/render override or snapshot was used. The existing input
schedule log labels non-real time as “batch” even under service-clock
selection; actual service rate was not independently sampled. This is no
performance or audible-correctness result.

The 600-second primary epoch plus 30-second cleanup bound was preserved.
Ordinary public CLI quit closed the original after 101.475 seconds: guest PID
2137472/start 106586858 and outer PID 2137461/start 106586852 exited 0 with
actual close and both output EOFs. All four runtime Workers (desktop and
named-event authority/client pairs) had actual exits and terminate joins.
Native receipts report no tracked leaks, tracked PIDs are absent and slot 1
was released. This proves CLI process-exit memory lifetime, without a host
Stop/memory/render/audio ACK. The board watcher separately received supervisor
SIGTERM after the original had closed; its sender is unknown, while actual
exit, both EOFs and tracked absence are retained. Preparation and canonical
compile have direct tool waits but lack native-owned-command receipts;
authored gate, original outer/guest and physical build use the maintained
all-output preflight launcher. Native process discovery remains sampled.

No original retry, browser run, CI, Windows parity or remote box is claimed
(box ID/state/expiry/stop receipt/watchdog all null). The closed 5776 startup
UNKNOWN, its frozen-setting limitation, and Outwars 5764 UNKNOWN are unchanged.

## Immediate ready-frame CLI scope, 5848 (2026-12-14): hut UNKNOWN

Run `scratch/runs/populous-early-menu-20261214T5848/` launched exactly one
new original after its authored prerequisite passed. The controller watched
the public ready line before spawn and requested PNG without waiting for
operator review. Its first public capture was **batch 6**, at file-write time
10:28:12.327969713 UTC: a blank teal 640×480 surface. Ready was observed at
10:28:12.299; the receipt completed at 10:28:12.334. The immediately following
public timing observation was batch 8, cached guest tick 3177, service clock
3377 ms, host time 10:28:12.333. This is a sequential sample two batches after
the PNG; the cached tick can lag guest readers. It is not a simultaneous
clock/frame measurement.

The next reviewed capture was batch 26,964, file-write time 10:28:27.784887020,
15.457 seconds after the first PNG. It already showed an attract-style world
without mission HUD. There was no visible ROLLING DEMO label in this image;
its precise game mode is not independently established. No main menu, owned
Brave, Hut control or white Plan was observed. Thus the delay to the **first**
capture was removed, but a sustained startup/menu observation window was not
obtained: operator/tool review still left this later gap. No gameplay input,
Escape, camera move, unit command, building selection or placement was sent.
The final neutral image at batch 63,733 still lacked construction controls.
Hut and construction remain **UNKNOWN**, with zero gestures and placements;
before/during/after placement images and cursor-aligned menu input evidence do
not exist. No game API defect was demonstrated, and there was no retry.

The prerequisite used the exact planned startup observer, per-isolate recorder,
checked GitVFS and maintained CLI Worker observer, followed by the authored
entry. The unchanged 3000 ms desktop handshake established one authority,
two clients and namespace service. Missing and truncated inherited inventories
rejected before entry. Six independent ledger/claim hashes and distinct
identities were checked before parent exit and again outside it; all five
Workers had actual exits and terminate-promise joins. Loading terminals say
`consumption-complete`, not Worker exit 0. One parent Git batch and zero Worker
Git batches were required. A small authored PNG surface used the maintained
public control transport and the same ready-frame controller; its receipt
completed eight milliseconds after ready observation. This exercised transport
and PNG capture, not the original game's menu timing. No timeout or product
loader behavior was changed. Output-role collision controls spawned no child;
the positive control had actual exit, close and both EOFs.

Canonical source was LOCAL unpublished committed main
`4c6e9e0e4e7a69e2a0c7f4189b7d1f099304f32e`. A fresh compile consumed 171
committed inputs and produced the 2,840,983-byte module SHA-256
`7e13f829ff1a5c01b8b64212a365163d9ba2d643b23b640843106fa9ec903388`.
The recorded runtime rows match 143 committed host inputs, this module,
105 original-file reads including EXE/WEANETR/QMixer/SFMAN32, and 48 physical
PNG/font read rows. All 108 physical PNG/font inputs were independently pinned
before compile, authored gate and original launch; unknown physical sources
would reject. The separate Node 24.22.1 PATH-locked physical-tree full build
and checked PE caller gate passed; that cached physical module is not the
canonical candidate. No production source was edited.

There is an additional runtime custody limitation: the named-event authority
and client had **empty terminal consumption ledgers** after forced termination.
The reused recorder adapter finalized desktop module loading only; the authored
desktop/PNG gate did not cover this different service-loading boundary. Parent
and desktop records remain readable and pinned, and all four runtime Workers
have independent actual exit 1 plus terminate joins. Full runtime consumption
across every isolate is nevertheless unproven. Empty files were preserved,
not repaired or reclassified. This gap was found during closure review, and
the original was not repeated. Recorded-row pin verification does not close it.

Archive SHA-1 `abf9dcba52eac145ae5a893565ec0061c88b6210` and all 385 extracted
files matched a fresh static extraction before launch and remained unchanged
afterward, including configuration/save payloads. Extras stayed zero; no
installer, terms acceptance, candidate/config/save/generated write or copyback
occurred. The run-only manifest and original registered registry values were
used. Guide I.V/I.VI supplied the Brave → building icon → white Plan → one
placement route; its controls were not exercised. All 23 files in the five
retained Windows 98 oracle groups remained unchanged.

Admission took weighted slot 1 with 512 MiB registered memory, normal running
service-clock defaults at 5000 blocks/s, cooperative threads and default CLI
rendering/audio. There was no freeze, clock/tick/rate override, scaling,
snapshot or attract patch. The fixed primary/cleanup bounds were 600/30 seconds
at both native boundaries. Normal public CLI quit closed guest PID
2259186/start 107012437 and outer PID 2259175/start 107012424 after about
50.5 seconds, both exit 0, actual close and both EOFs, without deadline or
signal termination. Native receipts report no tracked leaks; both PIDs are
absent and the owned slot descriptor was closed. Final public observations
show physical input up, buttons 0, keys empty, host queue 0 and DI head=tail=0.
This is process-exit memory lifetime, without separate Stop/renderer/audio ACK.
Native process discovery is sampled. Missing ole32/shell32 file warnings are
retained; no trap or API defect is attributed to them.

Preparation's first compiler command omitted the recorder-directory setting
and exited before compilation; the corrected fresh preparation passed. The
first evidence verifier had a CommonJS `module` identifier collision; later
receipt enumeration encountered its own pending receipt and an intentional
pre-spawn collision sentinel. Those review failures were preserved; final
verification selects actual closed native scopes. They caused no game replay.
The known publication obstruction is recorded separately. No CI, performance,
Windows/browser parity, audible correctness or remote box is claimed (box
ID/state/expiry/stop receipt/watchdog all null). Healthy 5796 remains closed
and hut UNKNOWN; parked Outwars scopes are untouched.

## Bounded startup sequence, 5856 (2026-12-14): menu observed, hut UNKNOWN

Run `scratch/runs/populous-startup-sequence-20261214T5856/` closed the known
5848 observation gap with a maintained public CLI PNG sampler, then closed
exactly one new original normally. This was Windows 98 guest rendering/input
compatibility observation. No runtime failure was presumed or retried.

The sampler was committed first as LOCAL main
`9853b751955aff7e5ad860e070699d2893f4f6b2`. It reserved 40 unique regular PNG
paths before spawn and started automatically when ready was observed at
10:43:17.177 UTC. Its fixed sequence nominally requested every 250 ms, with
one request in flight and a 10 second ceiling. It captured 38 frames in
9.782 seconds, totalling 12,677,962 bytes. The second request took about
844 ms; slots 2 and 3 (nominal 500/750 ms) were explicitly missed, with no
catch-up burst or inferred image. The writer had a kernel file-size limit of
1,572,864 bytes per file, bounding all 40 reserved paths to 60 MiB. There was
no guest freeze, throttle, tick/rate change or input during sampling.

| Slot | Request / receive after ready (ms, approximate) | Capture batch | Observed image |
| --- | --- | --- | --- |
| 0 | 1 / 41 | 9 | Blank teal |
| 1 | 250 / 1094 | 565 | Gray startup window over teal |
| 7 | 1750 / 1781 | 9689 | Black |
| 8 | 2000 / 2040 | 9888 | Main menu, including NEW GAME and ROLLING DEMO |
| 9 | 2250 / 2276 | 10189 | Green LOADING/Bullfrog logo on black |
| 13 | 3250 / 3283 | 11773 | World scene without mission HUD |
| 39 | 9749 / 9782 | 18725 | World scene without mission HUD |

These are discrete PNG observations, not continuous video. Actual request,
receive, capture batch and file-write nanosecond mtime are recorded separately.
The menu is visibly present in one sample and absent in the following sample;
its precise appearance/disappearance times and transition cause remain unknown.
No movie was observed and no rendering/input API defect was demonstrated.
The fresh neutral capture at batch 47,202 explicitly says **ROLLING DEMO**.
There was no current Brave/Hut/white Plan opportunity when reviewed. Zero
gameplay gestures, key guesses, placements or construction commands were sent.
The guide-backed New Game → tutorial No → Journey Begins → Brave → Hut →
white Plan route was not exercised. Hut remains **UNKNOWN**; historical
shaman movement was not counted toward this goal. No second original ran.

Before the original, the exact planned preloads and maintained sampler passed
an authored desktop/control gate with 40 ordered, changing 8×8 PNGs in
9.752 seconds. It verified six independent ledger hashes, one parent Git batch,
zero Worker Git batches, unchanged 3000 ms desktop readiness and five actual
Worker exits with terminate-promise joins. Nine authored finite controller
cases covered changing pixels/order, slow/no-overlap replies, missed slots,
late replies, I/O failure, cancellation/owned cleanup and deadlines. Node
24.22.1 PATH-locked full build under `flock /tmp/wine-build.lock` and the
checked LoadPE caller gate passed before the helper commit. No original was
used to develop the helper. See `cli-startup-frames-5856-20261214.md`.

The fresh Git-view compile consumed 171 committed inputs and produced the
2,840,983-byte module SHA-256
`7e13f829ff1a5c01b8b64212a365163d9ba2d643b23b640843106fa9ec903388`.
Actual runtime rows matched 143 committed host inputs, this module, 105
original-file reads and 48 physical PNG/font read rows. All 108 physical
PNG/font inputs were independently pinned before compilation and execution.
The separate physical build used its cached module; no clean-module claim is
made. Both late named-event Worker terminal ledgers were again empty. This
known custody gap was retained without repair or false terminal rows: all
four runtime Workers have actual exit 1 and terminate joins, while full
isolate source consumption/qualification remains unproven. Loading-terminal
`consumption-complete` is not actual exit 0. Historical scopes are not qualified
retroactively.

Archive SHA-1 `abf9dcba52eac145ae5a893565ec0061c88b6210`, all 385 extracted
files including EXE/WEANETR/QMixer/SFMAN32 and configuration/save payloads,
and zero extras were checked before/after. No installer, agreement, candidate
write, guest/save patch or copyback occurred. All 23 retained Windows 98
oracle files stayed unchanged. Selected original PNGs are retained by name,
with every sampled PNG's SHA/length and disposition in `frame-review.json`;
redundant reviewed images were removed rather than keeping a frame archive.

Admission had 5,568,987,136 available RAM bytes and 5,117,415,424 free disk
bytes, taking weighted slot 1 for the registered 512 MiB app. Runtime used
service clock 5000, frozen false, default renderer/audio/cooperative threads
and no clock/render override. Guest PID 2291862/start 107102934 and outer
2291850/start 107102922 exited 0 after about 40 seconds through ordinary
public CLI quit, with actual close/both EOFs, no signal/deadline termination,
all four Worker exits/joins and no tracked native leaks. Fixed primary/cleanup
epochs were 600/30 seconds; the slot descriptor was closed. Final public
observations show physical input up, buttons 0, empty keys/host queue and
DI head=tail=0. This is process-exit memory lifetime, without a separate
Stop/renderer/audio ACK; native discovery remains sampled.

The single strict SSH pull after the helper commit failed on foreign
`lib/host-imports.js`, `src/13-exports.wat` and `test/run.js` changes. Push
did not run; this task remains LOCAL only without another publish attempt
or foreign repair. No CI, performance, Windows/browser/audio parity or
remote box is claimed (box ID/state/expiry/stop receipt/watchdog all null).
5848/5796 and parked Outwars/frozen scopes remain unchanged.

## Guarded entry 5872 (2026-12-14): stopped before cursor alignment

Run `scratch/runs/populous-guarded-entry-20261214T5872/` reviewed the exact
5856 main-menu PNG, original guide and successful 3944 route, then stopped
at the task's cursor prerequisite. Zero original launches, menu gestures or
placements occurred; New Game and hut remain **UNKNOWN**. The first public
absolute mouse sample establishes a DirectInput reference without motion;
button edges carry no coordinates, while relative counts require confirmation
of the game's independent cursor position. White NEW GAME text alone does
not establish that alignment. 3944's first click also missed before visible
sprite-guided adjustment. No fresh alignment was proved, so no automatic
click producer or sampler extension was authored. Existing sampler/tests are
unchanged. This is not a game API failure or a new runtime qualification.
See [the bounded prerequisite review](populous-guarded-entry-5872-20261214.md)
for exact evidence and limits. Historical 5856/3944 and all parked scopes
remain unchanged.

## Live cursor 5880 (2026-12-14): consumed calibration, hut UNKNOWN

Run `scratch/runs/populous-live-cursor-20261214T5880/` launched one fresh
original after finite authored guard and matching desktop/preload gates.
At live batch 9685, read-only module-relative inspection verified this EXE's
mouse object, vtable, screen bounds and `(320,240)` coordinate pair. One
ordinary relative move `(+16,-16)` was injected at 9686; DI head/tail reached
2/2 at 9787 with the corresponding retained motion words, but the verified
coordinate pair stayed `(320,240)` through the final sampled read. Cursor
alignment remains unproven; this does not establish a relative-input defect.

Thirty-eight captures over 9.797 seconds show startup/black/Loading/Bullfrog
then world without HUD; none matched the guarded main menu. No fresh cursor
sprite displacement, New Game click, button edge, hut placement or construction
was proved. Normal public quit closed guest/outer with exit 0 and both EOFs;
all four runtime Workers actually exited and joined. All 385 original files,
archive and 23 oracle files were unchanged. The two known empty late-event
ledgers remain a custody limit. Historical 5872 stays ZERO originals and
hut UNKNOWN. See [the bounded live review](populous-live-cursor-5880-20261214.md).

## Worker 9216 prerequisite check (2026-12-19)

Current canonical main `e651c4ed66853e4cf901aebe050f32d6c0957bdc` cannot
resolve the registered ordinary companion-file set: the required local
`.wine-assembly-browser.json` is absent, although the EXE and both app DLLs
exist. The unchanged CLI `getAssetFiles` function returned actual ENOENT in
a source-only Node24 probe. No original was launched and no manifest was
generated. Tutorial YES, own-unit control, causal action and normal Quit remain
unachieved in this task. See [the precise blocker](populous-first-unit-9216-20261219.md)
and `scratch/runs/populous-first-unit-9216-20261219/prerequisite.json`.

## First-unit attempt 9224 (2026-12-19): main menu, disk-guard stop

The parent's recovered canonical manifest resolved the actual 9216 prerequisite;
all 385 media files were byte-equal to the retained original archive and the
maintained resolver passed 384 entries. One fresh canonical-main original
then reached ROLLING DEMO and, after ordinary balanced gestures and finer
batch work, the real main menu. The disk guard subsequently sent SIGTERM at
1,495,482,368 bytes free, below the 1.5 GB floor; native receipt reports no
tracked leaks. No New Game click, tutorial YES, own-unit action or normal Quit
occurred. No retry, game patch or API repair was made. See the
[route, module identity, closure and honest UNREADY preparation](populous-first-unit-9224-20261219.md).
Earlier 9216 and 6136 evidence remains unchanged.

## Tutorial scope prerequisite, 10220 (2026-12-20)

The 384-entry manifest remains intact, but a fresh locked check found only
12 of 385 expanded original files present; all 12 match and 373 are absent,
including `popTBDemo.exe` and `WEANETR.dll`. The later authorized 9328 media
retirement explains this state after the genuine 08:33 manifest recovery.
No game ran and no emulator blocker was demonstrated. This assignment forbade
re-extraction, so recovery was identified without executing it. See
[the dated check](populous-first-gameplay-10220-20261220.md) and
[the existing media recovery instructions](unused-media-recovery-9328-20261219.md).

## Restored original media and tutorial control, 10224 (2026-12-20)

Authorized recovery restored only the 373 missing Populous members; all 385
original hashes and the unchanged 384-entry manifest pass. Default registered
tutorial YES reached the selected blue shaman and ordinary ground commands
moved it against fixed scenery. Final public CLI Quit closed native exit 0
without signal/termination/leaks; natural guest-menu process exit remains
unproven. No emulator blocker or repair was established. See
[the route, recovery checks and closure limits](populous-restored-tutorial-10224-20261220.md).
