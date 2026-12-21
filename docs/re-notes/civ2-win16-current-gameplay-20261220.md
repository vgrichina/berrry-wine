# Civilization II Win16: startup repaired, real production and movement, later crash

The optional-codec startup regression is fixed in `7953173b64e2cab94dd96ea516c86c0e867ac460`.
A fresh default-Worker original then founded Washington, changed production,
advanced four turns, produced Warriors and moved them north. Bronze Working
completed and opened the original Civilopedia helper. After returning toward
the game and selecting Pick Music, the process ended on an unhandled integer
divide-by-zero. **Sound and normal Quit did not pass; P1 remains open.**

Evidence: `scratch/runs/P1-civ2-win16-original-gameplay-20261220/`.
Guest input and read-only original inspection served emulator compatibility.
No guest state patch, cheat, forced readiness, Wine reference, clock override
or alternate execution backend was used. This is a compatibility result, not
busy-scene FPS, CPU timing, a perf-suite entry or full release qualification.

## Startup repair and its tests

The first desktop launcher stopped before any input because its Civ II icon
was offscreen. A separate supported debug-toolbar launch sent an actual intent
and failed in `win16LibraryMappings`: `Invalid NE library mapping: IR41`.
Its helper never returned readiness, so its `launched:false` flag does not
mean no launch input was sent. Both failed scopes closed without reuse.

Civ II's optional Indeo DLL is an ordinary dynamic VFS asset. It must not be
rejected merely because it cannot declare a required initial-import fallback.
The focused mapper fix excludes optional files from that initial source map;
required static imports still cannot be satisfied by an optional declaration
and retain the actual missing-module trap. Required mapping validation,
recursive imports, original-sibling and explicit-library precedence, dynamic
VFS loading and callback/lifetime authority remain unchanged.

The new authored real-WAT regression failed on the exact IR41 exception before
the fix. All 30 CLI/browser/Worker-command cases pass afterward, in normal and
compatibility modules, and all six intended fault controls fail as expected.
The Worker-command test executes in-process, not in a spawned Worker. The full
standard locked build passed under Node24.18.1 with WINE_BUILD_JOBS=1, native
exit0/no leaks/all57 tracked PIDs absent. Its module includes the existing
foreign WIP for build verification only; the original game below uses the
canonical published-only module. Only the loader, regression and anchored
lifetime review were committed, by explicit paths, and pushed immediately.

## Fresh original game after the fix

`optional-assets-fixed/` acquired all emulator locks after Disciples II at
19:45:22 UTC, pulled published `5f2ca964a9839bdd968e08a87ffdcc00957a98d1`
(which contains the fix), verified media and compiled after admission.
The 2,946,661-byte canonical module is SHA-256
`72d3f9024fdb7d30092536784c7350c2879fda7daee69f9e5c40a29ee8c4b92e`.
Actual browser compilation matches it. The launch used Chrome, the registered
Worker backend and default slice/settings, with a short private /tmp profile;
only the child's DBUS environment variable was omitted. Existing browser
startup/protocol bounds remained 15 seconds. The optional Git-absent
build-info500 and missing optional system-data warnings are retained.

Every named capture in this scope was personally viewed before the next
choice. Exact command IDs and ACKs, unique images and their hashes are in
`route-audit.json`. The toolbar wrapped when the helper created another
Worker; subsequent coordinates followed the current canvas origin, rather
than replaying older positions.

| Original action / observed consequence | Capture ID |
| --- | --- |
| English, unchanged Heralds OFF, original intro, Escape to main menu | 01–05 |
| Load a Game, unchanged shipped TUTORIAL.SAV, Chieftain/Abe Lincoln confirmation | 06–10 |
| Tutorial advice, active Settler with Moves1, Orders/Build New City | 11–14 |
| Washington founded in 4000 B.C.; first-city advice and actual city screen | 15–17 |
| Select and confirm Barracks; city screen shows the Barracks order | 18–20 |
| Change back to Warriors; original list estimates four turns | 21–24 |
| Enabled View/Move Pieces selected; no end-turn prompt yet | 25–26 |
| One logged ordinary Enter opens advances tutorial/research; choose Bronze Working | 27–29 |
| Visible End of Turn/Press ENTER followed by individual Enter inputs; years3980/3960/3940, treasury51/52/53 | 29–31 |
| Fourth turn produces first Warriors at3920 B.C.; first-military-unit tutorial and Moves1 | 32–33 |
| One ArrowUp moves the Warrior north, reveals terrain, and is followed by Bronze Working discovery | 34–35 |
| Original Civilopedia/Authorware Get_Info helper; Exit/Escape captures retain its image; original Game menu returns the map | 36–39 |
| Select visible Pick Music; unhandled divide-by-zero and fatal process exit | 40 |

