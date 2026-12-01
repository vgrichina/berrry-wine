# Age of Wonders (beta demo)

Triumph Studios / Epic / GoD, 1999. Tutorial plus one scenario ("The First
Conflict"). Registered as `age_of_wonders_demo`; version string 0.86.0140.

## Fixture and install

- Source: `test/binaries/win98-games-a-d/Age Of Wonder I demo-SW.EXE`, an
  InstallShield PackageForTheWeb wrapper (44 MB) around a Disk1 set
  (`setup.exe`, `_setup.dll`, `data1.cab`, ...).
- Installed headless in three stages, each child captured with
  `--capture-launch` because CreateProcess does not run a child in the CLI:
  1. `run.js --exe=<wrapper> --capture-launch=cap` -> `setup.exe /SMS`
  2. `run.js --exe=cap/.../setup.exe --args=/SMS --vfs-include='*' --capture-launch=cap2`
     -> `c:\windows\temp\_istmp1.dir\_ins5576._mp`
  3. `run.js --exe=cap2/.../_ins5576._mp --exe-guest-path=<same> --vfs-tree=cap2
     --control --frozen --save-vfs=inst --save-vfs-prefix='c:\program files'`,
     then Yes (licence), Next (destination), step until Setup Complete, quit.
  The tree (782 files, 93 MB) lives at `Age Of Wonders demo-SW/installed/` and
  mounts at `c:\program files\triumph studios\age of wonders beta demo\`;
  `node tools/gen-win98-games-a-d-manifests.js` writes its manifest.

## What it needed (2026-10-06)

1. **OFT-less imports (44b311d2).** A Delphi 3 app with runtime packages:
   `aow.exe` imports 19 `.dpl` packages and they import each other, all
   through Borland import descriptors with OriginalFirstThunk 0.
   `$patch_caller_iat` stopped at OFT == 0, so the EXE (mapped before any
   package, every slot a stub) was never bound: first call trapped as
   `UNIMPLEMENTED System.LoadResourceModule@83E68268`. Test:
   `test/test-dll-import-no-ilt.js`.
2. **OBM_CHECKBOXES (44b311d2).** VCL loads it at startup to size check boxes
   (id 32759 trapped in `$gdi_bitmap_create_system`).
3. **Low VirtualAlloc arena (`virtualAllocTop: 0x10000000`).** Loading the
   scenario span forever in `ilpack.dpl` `0x552111ea` (a colour-keyed 16-bit
   span copy) with ECX ~0x8FB02614. Cause: the record skipper at
   `ilpack+0x55211188` does `lea esi,[esi+edx+3]; and esi,0x0FFFFFFC`, which
   drops the top nibble of a pointer; Win9x never hands out heap above
   256MB, our top-down arena starts at 0x7F000000. Not the uop tier
   (`--no-uop` stalls the same). Test: `test/test-virtual-alloc-top.js`.

The packages must be seeded explicitly (`dlls` in `lib/apps.js`, VCL30
first): `resolveDllGraph` only follows dependencies whose names are in
`lib/dll-registry.js`.

## Route (CLI, default batch size)

Batch numbers from `scratch/runs/20261006-aow-demo-move/route.txt`:
300K first orb (crossed swords) -> Game Type; 340K "Single Computer" ->
Select a Map; 375K "first conflict.hsm", 389K Select -> scenario setup
(Elves = Human vs Halflings, Orcs, Goblins CPU); 423K Start! -> loading;
~700K "Gildesh, Let the game begin". Then: click the banner (briefing
book), click the bookmark (research book), pick a spell (Haste) -> map.
Click the party on the town (222,205) to select it (leader + 3 archers,
26 moves), click a hex (298,262) to plot the path, click it again to move.

Evidence: `scratch/runs/20261006-aow-demo-move`.

## Ordinary town production (2026-12-01; completion not established)

Run `scratch/runs/20261201-aow-town-recruitment/` used one ordinary Single
Computer / The First Conflict start, default human Elves and three CPU
opponents. All 781 registered manifest entries, the EXE (2,128,384 bytes),
manifest and explicit 19 DPL seeds existed and matched their declared sizes
before launch; hashes are in `media-preflight.json`. The registered seed order,
working directory, required-files policy and `virtualAllocTop: 0x10000000`
were preserved. No installation, extraction, download or media copying.

Personally inspected full captures establish more than leader movement:

- The scenario briefing and Research Spell book worked. Haste was selected
  through the offered book. The world began on Day 1 with 275 gold and a
  four-unit party (leader and three archers).
- Clicking the starting town `(222,205)` selected the party; another click
  selected the structure **Thungail**, an Elf town producing Merchandise.
  Enter `(500,413)` opened the town. Its queue was empty, with repeat off.
- Change `(551,367)`, then the first unit `(42,195)`, offered **Elf Archer**,
  **17 gold**, **2 turns** (`25-affordable-unit.png`). Produce `(550,369)`
  actually changed the queue to `1. Produce Elf Archer`, `2 turns left`,
  with repeat still off. Gold changed **275 → 258**, exactly the quoted 17
  (`27-production-started.png`). Merchandise income 21 became base income
  17; this income change is separate from the purchase debit.
- Exit `(550,409)` returned to the world with the production status visible.
  The rightmost bottom button `(617,459)` finished the Elves' turn; the
  adjacent `(582,459)` selects a party, not End Turn. After the CPU turns,
  Day 2 appeared. The party still had four units, gold was 263, and the town
  showed **Elf Archer, 1 turn left** (`35-day-two-production.png`).
- The second ordinary End Turn reached an **“AI FAILURE”** modal at batch
  7168 (`37-completion-check.png`), while the town still displayed one turn
  left. This is the first gameplay failure observed. The attempt stopped
  there, without dismissing the modal or retrying. No completed Archer,
  five-unit party, post-completion withdrawal/persistence, or combat is
  established. The modal alone does not identify an emulator defect.

These batch numbers use 100,000-block batches, 16 ms guest clock per batch,
repaint every batch, 160 ms DirectDraw present floor, and fixed 512 MiB memory.
They are not interchangeable with the historical default-batch route above;
navigation followed fresh full captures. Each request advanced at most 32
batches in aggregate, including independent physical UP advancement. Final
capture diagnostics showed mouse mask 0, no physical keys held, and empty
scheduled/pending/renderer queues. This is release evidence at failure, not
post-recruitment durability.

Only the accepted existing `20261130-directdraw-caps-output/baseline.wasm`
SHA-256 `855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`
(published provenance `6a22dc4d449`) ran with `--no-build`. Current source
diverges. The frozen rejected GetCaps WIP was not fixed, built, tested,
executed or committed. Saved caller/driver/shared startup were fixture-tested
before launch using the pinned absolute Node 24.18.1 binary (SHA-256
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`):
production parser/evaluator, real `renderer.canvas` PNG encoder, intended
diagnostic exports and missing-export negatives, schema/aggregate-64 rejection,
eight chunked atomic publications and duplicate claim/reply rejection,
independent finite key/button/drag release during driver stalls, extensionless
ready JSON parsing, malformed-ready delegated cleanup, and a reply delayed
over 60 seconds. Fixture/live namespaces were disjoint and live was pristine.
The saved caller, with matching immutable 75-second request expiry, was reused
unchanged in live operation; no inline caller or live helper edits.

