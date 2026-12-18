# Dungeon Keeper II original demo recovery

Read [the dated investigation](../../../../re-notes/dungeon-keeper2-demo-8120-20261218.md).
Evidence/controllers: `scratch/runs/dk2-8120-20261218/`.

Recover only the original `DungeonKeeper2Demo.exe` from
`https://archive.org/download/DungeonKeeper2Demo/DungeonKeeper2Demo.exe`.
Require 47,272,475 bytes and SHA-256
`2df9b9ed07dd630f76c64e65ad90aaf86ebeb22b1636e4644aad69129b844264`.
Recheck Archive metadata and retain the original terms. Matching mirror
hashes does not authenticate publisher equivalence.

`7z x` recovers the 15 unchanged outer cabinet members into a new owned
directory. Launch its original `disk1/SETUP.EXE` with all sibling members
mounted, `--spawn-processes --child-transport=memory`, and save the VFS and
registry only after the actual InstallShield child has exited and merged.
The first failed scope is terminal and must never be reused. Retarget the
retained controller's paths, port and finite deadlines for each new run.
Use the existing emulator locks, RAM admission and disk guard. The original
426-member game data cabinet is about 54 MB expanded.

The successful original installation is `setup2`: Welcome → Next → default
components/destination → Next → default program folder → Next → file copy →
Setup Complete. Physically uncheck Play Game; leave View Readme checked.
Finish runs the missing optional Notepad through the repaired ordinary failure
path, then the actual InstallShield child exits 0 and merges 438 written
files and its registry. The bootstrap is closed with control Quit, exit 0.

`setup2-vfs` and `setup2-registry.json` retain that installed guest state.
The game directory has 428 files, 54,309,028 bytes, including setup-created
uninstall information; individual hashes are in `installed-inventory.json`.
The original executable must hash to
`856c8f441d5599a0103971d5847f1ed1db99347a956079cb606279382c49343c`.
Mount the complete saved VFS with `--vfs-tree=.../setup2-vfs`, import its
registry with `--reg-import=.../setup2-registry.json`, and launch the original
`DK2Demo.exe` at setup's guest destination
`C:\Program Files\Bullfrog\Dungeon Keeper 2 Demo`.
The retained game controllers record exact ordinary CLI vectors and inputs.
No app/DESKTOP_APPS registration was added.

Runtime source is Git `e58ecff1f9dab77b8bf8136b753648322cd41c0f` plus
the published missing-optional-child fix `6ad4330a7`. The retained source-view
preload excludes foreign WIP. Locked build output `control.wasm` SHA-256 is
`83122f21321bec7ae46fccbb69bb08eb2be0a47228383092cad6d9698b70cd04`.
Rebuild that Git source with the owned patch through the locked build; compare
the module digest. Do not copy the shared dirty tree as a recovery source.

The 8120 fresh canonical route was `game8`, pinned entirely to Git
`6ad4330a797f962a50bfdc63b00c972f39a86884`: original main menu rendered, but
absolute/relative/DirectInput/keyboard input did not visibly navigate it.
Host pointer state changed; the keeper hand/selection did not. No local
host/map, keeper action or normal in-game Quit is verified. Do not infer a
live-service requirement: Choose Service was never reached. Its acknowledged
control Quit gives native/child exit 0, EOF both, fsynced logs and no leaks;
this is harness closure. Earlier failed/UNKNOWN scopes are terminal.
Retarget `game8-driver.cjs`, queue names, source-log prefix and watchdogs into
a fresh owned run before further ordinary API/input diagnosis. The real-ticks
configuration is not snapshot eligible; no refusal was bypassed.

## Input repair, 8152 (2026-12-18)

Read [the input findings](../../../../re-notes/dungeon-keeper2-input-8152-20261218.md).
Recovery evidence is `scratch/runs/dk2-input-8152-20261218/`; continue to reuse
the unchanged 8120 installation and registry directly. The host now selects a
DirectInput notification event without falsely signaling it at registration.
That premature wake killed the original input worker before acquisition.
Rebuild pinned Git `bc0c4c770972095a721b78d023647b3f8d87afa5` plus the
published 8152 paths; the module digest above remains unchanged because the
repair is host JavaScript. Retained actual-source manifests exclude foreign WIP.

