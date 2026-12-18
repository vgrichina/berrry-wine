# Rainbow Six original demo — support8088 recovery

Evidence and the run-local JavaScript controllers are retained in
`scratch/runs/rainbow-six-8088-20261218/`. Read
[the dated findings](../../../../re-notes/rainbow-six-demo-8088-20261218.md).
The performance entry is preparation only: do not infer CPU performance or
READY status from installation or menu captures.

## Unchanged source recovery

Recover `RainboxSixDemo.zip` from
`https://archive.org/download/TomClancysRainbowSixDemo/RainboxSixDemo.zip`.
Fresh metadata was retained from
`https://archive.org/metadata/TomClancysRainbowSixDemo`.
Require 34,403,486 bytes and SHA-256
`d9aebb72b3c10eed9641d4a1db28cf06df34873a33ef9ca87a2efc46345c55b6`;
this matches Archive's published size/MD5/SHA-1/CRC32, without authenticating
publisher equivalence. `inspect-check.cjs` rechecks hashes, ZIP CRCs/safe
members, actual demo readme, licence text and original PE identity.

Use a new owned output directory for recovery; old process scopes/endpoints are
terminal. Unzip the 14 original members into its `package/` subdirectory
(34,835,326 expanded bytes). `unshield l package/data1.cab` reproduces the
2,035-member inventory. Review the retained actual licence for private use;
no assets/screenshots from it are published by this task.

Run the original setup, not cabinet extraction as an installation substitute.
`setup8-driver.cjs`, its queue and native supervisor record the successful
normal wizard route. Retarget their output names, retained module path and
child control port before reuse. They use the existing bounded-control and
native-supervise helpers, two emulator locks, finite watchdog, disk floor and
RAM admission. Original NE bootstrap and extracted child both run; child Finish
must ExitProcess(0) and its memory VFS/registry delta must actually merge.
The parent was still preparing after merge and was closed with control Quit.

The retained `setup8-vfs` and `setup8-registry.json` preserve that installation.
`installed-original-inventory.json` pins all 2,036 installed files, 69,462,571
bytes, with individual SHA-256 hashes. The game EXE must be 4,625,920 bytes,
SHA-256 `77123b570eb6bce7630af973dcee7892ec069b423934682856362ccdfa33c359`.
Keep the original default destination, settings, original `m01.pln`, readme,
controls and data. No replacement DLLs, executable changes or registry bypasses.

## Canonical launch

The local-only `rainbow_six_demo` registry entry uses the existing larger-memory
launch policy. Its complete local manifest lives under the ignored
`test/binaries/candidates/rainbow-six-demo/`; the `installed` directory on this
box links to the retained original installation, avoiding a duplicate media
copy. The manifest maps every original file to setup's actual default guest
directory and imports setup's original Rainbow Six registry keys. Recover it
with `node scratch/runs/rainbow-six-8088-20261218/recover-manifest.cjs GAME_DIRECTORY SETUP_REGISTRY_JSON` (all file hashes are checked before writing).
No DESKTOP_APPS/public listing or public deployment is part of this task.

The canonical module is retained once at
`scratch/runs/deus-ex-cpu-8064-20261218/control.wasm`, SHA-256
`abfdc0b628e0760f934b660823da4d72ba866855bb1270f8104f2889dae8cd9d`.
Runtime host source is pinned to Git `8a2e4dc4f817c346755e60f32e93614205dd1606`
plus the owned app registration using the existing source-view preload.
Unadopted peer WIP is excluded. Rebuild through the required locked build
from that Git source and owned patch; retain and compare the resulting hash.

Example after media recovery (with the task's pinned source-view environment
when the shared tree has unrelated WIP):

```sh
node test/run.js --app=rainbow_six_demo --no-build \
  --wasm=scratch/runs/deus-ex-cpu-8064-20261218/control.wasm \
  --batch-size=100000 --max-seconds=300 --max-batches=20000
```

Route: Single Player → new Recruit campaign → Enter → Steel Wind briefing →
Load Plan → original `m01.pln` → Load → Next → kit → Next → teams → Next.
The actual controls are retained in original `R6Controls.txt`: arrow keys move,
mouse looks, left mouse fires, End crouches, Del reloads, PgUp/PgDn switches
teams and Home holds a team. Use normal menu controls to close the game.

No benchmark box was created; box ID/state/expiry/stop receipt are null.

The earned runtime route is `game7`: ordinary original Steel Wind mission,
fixed-camera backward movement, MP5 ammunition 30 → 7, Escape → Main Menu →
Quit → original ExitProcess(0). Its detached native supervisor and controller
both pass with exit 0, both streams EOF and no leaks. Read its queue/receipts
and named private captures. `game6` has an external-SIGTERM UNKNOWN termination;
never reuse its endpoint or claim its final closure. To repeat, retarget
`game7-driver.cjs`, its queue and supervisor into a new owned output scope.

This is still **UNREADY for performance**: no earned gameplay WASNAP/WARP,
restore verification or CPU timings. The preparation record parses and rejects
measurement. No actual benchmark box exists (all lifecycle fields null).
