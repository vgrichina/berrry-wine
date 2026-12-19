# Original WinQuake startup, 9192 (2026-12-19)

**PARTIAL.** Original WinQuake with the documented `-dibonly` switch reaches
the START world, moves, fires (shells **25 → 23**), and quits through the
guest menu with native exit **0**, no signal and no tracked leaks. Its output
has visible colored pixel artifacts. Correct rendering is **UNREADY**; this
is an explicit GDI mode observation, not a default-path repair. Default
startup still fails with `ESHAREDHEAP_ACCESS`. No emulator or game code changed.

Evidence: `scratch/runs/winquake-startup-9192-20261219/`. The completed
[9176 family investigation](quake1-shareware-family-9176-20261219.md)
remains authoritative for the earlier DOS/GL runs and package recovery.
Closed task-owned logs use verified gzip; `log-storage.json` pins both raw
and compressed identities. Read them with `zcat -f`, or restore an exact
historical path using this run's `recover-logs.cjs RELATIVE_PATH` before a
raw-only consumer. The recovery helper enforces the owner disk floor.
Runtime tracing and guest input here served only emulator compatibility.
No restricted game/companion disassembly, binary patches, Wine reference,
new media search, retail content, source-port executable or public deployment.
Original licenses and notices remain in the mounted tree and archives.

## Media and exact source

Freshly checked all three retained packages at
`scratch/runs/coordinator-quake1-media-20261219T0718Z/`, every prior 29-file
fixture inventory hash, all nine `wq100.zip` members against their mounted
bytes, and each variant's complete registered inventory. See
`packages-verified.json`, `media-verified.json`, `wq100-members-verified.json`
and `variant-inventory.json`. Publisher authentication remains UNKNOWN.

| Registered entry | Mounted files | Total bytes | Game PAKs |
|---|---:|---:|---:|
| `dos_quake` | 16 | 19653186 | 1 |
| `winquake_shareware` | 27 | 20418562 | 1 |
| `glquake_shareware` | 27 | 20418562 | 1 |

The two Windows entries deliberately share their complete manifest. These
counts describe mounted files, not a claim that every mounted DLL executes.
The DOS alias and Windows mounts resolve to the **same physical file**:
`test/binaries/shareware/quake1-original/quake/ID1/PAK0.PAK`, 18689235 bytes,
SHA-256 `35a9c55e5e5a284a159ad2a62e0e8def23d829561fe2f54eb402dbc0a9a946af`.
There is no alternate PAK. The 9176 directory inventory records 339 members.

`wq100.zip`: 344416 bytes, SHA-256
`5c8809247c65d627608a71bed3b1ca9ecabe06843051ba2c75b6753dba698944`.
Original `WINQUAKE.EXE`: 553472 bytes, SHA-256
`e0f12ec4dc4026d7aaa949f96b237fdc773e1546fb99d44be707f01c1f28b3b9`.
The other eight original ZIP members are WQ.BAT, WQREADME.TXT, PMPRO16.DLL,
PMPRO32.DLL, WDIR16.DLL, WDIR32.DLL, WDIRNOP.COM and WDIRNOP.PIF.

Initial strict pull was blocked by incoming `src/10-helpers.wat` changes
overlapping foreign WIP. Nothing in that file was edited, stashed or reset.
Both runs use canonical Git
`201e30fca7137e10ecb7ed041b6824e21c276a7a`, with **no source overlay**.
The retained source-view loader excludes foreign WIP without changing it;
its per-process ledgers verify 140 / 136 Git source reads respectively.
All 163 compiler inputs match the already tested 9176 module/facts exactly:

* Base module SHA-256: `90891bc0609bac33acb4b7fe6189310f0e302a06f5470d47ea456a6d46919cf0`.
* Snapshot-control twin: `d8bcf0086801fbefe67d762308428ea60c017101110b8f5526d9d3879b342d27`.
* Facts SHA-256: `b3cada0453ce651bc4d7f625424db4f74ff45110e8f3d952935c1f6fc947f337`.

Module/facts stay at their retained 9176 paths. `source-module.json` verifies
the full compiler closure; `module-transform-proof.json` proves the maintained
snapshot transform reproduces the retained twin byte for byte. This is a
reproduced transform, not a separately installed live compilation observer.
The Node 24 locked full-build PASS is the prior 9176 build, reused because
every compiler input matches; no fresh full-build PASS is claimed here.

## Default failure: established operation, remaining unknowns

One fresh default finite scope, 07:51:28.013–07:51:29.064 UTC, native exit 1,
signal null, termination cause null, no tracked leaks. No control endpoint,
retry or external termination. `default/command.json`, `stdout.log`,
`stderr.log` and `native/receipt.json` preserve the failure.

The command uses the existing registered entry, default audio/clocks/quality,
`--batch-size=20000 --max-batches=1000000 --max-seconds=580`, and a maintained
600-second native supervisor deadline / 620-second cleanup deadline.
Diagnostics are `--trace-api --trace-to=1200 --trace-host=shared_heap` plus
`--snapshot-control`. No guest fallback switches are supplied.

The fresh API trace reaches WDIR32's startup, its legacy LoadLibrary16 and
GetProcAddress16 requests, then PMPRO32's initializer at `0x677000` for module
`0x667000`. GetModuleFileNameA in that initializer reports
`C:\quake\PMPRO32.DLL`. QT_Thunk appears immediately before the failure.
Initializer bookkeeping output can precede buffered API trace lines; it does
not establish a second independent WDIR32 fault.