Ordinary harness quit closed the single `tools/native-supervise.cjs` native
scope in about seven minutes, inside its immutable 20-minute envelope including
closure. Runtime, release process, driver, supervisor and watcher returned 0;
runtime and supervisor stdout/stderr EOF and the actual outer tool wait were
verified. All recorded PIDs were absent and the owned disk TMP was removed.
Evidence, hashes and recovery details are in the run's `REPORT.md` and
`result.json`. No guest-state/resource/time writes, cheats, seeded save, Wine,
workers, SHM, boxes or deployment were used.

## AI FAILURE: static cause boundary (2026-12-01)

Static investigation `scratch/runs/20261201-aow-ai-failure-cause/` used only
the retained recruitment run and the registered installed EXE/19 DPLs. All
20 PE SHA-256 hashes still match that run. It did not execute a module, start
an original, contact the closed original, build code or touch the frozen WIP.

The exact ASCII string occurs once across those PEs: **aowepack.dpl**, file
offset `0x36c4c`, original VA `0x5573784c` (Delphi string length 10). Package
SHA-256 is `8599cd12092f471836d5295845b628bad081d742da2781f7ecead45c8952d2fd`;
EXE SHA-256 is `e318e9d1211e04d9fd3fe75c469158f7e61c907006acd1be4c1d5743872937a0`.
Exports and on-disk OFT-less imports identify the actual path:

