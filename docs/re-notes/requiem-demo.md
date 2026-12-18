# Requiem: Avenging Angel (demo)

Cyclone Studios / 3DO, 1999, Direct3D first-person shooter. Candidate
`requiem-demo`, app `requiem_demo`, local only.

## Source and layout

- archive.org `RequiemAvengingAngel`, `reqdemo.exe` (33,610,789 bytes, sha1
  c39e826665850f038fa8dec8961cb0a5b3eb9653), an InstallShield 5
  self-extractor. 7z opens it to `data1.hdr` plus `data1..data5.cab`, one file
  group, "Critical Files" (659 files).
- `unshield` 1.5 fails two files that span volumes, `Art\HW\ReqArt3D.art`
  (4.3 MB, the hardware art) and `maps\demopp3.jam`, and exits 1.
  `tools/is5-extract.js` joins the volumes and extracts all 659. The fetcher
  now falls back to is5-extract when unshield fails, not only when unshield is
  missing.
- The tree is copied to `installed/requiem` (guest `c:\requiem`).
  `Requiem.exe` is a launcher: it reads the "current hardware configuration"
  from the registry (written by `Config.exe`) and starts `ReqDemo_D3D.exe`,
  `ReqDemo_3Dfx.exe` or `ReqDemo_SW.exe`. The app runs `ReqDemo_D3D.exe`
  directly. No registry and no config needed.
- Miles (`mss32.dll`) and `Atl.dll` sit beside it.

## Route (headless, `--batch-size=100000`)

- About batch 200: the title screen (3DO legal text). It idles in a
  `PeekMessage`/`timeGetTime`/`IsLost` loop, about 40k API calls per batch;
  that is the wait, not a hang.
- Click 320,240: main menu (single Player 430,102; options; info; quit).
- single Player: Load Game / New Game (New Game about 300,345), with a
  difficulty drop-down (Purgatory).
- New Game: a scrolling text briefing. Once the text has scrolled off it
  shows a grid of "P" glyphs and waits. Click 320,240 to start the level.
  Don't press Enter: in this game Enter opens the console, which swallows the
  keys.
- About batch 2600: gameplay in the sewer (combat shotgun, 60 shells).
- Verified headless: Up walks forward (into the water, health falls), Left
  turns, Left Ctrl fires (shells 60 -> 57 per shot, 27 after a hold).

## Controls (Readme.txt default keymap)

Arrows forward/back and rotate, S/F sidestep, Space jump, C crouch, Left Ctrl
or left mouse fire, right mouse bound power, Tab talk/activate, W/Q cycle
weapons, 1-7 weapons, A angelic powers menu, F1 journal, F5/F6 quick
save/load, Enter console, Esc menu. The touch layout uses these keys; menus
take ordinary taps.

Browser 844x390: taps reach gameplay, the dpad walks forward (a tutorial hint
fires), Fire shoots (shells 60 -> 54).

## Not checked

Audio (Miles), the 3Dfx and software renderers, mouse look, angelic powers.

## 2026-12-10: DirectX version check

`ReqDemo_D3D.exe` around 0x464640-0x4647c8 reads HKLM\Software\Microsoft\DirectX
`Version` and strstr's it against "4.07"/"4.7" down to "4.03"/"4.3"; anything
else (including the 9.0c default "4.09.00.0904") reads as "Sorry, DirectX 6 or
later is required." lib/apps.js gives it `Version` "4.07.00.0700" via
`startupRegistry` (bbfafec74); it then reaches its title screen. Evidence `scratch/runs/20261210T0630Z-corpus-fixes/`.

## 2026-12-12: browser level-loading texture rejection

Fresh Chrome, the registered `requiem_demo`, original `ReqDemo_D3D.exe`,
ordinary Single Player / New Game / default Purgatory, full scrolling briefing
and a center click reached a main guest Worker `unreachable` during level
loading on published main `cce689c72`. The existing DirectX registry setting
above was preserved. No launcher, installer execution or configuration change
was needed.

