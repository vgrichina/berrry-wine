# Dungeon Siege demo

Original installer: `test/binaries/win98-games-a-d/DungeonSiege-demo-D3D.exe`,
192188416 bytes, SHA256
`a501306cad88c0fc41f986d92109343d68ac79fc11aaa6611724d84be628f3f8`.
The CAB starts at byte464312, spans191706128 bytes and contains37 files totaling
206866962 extracted bytes. `tools/extract-dungeon-siege-demo.js` checks source
identity, cabinet entries, integrity and file sizes; extraction does not imply
Windows installation. Original `DungeonSiegeDemo.exe` is3608640 bytes, SHA256
`8df1ba314073f8e9e7b48c7ed0fd3a976b1dafb722bffcb41f613a4c60a421ab`.

The experimental local registration uses the extracted executable, original
BinkW32.dll and Mss32.dll, and a generated companion-file manifest. The GAS file
is required at startup; other companions load lazily. This is not a public app.

## ESHAREDHEAP_LINEAR_ACCESS in GetProcAddress fixed (2026-12-10)

The 2026-12-10 corpus sweep trapped at batch 535 with
`ESHAREDHEAP_LINEAR_ACCESS` from `$g2w_slow` <- `$resolve_image_export` <-
`$handle_GetProcAddress`. The route: the EXE `LoadLibraryExA("SHFOLDER.DLL")`,
shfolder's `SHGetFolderPathW` stub does `LoadLibraryA("shell32.dll")`, which
returns our built-in alias `0x400000` (the EXE's own base), then
`GetProcAddress(0x400000, "SHGetFolderPathW")`. That takes the main-EXE export
path, and **DungeonSiegeDemo.exe's data directory 0 is not an export
directory**: RVA `0x3001b0` (size `0x27f53`) points at arbitrary .rdata, so
NumberOfNames reads `0xfd9269c0` and every table RVA lies past SizeOfImage
(`0x37d000`). Before the shared heap (2ef390475~1) the name walk ran for about
60 s (536 batches in 121 s) and then fell through to the API-by-name thunk;
from 2ef390475 on, base+garbage reached the Win98 shared arena and
`$g2w_slow` refused it. 2ef390475's refusal is correct; the bug is the
unbounded walk. `$resolve_image_export` now bounds the directory, the three
tables, each name RVA and the function RVA by SizeOfImage, as the Windows
loader does, so a malformed directory exports nothing and GetProcAddress
falls through at once. After (box, 60 s coop): the EULA dialog, no trap.
Test: `test/test-getprocaddress-sparse-name.js` (five malformed-directory
shapes; traps with ESHAREDHEAP_LINEAR_ACCESS before the fix). Evidence
`scratch/runs/20261210T1050Z-heap-zuma/`.

## Startup blockers

- ANSI resource enumeration and nested callbacks were fixed in main77cca122f.
  A fresh original run passed that chain and reached EIP`0x617fcc`, the original
  `jmp [0x6f521c]` import for KERNEL32.VerLanguageNameA, with language`0x0409`.
  Evidence: `scratch/runs/20261009T0003Z-dungeon-siege-verlanguage`.
- Mainbab6e2494 adds generic VerLanguageNameA/W. See
  [the API handoff](../../ops/handoffs/version-language-20261009.md) for contracts,
  source pins and passing tests. Fresh original browser run20261009T0110Z-dungeon-siege-lazy-rtf passes this
  blocker, then traps at EIP`0xc35ac0`: fs_create_file_result opens lazy
  EULA.RTF (6532bytes), and its RTF stylesheet-expansion shim touches
  `entry.data` synchronously. The async-only provider throws VfsPendingError.
  Fix the generic file-open/RTF-consumer boundary; do not hide it with a
  blanket eager manifest or skip formatting only for lazy files.

The demo EULA window now renders; player-controlled gameplay is not qualified. Do not
count installer extraction or an API regression as gameplay, FPS or audio proof.
Older stopped-box evidence at bx_hgju4y2b is a separate recovery permission
boundary; newer fresh tests do not recover or overwrite it.

## Lazy RTF open fixed (2026-10-09)

Main b493bc3b9 parks CreateFileA/W while its RTF compatibility consumer loads
the file, preserving the original bytes and expanded read view. The unchanged
manifest still has1 eager and33 lazy companions. Original startup now displays
the EULA, with HTTP206 for EULA.RTF bytes0-6531. Capture:
`scratch/runs/20261009T0125Z-dungeon-siege-eula`; native tests:
`scratch/runs/20261009T0122Z-lazy-rtf-open`. Accept was not pressed because the
user instruction says not to answer approvals; an explicit decision was requested.
Browser56868/Chrome56883 exited0; temporary box stopped. This is startup progress,
not gameplay/FPS/audio qualification.