Original `game2` verifies Options → Back and Multiplayer → Select Service →
TCP/IP. Clicking local Create hits unimplemented `WSOCK32.dll.#00103`; the
failed scope is closed and must not be reused. No map or keeper actions are
earned. Readme sections 3.i/viii/x document 2–4 players, ready ticks and maps
filtered by player count. Actual lone-host map/start behavior remains unknown
behind this API blocker; no live-service requirement is established.

Fresh `game4` initializes the normal pointer origin (`mousemove:320:255`),
then moves to Quit (`320:320`), clicks, and confirms with the tick (`608:448`).
Separate the movement and button edges so the game observes them. This avoids
mistaking the first relative-pointer origin for movement. `game4-driver.cjs`
uses the existing controller's natural-exit mode: original ExitProcess(0),
process exit 0, all guest threads exited, EOF/fsynced logs and no descendants.
Do not substitute control Quit for this proof. Retarget all controller names,
queues and finite deadlines before any further fresh run.

This is **UNREADY for performance**: no earned gameplay WASNAP/WARP,
restore verification or CPU timings. No benchmark box was created; box
ID/state/expiry/stop receipt are null.

## Winsock repair, 8168 (2026-12-18)

Read [the async Winsock findings](../../../../re-notes/dungeon-keeper2-winsock-8168-20261218.md).
Evidence is `scratch/runs/dk2-winsock-8168-20261218/`. Continue to reuse the
unchanged installation/registry directly. WSOCK32 ordinal 103 is now the real
WSAAsyncGetHostByName request/message API; ordinal 108 implements cancellation.
The resolver uses the existing emulated local hostname/address model.

Final-module original `game2` reaches Create → local lobby at 10.0.0.1, Map
Select → Creation 2-player preview, and a visible keeper-ready tick. Start
has not reached gameplay. After ordinary Start/Leave the lone-host lobby stays
visible and main samples repeat weanetr+0xa43c. Map commitment and the cause of
this wait remain unresolved; the readme's 2–4-player requirement does not by
itself prove the cause. No external-peer/service requirement is established.
The scope is terminal after acknowledged control Quit/native0/EOF/fsynced/noLeaks.
Separate final-module `game3` proves normal Quit/confirmation ExitProcess(0),
all guest threads exited, EOF/fsynced/noLeaks.

Rebuild Git `b6a0f3f52be5e0cacf09dfe1c4ef94436609ffbb` plus the published
8168 paths; final module SHA-256 is
`d58e0b41210bc3f01c6d3b179ee48d8dc9971d4661d5fd04c7189fba1d415e6d`.
The source-view manifests exclude foreign WIP. Retarget `game2-driver.cjs` for
an ordinary fresh local investigation, or `game3-driver.cjs` for natural exit;
change every queue/output prefix and watchdog, and never reuse a closed scope.
Public name/ordinal/buffer/error/message/lifecycle tests and locked full build
pass. The earlier focus-acquire16 baseline-identical failures remain reported.
Preparation stays **UNREADY**: no gameplay WASNAP/WARP or CPU measurements;
benchmark box ID/state/expiry/stop receipt are null.

## Start/Leave repair and owned pair, 8192 (2026-12-18)

Read [the corrected boundary diagnosis](../../../../re-notes/dungeon-keeper2-start-8192-20261218.md).
Run evidence: `scratch/runs/dk2-start-8192-20261218/`. Reuse the same
8120 installation and registry directly; all428 files/54,309,028 bytes reverify
unchanged, no asset copies. Rebuild Git
`9d5e75ab5dd69b410d517db77767c646c7cbbc2d` plus8192's Winsock path;
retained candidate module SHA-256
`d357ee1a1808302286624db95468a1cc88cc0c9343272442f25a795fe02b747c`.