Built-in API tracing and an emulator exception stack identified
`IDirect3DDevice3_DrawPrimitive` -> `$d3g_draw` -> `$d3g_decline`, texture-upload
reason 1. The device had color keying enabled and linear mip filtering selected;
state 144 was untouched. The renderer rejected that combination before checking
whether the texture actually supplied more than one image.

The generic `$d3g_texture` fix applies the unresolved keyed inter-level filtering
guard after enumerating the validated images. A single image uses the existing
base-image filtering/key rejection path; actual multi-image chains with state
144 FALSE or untouched retain their rejection. This does not establish a Windows
default for state 144 or resolve its multi-level filtering contract.

`test/test-d3dim-keyed-single-level-mip-filter.js` uses real surface/state/draw
handlers through test exports, actual shared process storage, TIDs 1..16 and
guarded inputs/outputs. The unchanged core accepts MIP NONE but traps on the
same single-image keyed texture with MIP POINT. The changed core passes all 96
keyed/opaque pixel observations with NONE, POINT and LINEAR. This is a handler
fixture, not a guest x86 COM ABI or Windows parity test. The existing keyed mip
chain regression also passes, including the retained FALSE-mode rejection.

With only that renderer change, the original repeated the ordinary route and
reached the textured sewer world, crosshair, weapon and health/ammunition HUD.
Stopped there with **no gameplay keys, turn, walking or firing**: this run took
the blocker-fix route. Default Worker execution, audio, deadline clock and
renderer settings remained enabled. Software execution was the browser's
automatic fallback; no backend was forced. AudioContext was running at 22050 Hz;
sound quality and full Windows parity were not evaluated.

Evidence: `scratch/runs/requiem-current-browser-runtime-blocker-fix-20261212T3856/`.
Baseline module SHA-256 `96523c8d7644aa4f84a130f36cfabd2176e64aaa967c9b546696cbdf7dd67d9b`;
candidate `85dfdad5849dfdc52008f6047286cd0bd48ff795675e496fe470a624cadf4d83`.
All 659 originals and the browser manifest were hash-checked after running.
Recovery from the exact source archive was extraction only, not native installer
acceptance. Readme publisher/copyright caveats apply; media remains local only.
Earlier failed scopes and fixture preflight/control failures are retained:
the first supervisor received an unexplained SIGTERM (guest memory release
unproven); later baseline traps and the successful candidate acknowledged memory
release and closed their browsers. A local candidate observation formatter
failed on a null renderer-status result after saving the valid world observation
and screenshot; the game did not fail. No closed endpoint was contacted again.

## 2026-12-12: original Miles sample audio and PCM silence

The original already produced varying startup sample audio; its running
AudioContext alone had not established that. A bounded browser trace found a
separate, reproduced DirectSound defect: the device-owned primary ring began
as zero bytes, then Miles selected unsigned 8-bit PCM and played it looping.
That ring added constant full-scale -1.0 to the independently mixed secondary
voice. Thirty idle master-output windows had min=max=mean=-1, AC RMS=0 while
both worklets continued draining. This was incorrect silence encoding, not an
absent Miles decoder.

The original `mss32.dll` executes as a guest PE through `lib/dll-registry.js`;
there is no separate JavaScript AIL handler layer. Built-in named public-export
counters observed `AIL_quick_startup`, `AIL_quick_handles`, six provider
enumerations, `AIL_open_3D_provider`, twelve sample allocations and sample
initialization, then `AIL_set_named_sample_file` -> volume -> `AIL_start_sample`.
The ordinary title/menu/New Game/sewer route observed eight named-file/start
pairs, twelve volume calls and six pan calls. The provider-open observation
does not prove 3D sample playback. No armed AIL 3D-sample, stream or loop-setter
entry was observed on this route; their behavior remains unverified.

Built-in Win32/host traces followed the native driver through DirectSoundCreate,
primary SetFormat/Play and secondary Play, including the initial driver probe
and reopen. The live rings were 65536 and 4416 bytes, stereo unsigned PCM8 at
22050 Hz. Miles repeatedly locked/unlocked alternating 2208-byte halves of the
secondary ring; `voice_refresh_ring` handed those writes to the existing shared
memory AudioWorklet path. The observed route did not use waveOut streaming.