The initial Enter was a deliberate single input experiment, explicitly logged
because no readiness prompt was visible; it was not a guessed sequence or a
guest-state write. Subsequent turns followed visible prompts. The original
production, year, research and movement consequences establish more than
production selection. The earlier no-prompt observations did not prove a
turn deadlock. The Civilopedia images alone do not prove an Exit-handler bug:
parent activation/painting and helper return remain unattributed.

## Failure and actual closure

The retained console reports `INT_DIVIDE_BY_ZERO 0xc0000094` at
`0x001018f1`, no top-level filter, followed by two ExitProcess reports and
process code `0xc000de94` (3221282452). The failing task/module, divisor and
causal API are not established. The error followed helper return/Pick Music;
no CD, codec, renderer or CPU cause is inferred from that proximity.

Two generated-audio observations (intro and after movement) both sampled zero;
one context was suspended and neither sample proves audible output. They do
not establish that every short sound was silent. There is no sound pass.

The controller's `finish` command recorded the already fatal, unforced exit
and closed the browser. Its `natural-exit` filename, `failed:false` wrapper
flag and native exit0 denote controller completion, **not normal game Quit**.
The guest was retired, memory null and no guest Worker remained; individual
render-retirement status was not recorded. Native exit0/no leaks, all27 tracked
PIDs absent, launcher absent and profile removed are separately verified.
Scope closed at19:58:40 UTC. No host Stop, endpoint reuse or original retry.

Postflight verifies 186 consumed reads, all165 compiler inputs, 117 served
responses and all434 media pins. The protected14 foreign-file patch remains
byte-identical. Later main differs only outside consumed runtime paths.
The new divide is handed to a fresh P1/P2 Civ II worker for cause, a necessary
repair, meaningful regression/full build and original game effect; it is not
another Win16 edge-case or independent acceptance task.

## Original media restoration and recovery

Eight absent original tracks (01,04–10) were restored from the registered
[archive](https://archive.org/download/20240816_20240816_0053/Sid%20Meier%27s%20Civilization%20II%20%28USA%29%20%28En%2CFr%2CDe%29.zip). Full archive:520,269,807 bytes,
SHA-1 `fb525316c09bb41034dc4368f0b6bd4ca4caa42e`, SHA-256
`23c37d37137cd7f9821d0b9881e5426d89497c9bdc4a13dc3a1d4cf02f8bc69d`.
All426 existing regular files and18 symlinks retained their bytes/metadata;
existing broken laptop symlinks were preserved. No existing payload, CUE or
manifest was rewritten. Production parseCue/openParts opened CUE+all10 tracks
and closed every handle. Restoration native exit0/no leaks/both PIDs absent.

The complete local inventory now contains434 regular files. Original NE
CIV2.EXE:1,741,824 bytes, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`.
Unchanged shipped TUTORIAL.SAV:69,749 bytes, SHA-256
`21b36d9a00aaf1941b124130ffd7225984d2d77a53e36d0a8e25c3c88557cc49`.
Whole-archive authentication applies to the restored tracks; existing installed
files were verified against retained local identities, not re-extracted here.

For recovery, verify the whole archive, then 7-Zip-extract only absent exact
members `Sid Meier's Civilization II (USA) (En,Fr,De) (Track NN).bin`
into private staging. Verify sizes/hashes below and install only absent targets
under `test/binaries/candidates/civilization-2-win16/`, refusing existing
files/symlinks. The executed restoration used private copies, exclusive links,
and removed temporary links/staging afterward. Existing02/03 stayed untouched.

| Track | Bytes | SHA-256 |
| --- | ---: | --- |
| 01 | 430677072 | `925568fecbe8814d4fd22c0eb96849260051c86efa6b238657ebc5c56aa1af31` |
| 04 | 18061008 | `f62766ab21cf87b9fbcd18b94ec1c0f7395509461eb9a284c412d3d548a200fc` |
| 05 | 22515696 | `cf5588dcba223ca024f9a7879c1bc324c2ead8a3c004c8b124e07ebc175d276d` |
| 06 | 22141728 | `cbc180ef2c3148bb1f682c818c1c730480d69fb7ac6835cf51d848ed11e2b3fc` |
| 07 | 29691648 | `76379ab548fbaac9ab754d0f315e82b982ceafcf22c93623096be342ad598fe0` |
| 08 | 28520352 | `967b53664cd09bfb6c9fc35b45c1e952f84cdedfc2c8fa472542d90eb9eaceeb` |
| 09 | 19474560 | `82e42a236ca729061db4f21db23eafa1fefa8a5093b18d9544ce95f323b5b6be` |
| 10 | 26253024 | `53cfcca623e39b4199e8b2942e135f3a6f34ba4ec08f6b73aa67fa460db6723d` |
