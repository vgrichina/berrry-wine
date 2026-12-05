# Pharaoh: a staffed Hunting Lodge toward bazaar food

Evidence: `scratch/runs/pharaoh-food-progress-20261205T0144/`.

Continued qualified S15241 with its exact retained `current.wasm` and normal
restore fingerprint, including the original overlay, save-vfs and `.sav`
suffix paths. This is original game input solely for Windows 98 emulator
compatibility. No guest patches, cheats, WARP/CPU capture or production code
changes were used.

The useful new food-supply action is **one Hunting Lodge**, placed at
**(450,330)** for **25 Db**, treasury **13,081 → 13,056**. Its inspected panel
subsequently reports **6 employees (6 needed)** and **“This lodge's hunters
are out tracking prey.”** Stored meat is still **0 units**. This establishes
staffed food production toward the local-bazaar chain, not a successful hunt,
food delivery to the northern house, bazaar service or housing evolution.
No granary or bazaar was built in this task.

Farming and Food initially offered no submenu. Ordinary housing expansion
was necessary preparation: three roadside drags at (180,270)→(270,225),
(130,320)→(360,390), and (75,315)→(285,420) spent 200 Db. Population reaching
151 caused the original **Food or Famine?** tutorial to appear and the food
structures to become available. The tutorial explicitly describes Hunting
Lodge → Granary → Bazaar. This is an observed unlock, not a generic inference
from a house's displayed need. Final population is 154.

The lodge initially had 0/6 employees and cancelled hunts. After further
ordinary progress it recruited all six. An attempted short road drag did
not debit the treasury; no new road construction is claimed. The successful
lodge uses the existing road and has actual employee access. The earlier Well
upgrade is not counted as new progress here.

## Selected personally viewed evidence

| Capture | Observation |
|---|---|
| `22-north-slow-query.png` | In the first scope, northern Large hut still occupied, 7 occupants; asks for food from a local bazaar. |
| `40-action2-food-trigger.png` | Fresh successful continuation: population 151, original Food or Famine? instruction panel. |
| `41-connected-site-preview.png` | Valid lodge preview; not itself counted as construction. |
| `42-food-building.png` | Built lodge persists after UP/cancellation/pointer withdrawal; 25 Db debit. |
| `43-food-building-info.png` | Initial 0/6 employees, hunt cancelled, stored meat 0. |
| `45-lodge-staffed.png` | Same lodge 6/6 employees, hunters tracking prey, stored meat 0. |
| `46-checkpoint-plus5.png`, `47-restored-plus5.png` | Normal new checkpoint and separate actual normal restore at S37247; byte-identical full PNG. |

## Normal checkpoint and recovery

New **S37242**: `city.wasnap`, **17,151,808 bytes**, SHA-256
`fb11fc68030b012728008d6eefff2f506d74999d2a1bf2dc4fbeee40b874552f`.
The production container reader verifies all hashes: VFS v2, 19 host parts,
four instances. Separate actual normal restore starts at S37242, advances
five batches to **S37247**, and exits 0. The full PNG pair has SHA-256
`c93f87e44c480cfd9028c767a6853461f1d3ce452572f9e1b2f6015f8250bada`;
EIP agrees and physical input is released. Both images show May 3500 BC.
An initial visual misreading of the date was corrected by hashes and reopening
the original image. No strict memory/import-crossing equivalence is claimed.

Use the pinned absolute Node v24.18.1 and `restore/runtime.json:args`, retaining
all fingerprint arguments. The tested module remains at
`scratch/runs/pharaoh-current-checkpoint-20261205T0047/current.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Do not rebuild over it. The new snapshot contains the progressed city; the
demo Save game command remains disabled. **No authentic guest city save is
claimed.** Exported Citizen.sav remains the unchanged input profile.

Runtime Git plus `action2/source.patch`, its `runtime-new-files.patch`, and
`owned-new-files.patch` provide source recovery without a source archive.
All 120 observed loaded CommonJS sources agree between successful continuation,
restore and postflight files. All 325 pinned media/module/checkpoint/qualified
capsule inputs match. All qualified/open comparison inputs were retained;
none were replaced, archived, copied as media or removed. The predecessor's
previously recorded unqualified historical retention gap is not revalidated.

## Failure and resource closure

The first scope restored S15241 successfully, explored controls, grew the
village and built a different unconnected lodge, but reached its finite native
**deadline** before writing a checkpoint: native exit 143, `leaked:false`.
That unsuccessful route and its road-access warning remain in evidence; it
is not the saved progress. Its queued final connection/save was abandoned,
and its closed endpoint was never contacted again. The separate fresh
`action2` used the shorter successful input sequence and a better lodge site.
There was no retry of a failed restore and no automatic-review rejection.

Successful continuation and restore both have guest exit 0 with stdout/stderr
drained, native exit 0 and `leaked:false`; tracked processes are absent.
Each used one weighted flock slot for the exactly-512-MiB guest, released at
scope closure. No obsolete ordinary-budget lock was used. The coordinator's
whole-fleet 2455 MB reservation preceded launch; task evidence remains under
100 MB including finalization. Native free-disk sampling stayed above 6 GB
(the first scope's minimum was 9,593,356,288 bytes; successful continuation
minimum 9,269,993,472 bytes). Samples do not prove a continuous floor.
No worker or Boat box was created: box ID/state/expiry/stop receipt are null.