- `AoWE.TAoWHSMap.NewFrame` calls `AoWE.TAIExecuter.Process` at original
  `0x55788569`; Process entry is `0x557373e4` (export 3349).
- Process installs an inner `fs:[0]` exception frame at `0x5573746a–75`,
  targeting `0x55737797`. That target jumps through `0x557010e8` / IAT
  `0x5593a680` to VCL30 `System.@HandleAnyException`.
- The catch body at `0x5573779c` loads the string; `0x557377a1` calls
  `Dialogs.ShowMessage` through `0x55701b6c` / IAT `0x5593aab4`.
  `0x557377a6` then calls `System.@DoneExcept`. Normal execution unlinks
  the inner frame at `0x5573778d–92` and jumps **over** the message body.
  VCL30's actual handler at `0x41303d3c` transfers to the registered
  handler address plus five, confirming this catch-body convention.

Thus the immediate guest condition is **an exception handled inside the AI
executor's protected work**, rather than a dedicated "AI limit reached"
message. Normal process-time exhaustion and token-cycle limits have separate
loop-exit/`TokenCyclesCaptured` paths; neither directly displays this string.
The protected region includes `TAIPlayerControl.Process`, virtual action
calls, checked integer arithmetic, BOUND checks and debug-output formatting.
The string therefore does not select a particular AI action or exception.
An exception in a limit calculation would also be caught; static analysis
does not rule that out. GNU objdump resolves BOUND instructions that the
repository's small disassembler prints as `db 0x62`; its raw xref scanner
also mislabels the string-reference instruction as `0x55737799`. The actual
instruction boundary is `0x5573779c`.

Retained load base is `0x01716000`, original base `0x55700000`:
`runtimeVA = originalVA - 0x55700000 + 0x01716000`. Consequently Process is
`0x0174d3e4`, its exception handler `0x0174d797`, catch body `0x0174d79c`,
and message call `0x0174d7a1`. The final sampled EIP `0x00715514` maps into
VCL30 at `0x41309514`; it is a modal-time sample, **not the throwing EIP**.

Retained input/diagnostic logs contain no exception record, class, message,
throwing address, stack or AI object/action state. The original used
`--quiet-api` with input tracing, not an API/exception trace. Its ole32/shell32
missing-PE warnings have no recorded causal link to this catch. Therefore
guest AI defect/exception, an unmet prerequisite and emulator semantics
remain unresolved. Recruitment completion remains unproved. No repair is
justified by this evidence alone, and no Windows/Wine reference claim is made.

The smallest next test, **requiring separate runtime authorization**, is to
stop on this Process exception handler before it discards the exception:
at original `0x55737797` (recompute runtime VA from the actual module base),
retain registers, stack and the exception record pointed to by `[esp+4]`.
VCL30 reads code at record `+0`, exception address at `+0x0c`, and Delphi
exception parameters at `+0x14/+0x18`. Also retain the active exception
object/class/message and AI executor/player/action state before `DoneExcept`.
This distinguishes a range/overflow/assertion/OS exception and identifies
the guest throw path without a broad trace. Only then choose a focused
emulator semantic test or prerequisite repair. If that still requires real
Windows behavior, the coordinator must obtain an owner Windows VM reference;
do not infer it or use Wine.

## Open

Audio (Galaxy Sound System, `galaxy.dll`; it imports ole32 which falls to
WAT stubs), FPS, the browser route.
