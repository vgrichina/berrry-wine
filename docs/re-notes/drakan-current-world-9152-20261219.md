# Drakan current original loading failure, 2026-12-19

The original demo reaches its genuine New Game → Normal loading screen, then
**calls through NULL at batch 15,522**. No living world, player movement,
flight, attack or normal Quit is proved. This is a new ordinary CLI run of
current main, separate from the closed November identity/custody investigations.
Guest input and the bounded original disassembly served Windows 98 emulator
compatibility only. No emulator change or game patch was made.

Evidence: `scratch/runs/drakan-current-world-9152-20261219/`.
The [performance preparation](../perf/recipes/drakan_demo/current-world-9152/README.md)
is **UNREADY**, with no snapshot, complete WARP, replay or CPU/FPS measurement.

## Original media recovery and remaining registered-closure gap

The installed directory contained **zero surviving files**, despite retaining
its directory skeleton. Recovery downloaded only the Archive.org Win98 A–D
[individual Drakan cabinet member](https://archive.org/download/win-98-games-a-d.-7z/Win98_Games-A-D.7z/DrakanOrderOfTheFlameDemoD3D%2Fdata1.cab),
not the collection, retail media or a replacement EXE. The downloaded cabinet
was 58,285,643 bytes, SHA-256
`fa10f991addd9feea233c5fccb01398a38e06ca47f5ec8e20869e789da947631`.
`archive-list.html`, `cab-list.txt`, `cab-test.log`, `cab-extract.log`,
`recover.cjs` and `media.json` preserve its listing, integrity test and exact
payload-to-guest mapping. The maintained `is-cab.js` parser did not support
this older `0x01000004` cabinet header; system `unshield` successfully tested
and extracted all **62 files**, totaling **67,825,497 bytes**.

The original path spelling comes from the cabinet listing; unshield's host
directory underscores were not used as guest paths. Extraction restored the
payload under the existing installed root, with lowercase Windows paths.
The EXE (516,096 bytes), RFL (1,605,632 bytes) and readme match the three
previously recorded SHA-256 values in the startup note. Every recovered file
was hashed again after the run. The original readme and copyright notices
remain intact. This is **cabinet media recovery, not installer acceptance**.

The historical **64-path registered closure is not recovered**: the cabinet
has 62 files including the EXE, whereas the old registration described EXE,
manifest and 62 companions. The identity and contents of the extra installed
file are UNKNOWN; neither an INI nor any other installed output was invented.
The existing manifest generator correctly refused at **1,639,706,624 bytes**
available, below its unchanged **2 GiB** guard. No manifest was created.

The permitted distinct launch used the 62 authenticated payload files through
maintained explicit `--vfs-mount=HOST=GUEST` arguments. Every guest path is
under `c:\program files\psygnosis\drakan demo`, matching the original layout;
CWD and executable guest identity match that directory. A hard link to the
original EXE outside its registered host path avoids automatic loading of the
absent manifest. This is an explicit VFS launch with read-only host inputs
and ordinary in-memory guest writes, **not `--app=drakan_demo` acceptance**.
It supplied no registry, INI, save, quality, clock or configuration seed.

## Reviewed actual route

`command.json` records the literal arguments: Node **24.18.1**, batch size
**20,000**, maximum **1,000,000 batches**, internal **580 seconds**, independent
native **600-second** scope with **620-second** cleanup deadline. Guest service
clock, audio and interpreter settings were defaults. Slot 1 was held around
the native supervisor; no remote box or additional worker was created.

1. At batch 10, `warning.png` and `warning-state.json` show **Drakan Beta Demo
   Warning**, actual process 1000/thread 1 and focused live **OK/IDOK**. Balanced
   ordinary Enter dismissed that warning.
2. The genuine **Riot Engine Options** sheet appeared. `options.png` and its
   structured state show Primary Display Driver (Wine Assembly DirectDraw),
   **640×480×16**, dithering/shadows checked, bilinear filtering and High texture
   quality. These were the game's genuine first-run defaults. Enter left the
   sheet open. An ordinary reviewed mouse down/up at its OK button advanced
   to the rendered Psygnosis presentation. No option was edited.
3. Reviewed DirectInput Enter pulses advanced the intro to the main menu.
   `new-hover2.png` shows the New Game gem red before its stationary balanced
   DirectInput click. `difficulty.png` shows the genuine difficulty panel;
   `normal-hover2.png` shows Normal red before its click.
4. `loading.png` shows actual Loading. During the next 10,000 requested steps,
   the original called through NULL at **15,522**. The resulting capture is
   black; it is not a world or story checkpoint.

`stdout.log` retains the first failure, including:

```text
[eip-zero] guest called through NULL at batch 15522
  dbg_prev_eip=0x00439c85
  [0x074ffad8] = 0x00439c93 <-- ESP
```

Original disassembly in `null-call.asm` / `surface-create.asm` shows:

```text
439c85: mov eax, [ebp+0x44]
439c88: lea edx, [esp+0x10]
439c8c: push edx
439c8d: push eax
439c8e: mov ecx, [eax]
439c90: call DWORD PTR [ecx+0x50]
439c93: cmp eax, ebx
```

The exact object, vtable and target operands were not retained. The next
unknown is which object reached this call and why its target was zero.
This evidence establishes neither a specific DirectDraw defect nor a game
source bug. All cabinet assets and original guest mappings were verified;
the historical extra installed-file gap remains explicit.

## Limits, cleanup and validation

The controller did not inspect the NULL-call diagnostic between individual
ACKs: its long step request continued to batch 18,903. An additional 1,000-step
observation and capture were submitted before offline log review, reaching
19,903. These acknowledged steps are **not guest progress**. After recognizing
the terminal failure, the worker saved `first-blocker.json`, closed further
control locally and sent identity-checked SIGTERM to its owned process group.
No endpoint was contacted afterward. A future controller should stop on this
runtime diagnostic rather than accept `ran` as proof of healthy execution.

The scope ran **320.955 seconds**, ending at `2026-12-19T07:01:43.699Z`.
Native receipt: **exit 0, no signal, no leaks**, following explicit cancellation;
this is **not normal game Quit**. Both recorded PIDs are absent and the launch
command/owned lock holder exited. The sampled minimum free space was
**1,580,019,712 bytes**, with no disk or deadline trigger. Foreign WIP, frozen
actions, recovery maps, RAW donors and reader-gated files were untouched.
Box ID/state/create/delete/expiry/stop receipt are all **null**.

Tested source was canonical Git
`ca85e9882fd6a34b8e1690e1655a1996d0ca626f`, with no owned production overlay.
All **163 compiler input hashes** match the retained facts. Compiler and runtime
source closure is unchanged from the successful Node 24 locked full build at
`31fbfd72a16036ff6113c2cd865aa61fad0eea7b` retained in task 9128.
The reused **2,916,888-byte** module is SHA-256
`90891bc0609bac33acb4b7fe6189310f0e302a06f5470d47ea456a6d46919cf0`;
actual runtime compilation matches. All **142** recorded runtime source reads
match canonical Git. Region-map SHA-256 is recorded in `preflight.json`.
The excluded foreign WIP patch identifies what was not tested.

`audit.cjs` verifies original media, canonical source/module hashes, exact
NULL-call evidence, all **243** ACKs and **206** step counts, balanced input
edges and absent native PIDs. Its first two offline checks exposed helper
assumptions about absent-PID exceptions and a subsequently occupied shared
slot; those were corrected without another guest process. No focused emulator
regression was added because no causal implementation change was established.
No second original was launched: neither a demonstrated task-local launcher
error nor a tested causal repair permits it here.

The redundant downloaded cabinet was removed after preserving its URL, size,
SHA and original installed payload. Recover it by downloading that exact member
and checking all three before extraction; preserve surviving files and do not
rerun `recover.cjs` over a populated root. `source-base.txt`, facts, module,
runtime read ledger and owned helper/patches preserve recovery without a
source-tree snapshot. Old endpoints and closed scopes must not be reused.
