# Trespasser (demo)

DreamWorks Interactive, 1998. First-person physics adventure, Direct3D
(DirectX 6) or software. Candidate `trespasser-demo`, app `trespasser_demo`,
local only.

## Source and layout

- archive.org `trespasser_201401`, `trespasser.zip` (31,214,964 bytes,
  sha1 5d847447cf84041d35c849757fa2e9ee30b086eb). A ready-to-run tree:
  `demo/trespass.exe`, `demo/SMACKW32.DLL`, `demo/data/` (`Menu.tpa`,
  `Stream.tpa`, `pv.wtd`, menu `.ddf`/`.tga`). Guest `c:\demo`.
- The readme carries no redistribution grant, so `localOnly`, never deployed.
- Imports `MSVCIRT.dll` (old iostreams) besides `MSVCRT.dll`; the real
  `msvcirt.dll` comes from the VC6 redistributable (test/binaries/dlls,
  `SOURCES.md`).

## What it needed

- 6d1aa2e27: `msvcirt.dll` loadable; `LoadLibrary("A3d.dll")` fails as on a
  stock Win98 box (it got image_base, found no `A3dCreate`, freed it and
  called through NULL; with NULL it uses DirectSound); `DDCAPS2_CERTIFIED`
  (else a "Direct Draw NOT certified" box).
- `reservedPageFaults: true` (registry): its memory manager reserves pools
  (16-32 MB each, a 128 MB page pool at 0x0f530000) and commits pages from its
  access-violation handler on first touch. Without the fault, untouched
  reserved pages read as the NULL sentinel: the level's object list (reserved
  at 0x0e350000, 0x186a0 bytes) read zeros and the loop at 0x5deb05 called
  through NULL at batch 4238. Diagnosis: `--dump-vmap` showed 0x0e350000 NOT
  MAPPED; a `--watch-js-only` on it showed unrelated writers, which were all
  writes to other unmapped pages landing on the shared sentinel.
- 17db3fe35: its AV filter commits at the faulting address less 16
  (`VirtualAlloc(0x17530ff0, 0x1000, MEM_COMMIT)`); VirtualAlloc now commits
  every page of an unaligned range (it rounded only the size: 4532 faults,
  then 0xC0000005). And x87 `DC D8` (`fcomp st(0)` alias) at 0x539172.

## Route (headless, `--batch-size=100000`)

Guest 640x480.

| batch | input | result |
|---|---|---|
| ~3800 | - | main menu (Play Demo / Load / Options / Exit) |
| 3810-3835 | move to 310,100 then 310,107; click | level load ("World Initialization", "Level File Copy") |
| ~5000 | - | first level, "Press 'Q' to jump" |
| 6010-6105 | mouse right in 8 px steps | Anne turns |
| 6130-6530 | hold S | walks forward |
| 6600-6700 | hold A | sidesteps |

Holding W (run) straight at the crates in front of the spawn tipped the
camera 90 degrees and left it there -- consistent with Anne falling over in
the game's own physics, not confirmed. Options (310,285) > Controls
(318,236) shows the default keys:

| Move | Key | Hand | Input |
|---|---|---|---|
| Walk forward | S | Rotate arm | Ctrl |
| Run forward | W | Throw | F |
| Walk backwards | X | Use/Fire | Space |
| Sidestep left / right | A / D | Rotate wrist | Shift |
| Jump | Q | Move hand | Left mouse |
| Crouch | Z | Grab/Drop | Right mouse |
| | | Stow/Retrieve | E |

## Open

- The W tip-over (game physics or emulation?) is unconfirmed.
- Not tried on a phone; the touch layout follows the table above.

Evidence: scratch/runs/20261011T2210Z-trespasser-demo-claude1863.

## Browser: the level opens through LZ32

The game opens `data\DEMO.SCN` with `LZOpenFileA` and checks a 0x30-byte
header with `LZRead`. In the browser the file is streamed (lazy), and LZ32's
reads used to fail on a chunk that was not resident yet: `LZRead` returned -1
and the page said "Scene File Invalid." while the CLI (eager files) loaded the
level. 196ea863c makes LZRead/LZOpenFile/LZInit park like ReadFile; the level
now loads in the page (Threads, WebGL). Reproduce the browser's file policy
headless with `--lazy-ranges=5`; diffing the eager and lazy runs' file
accesses (`tres-lazydiff.sh` in the evidence folder) is what found it.

## Current default browser: first short walk (2026-12-12)

Published main `cce689c72ff93bf848db720381354634d7a76a6d`, freshly built with
Node 24.18.1 under the build lock, reached the original menu, **Play Demo**,
the actual **World Initialization / Level File Copy** screen, and the first
world. All 157 compiler inputs matched that commit; module SHA-256 was
`96523c8d7644aa4f84a130f36cfabd2176e64aaa967c9b546696cbdf7dd67d9b`.
The registered app used its normal `C:\demo` layout, 512 MiB, default Worker
threads, deadline clock, audio and page renderer settings. No saved state,
clock override, guest inspection, new guest patch or compatibility change was
used. The existing reserved-page, unaligned-commit, x87 and lazy-LZ32 fixes
were preserved. The AudioContext was running at 22,050 Hz; physical audibility
was not assessed. The renderer observer saw no D3D render endpoint, so this
run does not establish a hardware-renderer result.

After two no-input world observations, exactly one trusted browser **S**
keydown/keyup pair (204.68 ms, requested 200 ms) used the game's walk control.
Nearby crate edges and ground texture moved slightly relative to the distant
hills; their displacement remained in the later no-input frame. The camera
also settled between release and that frame, so neither a distance nor exact
zero post-release velocity is claimed. The later frame showed the ordinary
`Press 'Q' to jump` prompt. The run stopped there, without another gameplay
action. No W, turn, jump, firing, object interaction, fall probe or deeper play
was attempted. No generic compatibility blocker was demonstrated, so only
these notes changed.

The initially empty candidate tree was recovered missing-only from the exact
31,214,964-byte ZIP above: 200 original members, no surviving or zero-byte
files to overwrite. The missing MSVCIRT was recovered from the pinned VC6
wrapper and inner redistributable in `test/binaries/dlls/SOURCES.md`; its
77,878 bytes matched SHA-256
`647f7534aaaedffa93534e4cb9b24bfcf91524828ff0364d88973be58139e255`.
Original SMACKW32 and MSVCRT were used. All originals and the generated
size-accurate browser manifest remained unchanged after the runs. The supplied
readme and installation instructions were read; no redistribution grant was
found. Local only, no deployment, native installer **untested** (the supplied
instructions say to unzip and run the executable).

An earlier browser scope reached Play Demo but the observer stopped it on
`worker thread 2 exited (unexpected-eip=0)`. Host source treats this as a
thread-scoped exit with code 1 and retires that Worker; it does not stop the
main host. Its guest cause remains unknown. That scope was closed before a
separate fresh ordinary launch; a later command was refused locally without
contacting the closed endpoint. The same diagnostic occurred in the second
run, followed by replacement of the thread and successful world entry and
the short walk. This is retained as a caveat, not described as a fixed or
proven-benign thread exit. Both browser scopes released memory, exited with
both output EOFs, and closed their server and temporary profile. The first
native scope exited 1 because of the observer; the successful scope exited 0.

Evidence: `scratch/runs/trespasser-current-browser-runtime-blocker-fix-20261212T3860/`
(source/media pins, fresh build and LoadPE gate, trusted input journal, six
selected PNGs, failed-scope record, native receipts and closure checks).