`handle_IDirectSound_CreateSoundBuffer` now initializes secondary PCM8 storage
to 128 (PCM16 remains zero). Primary SetFormat initializes its ring to the
correct silence when sample depth changes; applying the same depth preserves
caller PCM. No decoder, gain, pan, rate, loop, callback or completion mechanism
was replaced. `test/test-directsound-pcm-silence.js` drives actual public x86
COM calls on real guest TIDs 1..16, production shared-heap output authority and
the production host/worklet processor with authored samples. All 128
primary/secondary, mono/stereo, PCM8/PCM16 cases pass, including caller and
allocation guards, exact PCM output, live depth changes, invalid-format
preservation, Stop/replay and retired endpoint isolation. The same final test
fails on the unchanged module's first PCM8 primary silence check. Twelve
additional focused DirectSound, Miles, BASS, lifecycle and LoadPE checks passed,
as did the Node24 locked full build.

A fresh original browser run reached the sewer through Single Player / New
Game / default Purgatory and the completed briefing. Passive master-output
measurements recorded 147 varying 2048-frame windows, including 92 during
level entry; the first level window ranged -0.578125..0.6484375 with AC RMS
0.1807766. Maximum level AC RMS was 0.583080. The intervening 1100 idle windows
were exactly zero. Each real worklet reported 9526784 bytes consumed before
Stop (this includes silence, not that many nonzero decoded bytes). These
measurements establish original sample PCM delivery through the browser mix;
subjective speaker output, sound quality, streams and complete Windows audio
parity remain unverified. Only analyser statistics were retained, no audio.
The default registered app, DirectX 4.07 startupRegistry, Worker, audio, deadline
clock and renderer settings were retained; no forced backend or timing budget
was used. Trace instrumentation is diagnostic, not a performance measurement.

Stopped in the sewer without walking, firing or combat input. Stop acknowledged
guest memory release, Chrome exited 0 with both output EOFs, and the loopback
server/profile closed. An earlier candidate reached the New Game menu but
received an incoming SIGTERM before its deadline; sender and guest-memory
release are unknown. Its propagation audit and closed-scope failure are
retained separately; no stale endpoint was contacted. The fresh sewer run
closed normally. All 659 originals and the browser manifest still match the
prior 3856 pins; no recovery, installer execution, EULA acceptance, media or
configuration write to the installed fixture was needed. Browser external
requests were disabled, ICE servers empty and timezone fixed to Etc/UTC.

Evidence: `scratch/runs/requiem-original-miles-audio-compatibility-fix-20261212T4148/`.
Baseline module SHA-256 `3b327393dda25fb0b082e737bf0e6870a1ef4bba386172ce2542a43fb1b909e2`;
candidate `47a18c5313a9d3b0cdbb626c1e9aad67ccf111f94c5f121985e928d9c3835ce7`.
All 158 compiler inputs matched the published baseline except the owned audio
change; the final locked build reproduced the candidate module exactly.

## 2026-12-13: bounded default-Miles opening movement, custody failure (5260)

One fresh registered `requiem_demo` browser scope followed the reviewed native
title / Single Player / New Game / default Purgatory / completed briefing route
into the sewer. It retained the original Miles DLL, DirectX 4.07 startupRegistry,
default Worker, deadline clock, audio, renderer selection, 512 MiB memory and
private VFS. Chrome used `defaultViewport:null`; the composed canvas bounds were
937 by 739 at (0,34), with a 640 by 480 backing canvas. AudioContext was running;
this run did not repeat 4148's PCM measurements or evaluate speaker fidelity.

The shipped Readme lists Numpad8 as forward and Tab as talk/activate, including
doors and switches. The existing balanced trusted-input helper was reused and
qualified in a fresh authored browser control: checked PE entry, real TIDs 1–16,
public GetAsyncKeyState down/up states, consumed mouse/key messages, empty input
queue, Stop memory release and Chrome/native normal closure all passed.