The exact retained compiler facts map wasm function **378 to `$gl32`**.
The 9176 stack additionally maps function **14448 to `$win16_ft_target`**.
That helper reads a thunk target-table entry using
`connection.table + (index << 2)` through `$gl32`.
The failing authority operation is therefore **10, a 4-byte read**;
`$gl32` issues `host_shared_heap(10, guestAddress, 4, 0, 0)` in
`src/03-registers.wat`. EIP/ESP/EAX remain `0x07500b10`, `0x074ffb28`,
`0x007714b0`. Those registers are **not** the rejected pointer.

**Exact guest address, connection identity/owner, allocation lifetime and
creation cause remain UNKNOWN.** The classifier constrains the rejected
start address to `0x80000000..0x80ffffff`, but that is not an allocation
identity. The fresh trace contains no successful shared-heap import. Its
HeapCreate/HeapAlloc calls shown before the fault use a private heap; this
does not prove an exported empty authority graph or an absence of stale
connection metadata.

The maintained generic host tracer calls the wrapped import **before**
printing arguments/return (`lib/host-imports.js`), so a throwing import loses
its argument line. The selected diagnostics consequently did not capture
the exact pointer. `failed-read-map.json` records this limit explicitly.
A direct authority contract control confirms an unallocated 4-byte read
throws `ESHAREDHEAP_ACCESS`; it does not identify this original pointer.
There is insufficient evidence to diagnose use-after-free, classify a real
allocation differently, or alter a thunk lifecycle. No exception suppression,
out-of-allocation permission, fabricated driver success or guard waiver.

Further default investigation requires diagnostics that preserve the throwing
call's arguments and actual connection/lifetime state, followed by a newly
authorized bounded original run. No third original scope was spent here.
A behavior reference, if necessary, must come from an owner's real Windows
VM run. No speculative causal repair or tracked regression was invented.

## Explicit documented GDI mode

WQREADME.TXT's video switches describe `-dibonly` as using normal/framed and
fullscreen/borderless windows, excluding direct hardware access modes. The
same section documents `-nowindirect`; this task chose **only `-dibonly`**.
It did not use the README's example `-nosound` or any configuration seed.

The one software scope runs 07:52:34.456–07:55:31.064 UTC with the same
finite bounds and module, plus `--args=-dibonly --control=19192 --frozen`.
Its complete launch args, bound initial plan and actual control journal are
retained. The default failure above remains unchanged.

| Stage | Batch | Personally reviewed evidence |
|---|---:|---|
| Original attract world | 3000 | `dibonly/at3000.png` |
| Main menu after Escape | 6233 | `dibonly/settled-menu.png` |
| Single Player → New Game, START world | 14739 | `dibonly/world.png`, shells 25 |
| Up held 14739–15139, then released/settled | 16639 | `dibonly/moved.png`, player closer to center doorway |
| Control held 16639–17039, released/settled | 18539 | `dibonly/fired.png`, shells 23 |
| Escape → Up → Enter, genuine Quit/credits | 23048 | `dibonly/quit-prompt.png` |
| Y down and up queued at 23048 | exit at 23084 | guest ExitProcess(0), native receipt exit 0 |

Nine numeric key pairs balance, including the final Y release consumed during
shutdown. An initial named `Escape` pair was mistakenly sent to a numeric-VK
command; its ineffective input is retained honestly and corrected with VK27
in the same live scope. Early captures before the next completed software
frame are not treated as menu failures. No clock/audio/quality changes.

All reviewed worlds show conspicuous colored pixel artifacts; the Quit text
also has visual defects. Movement, ammunition consumption and normal Quit
are proved, **correct rendering/playability is not**. The artifact cause is
unestablished, so no palette/GDI repair is claimed. No kills, episode progress,
audio quality or physical FPS are inferred.

The expected final control EOF is recorded with `normalGuestExit:true`.
The worker sent no TERM after ExitProcess and waited for the actual maintained
native receipt. Both native processes are absent, no listener remains on
19192, and the weighted emulator lock is released. Sampled disk minima were
1519337472 / 1510449152 bytes, above the 1.5 GB owner floor; launch RAM was
above 2.5 GB. Foreign work and protected recovery maps/donors stayed intact.

## Validation and performance

Fresh Node 24 media/variant/source/closure/input audit and the existing Quake
registry test pass. There is no runtime code change requiring a new build or
regression. The performance entry is one **UNREADY preparation**, zero
measurement recipes. No snapshot, snapshot-verify, complete WARP, CPU or FPS
result. Only about 10–23 MB remained above the owner disk floor; no guaranteed
bound for complete compressed memory/host/globals plus WARP could be admitted.
No partial-state capture substitutes for that proof.

The [startup-9192 preparation](../perf/recipes/winquake_shareware/startup-9192/README.md)
records the explicit mode and a complete future route/capture plan. A future
authorized capture must first establish enough storage for maintained
compressed WASNAP and the entire WARP, pin source/module/media, bind every
future input, save within a bounded quiet interval at the reviewed world,
run maintained snapshot verification and complete replay equivalence. Keep
the default failure separate and resolve visual defects before promoting
playability. Quiet-box V8/SpiderMonkey fixed-work CPU measurement comes only
after a genuine complete recipe exists.

No Boat box was created: box ID/state/create/delete/expiry/stop receipt are
all null. Publication status is recorded in the run's final result.
