# Pharaoh: one Granary, road access still unresolved

Evidence: `scratch/runs/pharaoh-progress-20261205T0243/`.

Continued qualified **S37242** from
`pharaoh-food-progress-20261205T0144/city.wasnap` with absolute Node
`/home/user/.nvm/versions/node/v24.18.1/bin/node` and the exact predecessor
`restore/runtime.json:args`. The retained module is still
`scratch/runs/pharaoh-current-checkpoint-20261205T0047/current.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Overlay, save-vfs and `.sav` suffix fingerprint paths were preserved.
These are original guest controls solely for Windows 98 emulator compatibility;
no patches, cheats, WARP/CPU capture or production code changes.

The new food-chain construction is **one Granary**, placed at **(430,415)**
after ordinary Clear Land at **(450,450)**. Treasury **13,056 → 12,806**
confirms its **250 Db** cost. It persists after physical UP, cancellation,
pointer withdrawal and separate normal restore. Earlier invalid previews and
the rejected placement at (370,440), which displayed “Must build on cleared
land,” did not debit funds and are not counted as construction.

**This Granary is not operational yet.** Its final query explicitly says it
is not adjacent to a road, has no employee access, and has **0 employees
(12 needed)**. An initial road drag (300,420)→(390,465) made no debit.
A slower drag (390,390)→(390,420) spent **1 Db**, final treasury **12,805**,
but the later query still reports the same warning. Do not treat that single
road tile as a completed connection. A useful next task is to connect this
Granary to the existing housing road and verify the warning disappears and
workers arrive, before claiming food storage or proceeding to Bazaar service.
Final population **162**, June 3500 BC. The existing lodge, Well and housing
unlock are retained progress, not new achievements here. No Bazaar was built;
food delivery to the occupied northern house remains unobserved.

## Personally viewed captures

| Capture | Observation |
|---|---|
| `01-before.png` | Actual restored city: May 3500 BC, population154, treasury13056, existing lodge, no southern Granary. |
| `02-storage-menu.png` | Granary250Db and Bazaar40Db offered by Storage and Distribution. |
| `07-granary-built.png` | Despite the provisional filename, this is the rejected first placement: cleared-land warning, no building, no debit. |
| `08-cleared-site-preview.png` | Valid green building preview after clearing; not itself construction. |
| `09-granary-built.png` | New Granary persists, treasury12806; original instruction says to build bazaars to distribute food stored here. This text does not prove stored food. |
| `11-granary-query.png`, `13-granary-connected-query.png` | Both show no road/access, 0/12. The second filename does not establish connection. |
| `15-road-built.png`, `16-granary-final-info.png` | One-deben road debit, but final Granary warning remains unchanged. |
| `17-checkpoint-plus5.png`, `18-restored-plus5.png` | New checkpoint and actual normal restore at S42853, complete PNGs byte-identical and personally viewed. Initial restored-image preview showed only a few rows; reopened full image before review. |

## New normal checkpoint and recovery

**S42848**, `city.wasnap`, **16,853,241 bytes**, SHA-256
`3d0c93d8b8a6bc002f92422aedeac266c6f40038f7e1d9f4fe1bc736bae3a8f3`.
Production container reader verifies all hashes, **19 host parts, four
instances**, VFS v2. Save status was `done:true` before quitting. A separate
actual normal restore starts at S42848 and advances five batches to **S42853**.
The full PNG pair shares SHA-256
`edba1af75b4be7246891298b79522f7d2ba8340ae771d1454a578cabd40de061`;
EIP agrees and physical input is released. No strict memory/import-crossing
equivalence was measured. Use the new `restore/runtime.json:args`, retaining
the original module and all overlay/save-vfs/suffix arguments.

Demo Save game remains disabled in the qualified route; no authentic guest
city save is claimed. The unchanged input Citizen.sav is not a city save.
All **327 pinned inputs** match postflight; **120 observed CommonJS sources**
agree between the successful continuation, restore and postflight files.
Git plus `action4/source.patch`, `action4/runtime-new-files.patch` and
`owned-new-files.patch` supply source recovery. All qualified/open comparison
inputs remain at their original paths; none were archived, removed or copied
as media/modules. The predecessor's historical unqualified retention gap was
not revalidated.

## Admission failures and closure

Three earlier scopes never spawned a guest or attempted a restore. The
polling admission was intentionally closed (143); the subsequent slot3-only
blocking wait was closed (143) after the board identified a long corpus
collection there. The first any-slot helper then read its claim JSON before
publication completed and exited1. Its admitted controller wrote runtime
arguments but was swept before guest spawn. The helper was corrected to
exclusive-directory claim plus atomic JSON rename before fresh `action4`.
These admission failures and all unconsumed requests are retained honestly;
closed endpoints were never contacted. There was no failed-restore retry or
automatic-review rejection.

Successful `action4` and `restore` each have guest/native exit0, drained
stdout/stderr and `leaked:false`; tracked processes are absent. One weighted
flock slot was used for the exactly-512-MiB guest, with losing waiters cancelled
and locks released at closure. Admission and native supervision are finite;
no obsolete ordinary-budget lock. The coordinator's whole-fleet2455MB
reservation preceded the initial launch; preflight free space was
8,994,377,728 bytes. Native sampling across successful scopes stayed above
6GB (minimum **7,198,539,776 bytes**); sampling is not a continuous-floor proof.
Evidence is below100MB including finalization, with before-write guards and
a compact evidence checker. No workers or Boat boxes: box ID/state/expiry/
stop receipt are all null. Ownership and the finite board watcher are released
before publishing `result.json` last.