The original received exactly three Numpad8 holds (requested 600/650/650 ms;
release-timer receipts 609/652/653 ms) and one Tab press (requested 100 ms,
receipt 104 ms). Trusted event durations also stayed below 700/150 ms. Retained
idle, held, released, settled and later-neutral PNGs and input receipts show
forward progression relative to the tunnel: the right-wall lamp enlarges and
passes beyond the right edge, wall/floor geometry changes, and the distant
circular barred opening grows. The crosshair stays fixed. Early settled frames
still differ from later-neutral frames; the final use-phase roof patch is
unchanged between settled and later-neutral observations. No firing, combat,
turning or powers input occurred; ammunition remained 60. A native powers-menu
tutorial appeared without that menu being opened. HUD health also changed
during neutral time, so it is not evidence of an input-caused pickup.

The small barred opening remained ahead at the movement limit. Tab produced no
attributable door/switch/environment change. An exit, usable-door proximity or
required passage mechanic was not established; no crouch/jump/power sequence was
attempted. This demonstrates observed movement only, not reaching the sewer
exit or completing the requested first environment interaction.

**The original scope failed terminal custody and the route is parked.** Stop
was requested at the bounded input limit; the controller wrote its outcome and
scope-close records, then its outer launcher returned 143 before the fixed
deadline. Signal sender, original native terminal receipt, Chrome terminal/EOFs
and Stop/memory/render/audio acknowledgments are unknown/null. No endpoint was
contacted after discovering the failure, and no additional original was run.
An independent finite native cleanup verified Chrome PID/start identity and
its process group, terminated the remaining owned Chrome group and identified
crashpad process, verified eleven identities absent or terminal, and removed
the owned profile. That cleanup does not supply the missing original receipts.
No wrong emulator operation was independently demonstrated and no emulator fix
was made. No replay or global watchdog change was attempted.

All 659 originals matched the retained 3856 extracted-cabinet catalog and 4148
pins before and after the run. The unchanged browser manifest has 658 entries
(the executable is separate); five available shared DLLs were also pinned.
The observed loaded DLLs were the original `mss32.dll` and `atl.dll`. There was
no installed fixture/configuration/media write, installer execution, new licence
acceptance, backend override, substitute library, game patch or audio bypass.
The served runtime came from published `905d2eb7496508b9eabdab1d6981b4d0149141fd`
and an in-memory published-source compile with 160 source and compiler pins;
module SHA-256 `3929c59921b0a1820da220be89352d40ca3633a96f6686125df7a56233474553`.
The physical shared checkout contains unrelated frozen/uncommitted changes;
its build was not used and no clean physical-source identity is claimed.
No Windows, CI, hardware-GPU, performance or full audio-parity claim follows.

Evidence: `scratch/runs/requiem-default-miles-opening-gameplay-20261213T5260/`.

## Compatibility list screenshot (2026-12-15)

The compatibility page uses an earlier reviewed picture. The bounded capture commands and observations are recorded in `scratch/runs/20261215-compat-screenshots/inventory.json`.

## 2026-12-18: first-interaction preparation blocked before runtime (8576)

Pulled main to `aadec1a8d76b0e0def377a4d5d1f6a0a68191e67`. **No original was
launched.** The required pre-runtime comparison against the retained authenticated
cabinet catalog could not be completed: 3856's `archive-audit.json` and
`fixture-after.json`, 4148's `fixture-before.json`, and 5260's `media.json` are
absent, including their `.gz` siblings. A filename search under `/home/user`
found no replacement catalog. The surviving scripts and historical result
assertions do not contain the 659 member hashes. No new source download,
extraction or media copy was made to replace that missing authority.

The read-only preparation rehashed all 659 current originals. The registered
manifest has 658 unique entries plus the separate `ReqDemo_D3D.exe`; every
path, size and guest VFS destination closes against the current tree. The
registered app still selects D3D, `c:\requiem`, and DirectX Version
`4.07.00.0700`, with ordinary memory sizing. Original `mss32.dll` and `Atl.dll`
match the two hashes retained in 5260's result. These limited checks pass;
all-659 authenticated identity and the manifest's historical identity remain
**UNKNOWN**. The new inventory is not an authenticated replacement catalog.

