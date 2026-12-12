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

## Specific Worker-zero boundary investigation (2026-12-12)

One fresh default-browser launch on published main
`a87f1a9adc52a434794454b82c06414d5c893e17` reproduced the same TID 2 exit
after the single **Play Demo** click. The Node 24 locked full build and LoadPE
gate passed; all 158 compiler inputs matched that pinned commit, and the
browser compiled module SHA-256
`7a916049c40ca0d7332294b570f0679c9d180472fd2e9b666b41949af273121f`.
Main advanced concurrently after this build; the browser served the pinned
published sources and module, excluding foreign WIP. Earlier build-view
preflight failures are retained separately, not counted as passing builds.

Passive copies of existing Worker replies identify endpoint 3, slot 2,
TID 2, start EIP `0x5dfe20`, initial ESP `0x7e2efff8`, stack top
`0x7e2f0000`. Its first slice reply reported six blocks, EIP zero, yield zero,
no trap, `threadReturned:false`, no returned DWORD, EAX `0xffffffff`, and
ESP `0x7e2efffc`. Previous block EIPs were `0x5dff8e` and `0x403210`, matching
both retained 3860 occurrences. The terminal ESP is four bytes above the
initial seeded return slot, and four bytes below the stdcall post-return ESP
required by `$thread_return_record`. The Worker therefore did not certify a
normal entry return or report an explicit ExitThread yield. The manager kept
its existing fault exit code 1. A same-entry replacement CreateThread was
logged before host stop; replacement does not establish benignness.

**The actual guest transfer remains UNKNOWN.** Previous EIP names a decoded
block, not the consuming instruction. These replies contain no actual RET
pre-SP/target witness or SEH dispatch history. A run-local authored x86 fixture
using the production ThreadManager and real Workers demonstrates the limit:
`MOV EAX,ffffffff; RET` and `ADD ESP,4; MOV EAX,ffffffff; XOR ECX,ECX; JMP ECX`
produce the same terminal EIP, relative ESP, EAX, yield, trap and return-flag
signature as the original. Thus the original is consistent with a plain-return
ABI mismatch, but these observations cannot distinguish that from a NULL
transfer or another unobserved continuation fault. No new Windows semantics,
normal-return classification or DLL detach is justified by this evidence.

All 26 authored controls passed across cooperative and Worker backends,
including the existing normal DWORD returns, explicit ExitThread, NULL
transfers, corrupt returns, wrong cleanup and actual trap. Public wait and exit
code checks, once-only detach, joined Worker retirement and stack/slot reuse
passed. Existing SEH fault-ownership and retired-stack lease tests and the
LoadPE caller gate also passed. These are unchanged-baseline diagnostic
controls, not a RED/GREEN emulator repair or evidence of the original's cause.
No emulator code changed and no causal candidate was run.

The original scope stopped on this first unexpected exit: native exit 1,
`leaked:false`, browser exit 0 with both output EOFs, host memory released,
server closed and temporary profile removed. No closed endpoint was contacted.
Only the launch and menu click were used; no second original run, walk, combat
or deeper mission was attempted. Default Workers, optimizers, deadline clock,
512 MiB and registered `reservedPageFaults:true` remained intact. All 200
original files, original DLLs and the browser manifest still match the prior
pins. No game disassembly, dumps, guest patches, installer, new EULA acceptance,
remote box or deployment was used. The successful walk above remains intact;
this investigation does not certify the thread exit as benign or fixed.

Evidence: `scratch/runs/trespasser-thread-start-return-runtime-fix-20261212T4068/`
(`diagnosis.json`, original boundary replies, prior small fault/receipt evidence,
authored controls, source/media pins, build failures and passing build, native
receipts, publication and closure).


## 2026-12-12: actual terminal consumer resolved (4080)

The generic gap from 4068 is fixed by extending the existing NULL-transfer
record with opt-in terminal provenance; see docs/tracing.md. It records the
actual consuming threaded transfer and exact decoder instruction start,
pre/post ESP and owner incarnation. No game disassembly, code/stack capture,
new game reader, patch, optimizer exclusion or Windows semantic change.

The frozen 4068 module and the same authored 26-case fixture both preserve the
old cdecl-RET/adjusted-ESP NULL-JMP signature: EIP=0, relative ESP=4,
EAX=FFFFFFFF, yield=0, certifiedReturn=false, trap=null. Baseline has no consumer
and fails the distinguishing assertion (RED). Candidate identifies RET and JMP
with their different exact sources on both cooperative and actual Worker paths
(GREEN). Existing normal DWORD, RET-imm/folded RET, NULL CALL, bad return/cleanup,
ExitThread, trap, public Wait/GetExitCode, detach and reclaim assertions stay
unchanged. Real initialized TIDs 1..16, owner rejoin/stack reuse, warm/rearmed
cache, scalar snapshot, opt-out, active-fault and SEH-redirect diagnostic guards
also pass. Unknown source is explicit after eviction/rearm; no stale entry is
borrowed. Protected return/fault/native-stop/lifetime tests pass.

ONE fresh default browser run used the already pinned 200 originals from the
31,214,964-byte ZIP (SHA1 5d847447cf84041d35c849757fa2e9ee30b086eb), with
original DLLs and registry/manifest intact. Compiled module SHA256:
dd15bf6e3f8b6328ab6baecee626fde556c7446bcb493cb92e0c172575bb5d21.
The ordinary menu appeared; one Play Demo click reached the FIRST TID2 boundary
at 12:51:05.223Z and stopped promptly. Its single first reply ran 6 blocks:

- ThreadManager TID2, real guest TID3, endpoint/incarnation 3, slot 2;
  entry 0x005DFE20; actual consumer plain RET (site 2) at 0x005DFF9E.
- Actual target 0, preESP 0x7E2EFFF8, postESP 0x7E2EFFFC (four-byte pop).
- EAX=FFFFFFFF, yield=0, trap=null, certifiedReturn=false, returnedDWORD=null;
  existing reason remains unexpected-eip=0. Prior block EIP 0x005DFF8E was
  NOT used to attribute the consuming instruction.

Thus this occurrence is an actual plain RET consuming the host-seeded zero
return slot, not the previously indistinguishable adjusted-ESP NULL jump.
This does not prove that accepting a cdecl ThreadProc return is correct Windows
behavior. The next semantic decision needs a real Windows VM reference for
this ThreadProc entry's plain-return ABI/cleanup and exit-DWORD behavior;
no blanket NULL-return acceptance or thread-contract repair is justified yet.
No walk, combat, second original, candidate game replay or retry followed.

The initial slot-3 admission failed before the browser script executed (empty
log/no runtime directory); the one original then took free slot 1. Its terminal
watcher stopped on the unexpected exit. Later teardown importScripts errors
are retained separately in the event sequence; the convenience last-failure
file was overwritten by a teardown error and is not the first-cause record.
Browser exit 0/both EOF, server closed, temporary profile removed, host memory
released and native leaked=false are recorded. All 200 originals, manifest
and DLL pins match after the run. Defaults remain Workers, clock, 512 MiB,
input and registered reservedPageFaults. No configuration/EULA write outside
run-only VFS, external box or deployment. The earlier successful walk and all
frozen rejected actions remain untouched.

Evidence: scratch/runs/trespasser-terminal-transfer-provenance-runtime-fix-20261212T4080/
(source/media pins, same-fixture RED/GREEN observations, protected checks,
original menu and terminal wire event, native receipts, publication and closure).

All fifteen secondary owner slots (real TIDs 2..16) additionally pass on
both cooperative and actual Worker backends; real TID1 has scalar coverage.