Correction: the8168 decimal EIP9152572 is weanetr+**a83c**, not+a43c.
Fresh baseline separates responsive lone-host ready ticks from actual Leave:
the latter closes the socket and waits for its select worker to exit. The
emulator incorrectly ignored the closed fd_set member. WSAENOTSOCK10038 now
returns atomically, including on parked-call retry. New public PE/ABI tests
fail on the predecessor and pass repaired; the69-check Winsock suite and locked
full builds pass. Repaired original scope2 returns from Leave to discovery and
then completes actual normal Quit/confirmation/ExitProcess0.

The two-owned-instance driver uses existing ProcessHub IPC virtual LAN only,
10.0.0.1/10.0.0.2, unchanged original demo and private in-memory writable state.
No external service, peer, guest patch or synthesized player was used. Boot
fully to the main menu before input; establish pointer origin with movement
only. Ordinary Create on host; joiner Address Book first IP cell → type10.0.0.1
→ Return → tick; select discovered1/2 Creation row → Join. Both red/blue
keepers appear. Bottom-right tick on each instance enters map loading.

Next blocker: active3D draw loops present black views. Both inspected render
targets have zero RGB; all89/73 decoded textures are zero-filled, while a
system-memory texture has data. Exact population API cause remains UNKNOWN.
No visible keeper action or normal pair Quit was earned. Pair closed by
acknowledged control Quit/child0/native receipt0/EOF/gzip/fsync/noLeaks; all
tracked PIDs absent. Never reconnect those scopes. Retarget all scope names,
queues, logs and finite deadlines for any later run; pair takes two weighted
slots and retains1.55GB disk guards.

**UNREADY**: no earned gameplay WASNAP/restore/WARP or CPU timing. No benchmark
box: ID/state/expiry/stop receipt null.

## Texture population diagnosis, 8232 (2026-12-18)

Read [the exact population chain](../../../../re-notes/dungeon-keeper2-textures-8232-20261218.md).
Evidence: `scratch/runs/dk2-textures-8232-20261218/`. Rebuild pinned Git
`588ee72502bb4cf47bad86ac857c9edae6477dac` with its canonical source-view;
module SHA-256 `657b65eb067b3ff4f68ebdb75da329aaf2a57b2fd5a757f489140003be0a9c4a`.
Locked full build, indexed Texture::Load/render pixels and194 existing
flip/Lock/Unlock/locked-copy checks pass. No production repair is claimed.

Corrected DIB inspection uses misc1 as a WASM pointer directly: the8192 scan
that added GUEST_BASE has invalid raw numerical counts. Fresh original pairs
reproduce ordinary Create/address-book/Join/Creation/both-ready/Start. Actual
sampled PSIR multiplies zero uploaded texture RGBA by nonzero vertex diffuse;
color writes are enabled. The first population blocker is now precise:
Surface4 full-RECT128 Lock succeeds, guest fills system texture, Unlock(NULL)
fails E_INVALIDARG and keeps the rectangle lock; following system→video
BltFast WAIT fails SURFACEBUSY, video backing stays zero. Both processes retain
this exact chain; all638 retained video population attempts fail,632 with
nonzero source data. See the note for the real Windows98 Surface4 reference
needed before changing generic semantics. Do not force-unlock/patch the guest.

For recovery, retarget `population-driver.cjs`, its output scope names,
`observe.cjs`, all queue paths and both finite watchdogs into a **new** owned
run. `observe-early.cjs` was used by the earlier `pair-driver.cjs` scope; its
menu cap is insufficient for population absence claims. Reuse 8120 assets
and registry directly, private VFS per process and existing ProcessHub only.
Wait for main menu, establish pointer origin320:255, then retained
`replay-route.cjs` gives ordinary inputs through Creation/discovery; select
joiner row80:162 → Join100:372, then both tick608:463. Keep movement/down/up
separate. Respect the current fair queue, weighted locks, RAM and disk guard.
Do not run the old controllers against their closed endpoints.

Preparation remains **UNREADY**: no visible world/owned keeper action/normal
pair Quit. Actual live quiesce checks independently refuse both vlan-room
and real-ticks; no gameplay WASNAP/WARP, restoration or CPU timings exist.
Both new pairs have acknowledged harness Quit/child0/EOF+fsynced/native0/
noLeaks, distinct from normal game Quit and predecessor outer143. No benchmark
box: ID/state/expiry/stop receipt null.