The original README was inspected: arrows/Numpad8 move and turn, Left Ctrl or
left mouse fires, Tab activates doors/switches, Space jumps, C crouches, and
Enter opens the console. The prepared route is the ordinary title click →
Single Player → New Game/default Purgatory → completed scrolling briefing →
center click, retaining Miles, threads, Auto renderer, clocks, quality and
startupRegistry. A future admitted run must inspect live geometry and ammo,
demonstrate a bounded balanced fire's actual ammo consequence, approach and
use a visible ordinary door/switch or traverse a passage, then Esc/menu Quit.
Input receipts, autonomous health loss and tutorial text are insufficient.
No current renderer, firing, interaction or normal-Quit success/failure was
tested; 5260's failed scope and UNKNOWN receipts remain closed and unchanged.

Restore the retained catalog from its existing evidence backup before another
runtime attempt; its current absence is a fixture-evidence blocker, not a
demonstrated emulator bug. Initial free space was 1,978,257,408 bytes, below
the task's 2.0 GB launch threshold; RAM admission was available. No emulator
locks, guest, browser, module build, snapshot, WARP or benchmark box were used.
No source fix or CPU/performance claim follows. The initial local checker
mistook 5260's artifact-list hash for a browser-manifest hash, failed before
launch, and was corrected to leave historical manifest identity UNKNOWN.

Evidence: `scratch/runs/requiem-first-interaction-8576-20261218/`.
The dated [performance preparation](../perf/recipes/requiem_demo/first-interaction-8576/README.md)
is explicitly UNREADY. Foreign WIP, frozen work, original media and old
endpoints were untouched.

## 2026-12-18: fresh original-source authentication (8584)

The missing historical catalogs from 8576 are not a prerequisite: fresh
comparison against the documented original source is equivalent proof. One
temporary download of `https://archive.org/download/RequiemAvengingAngel/reqdemo.exe`
matched exactly 33,610,789 bytes and SHA-1
`c39e826665850f038fa8dec8961cb0a5b3eb9653` before use. No alternate edition,
installer execution or fixture recovery write was used.

7z exposed the five original CAB volumes and `data1.hdr`. The existing
`tools/is5-extract.js` decoded each of the 659 Critical Files members in RAM,
including the split-volume hardware art and map. Every decoded member matched
the corresponding installed file byte for byte; there were **zero mismatches**.
The current tree has exactly those 659 paths. All 658 manifest entries also
match original member sizes and guest VFS destinations; the separately loaded
D3D executable completes the tree. Original Miles and ATL remain unchanged.
The per-member SHA-256 catalog, package hashes, cabinet hashes and exact URL
recovery recipe were retained before releasing the temporary package and CABs.
There was no second extracted asset tree and no current-inventory-only proof.

Evidence: `scratch/runs/requiem-source-gameplay-8584-20261218/`, especially
`original-member-catalog.json`, `source-package.json` and `authenticate.cjs`.
Runtime admission and the one-original route are recorded separately there;
authentication alone establishes no firing, environment interaction or Quit.

The full `flock /tmp/wine-build.lock bash tools/build.sh` passed through the
existing pinned-Git read view, preserving foreign physical WIP. WASM, region
map and build facts were copied inside that lock. An independent audit matched
all 6,989 recorded input paths against the pinned Git commit
`2632b1fbc10acd7ebc145a89f089406ae8477577`. These are preparation checks,
not an original runtime result or a performance measurement.

**Concrete pre-runtime blocker:** the existing supervisor's finite 600-second
admission queue expired with `queue-timeout`, exit 75 and no acquired slots.
Sampled free disk remained below the task's explicit 2,000,000,000-byte launch
threshold (roughly 1.97 GB), while available RAM exceeded 2.5 GB. The later
coordinator-wide 1.95 GB threshold did not override this task's explicit
2.0 GB requirement. The queue was not extended and no foreign cleanup or
peer termination was used. The 1.75 GB runtime guard and 1.5 GB owner floor
remained intact.

**Zero original runs:** no browser, guest, gameplay input, firing/ammunition
consequence, first door/switch/passage change or normal menu Quit was tested.
No emulator defect was established and no emulator fix was made. A final
rehash still matches every authenticated member and the unchanged manifest.
No box was created (ID, state, expiry and stop receipt are all null).
The [performance entry](../perf/recipes/requiem_demo/source-gameplay-8584/README.md)
is explicitly UNREADY: zero measurements, one validated preparation, with
measurement refusal checked. No WASNAP, restore, WARP or CPU claim follows.

## 2026-12-18: current owned firing; interaction/Quit incomplete (8600)

One fresh original scope used registered `requiem_demo`, normal D3D, default
Purgatory, original Miles/ATL, threads, Auto slice, app-default quality, clocks
and existing DirectX startupRegistry. The ordinary title click → Single Player
→ New Game → fully scrolled briefing → center click reached the sewer.
Enter was not used. Original README bindings were inspected before input.

**Owned firing is demonstrated in this run.** Initial shells were 60. One
balanced trusted Left Ctrl press produced a visible muzzle flash and shells
57; a later neutral frame retained 57 with the weapon back at rest. The press
requested 180 ms but the intervening held screenshot extended its observed
trusted down/up interval to 371 ms. No health increase, tutorial text or input
acknowledgment is used as firing or interaction proof.

Three balanced Numpad8 holds approached the round barred/covered opening,
passing the right-wall lamp and enlarging the opening. Tab at that approach
showed no attributable opening change. One balanced Space+Numpad8 hold brought
the viewpoint close against dark wall/opening texture; the game also displayed
“Exorcist Selected.” A second Tab showed no demonstrated door/switch/passable
route change. Traversing the opening remains unproved. No combat success or
input-caused pickup is claimed.

**The scope closed early and cannot be resumed.** At 23:00:44 UTC the native
supervisor received SIGTERM before its 23:12:10 deadline; sender is unknown.
It propagated termination to its owned scope. The controller recorded the
signal failure and exited 1. Chrome's actual wait recorded exit 0 and both
output EOFs; the owned profile was removed, the supervisor reported no leaks,
and all 25 tracked PIDs were independently absent or terminal. Guest Stop,
memory, render and audio retirement acknowledgments are unknown. This is not
normal guest menu Quit. The subsequent back-input helper refused locally on
the closed record before sending anything. No closed endpoint was contacted
and no second original was launched. Historical 5260 remains closed unchanged.

Admission correctly used this task's 1,950,000,000-byte threshold: 1,964,675,072
bytes free and 5,045,304 KiB available RAM. All three emulator locks were held.
The runtime guard sampled a minimum 1,857,576,960 bytes; its 1.75 GB guard did
not trigger, and the 1.5 GB absolute floor remained intact. No peer cleanup,
guard waiver, timer/audio change, media/config injection or guest patch occurred.

The parent 8584 authenticated catalog was reused without downloading anything;
all 659 current files and the unchanged manifest matched before and after.
Runtime Git was `db08b5ea72097afe0379dafb6cc366bf31020913`. Its tracked
src/lib/tools/test/host inputs had no changes from parent build Git
`2632b1fbc10acd7ebc145a89f089406ae8477577`; the parent's audited locked-build
module and map hashes were checked before reuse. Served module SHA-256 was
`eb075a294e7f5595d93cc2801791b355b9571c2b05f94fc90597373bfe533a7c`.
Foreign WIP was excluded through the existing canonical Git source reader.
No emulator defect was proved and no source fix was made.

Evidence: `scratch/runs/requiem-ready-gameplay-8600-20261218/`.
The [performance preparation](../perf/recipes/requiem_demo/ready-gameplay-8600/README.md)
is UNREADY: the interrupted scope yielded no WASNAP, verified restore, WARP
or CPU measurement. Fire passes; first environment interaction and normal Quit
remain incomplete because the sole authorized original scope was terminated.
No benchmark box was created; ID/state/expiry/stop receipt are all null.
