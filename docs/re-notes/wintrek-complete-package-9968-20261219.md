# Original WinTrek 1.00: complete package verified; next MDI API blocker

Run: `scratch/runs/wintrek-complete-package-9968-20261219/`.
The original game is **not yet playable**: a first API fix advances startup,
then Win16 `USER.445 DefFrameProc` traps before a new game. Ordinary player
action, persistent game consequence and guest Quit remain unverified.

## Package and rights

This task supersedes the acquisition restriction in the
[9952 note](wintrek-original-gameplay-9952-20261219.md): the combined 1 MiB cap
was removed explicitly. The known ZIP was fetched once, without Range or
retry, from <https://win16.page/dl/games/wintrek/wintrek.zip> (HTTP 200,
594727 bytes). SHA-256:
`901aeb1822d0000171207ee1e8b7540d3952dd344141907f3cb4bcf32631171b`.
SHA-1: `a45a7f924a309bfecd8b93cc7ae489b96ed110f8`.

The full central directory has five unencrypted members, totaling **916725
uncompressed bytes**. `unzip -t` verified every member's CRC before extraction.
The included README.WRI was inspected through the ZIP before extracting or
executing the package. It identifies **WinTrek Version 1.00**, names Joseph
Jaworski for registration, and identifies exactly these five required files:

| Original member | Bytes | SHA-256 |
| --- | ---: | --- |
| WINTREK.EXE | 144144 | f937c721c431c2ac333381424d195e127a1205eb4211bd22899b4f9101d17616 |
| WINTREK1.DLL | 242112 | 6c2647235b6bd2c163b9b0183f49e1e2c2d35624564e9c6c3967c7cfb77d931b |
| WINTREK2.DLL | 519136 | 5d308d7fc48bc7cd9e61da2888b5a5befad7e7c246172a48067e7f64a4edd382 |
| WINTREK.HLP | 7109 | 393bee56b8c9c7bb39f85c427a1c01ed65ff283aa16cd012fe39b4d230d67ff0 |
| README.WRI | 4224 | c138f8946657cea0a4830ac8df4c0950da91d864860dee7546ad63fbd16fe084 |

The README explicitly permits evaluation distribution when all five files
accompany it. Shareware registration buys a printed manual and newer diskette;
this is not freeware or a registered retail substitute. The author-page 404
from 9952 was not retried. Package evidence now supports this ZIP's identity
and evaluation conditions independently of the distributor's assertions.
The later six-file manual inventory does not apply to this five-file release.

The complete original ZIP remains in the run; all five unchanged files are in
`test/binaries/candidates/wintrek-original-100/`. The candidate manifest entry
`wintrek-original-100` declares that package and the complete VFS inclusion.
No app/desktop registration or public deployment was added.

## First proven gap and tested fix

The published baseline was main `e05d6dbc66556468daca5674ef50fda585a7df2a`,
normal module SHA-256
`446dbee5c0e2f45a14aad7baf0b9563fda88f4c2d33cd624b43d6d3bc6a8472c`.
All 163 compiler inputs matched that commit before this change. Seven foreign
WAT edits were preserved; the build/test source reader obtains published
bytes from Git in memory and overlays only the owned change. No source tree
snapshot, checkout, worktree or foreign-file restoration was used.

A native CLI run using all five files crashed at batch 0, reporting module
13 ordinal 80. The original NE relocation at segment 2:08DA identifies this
as `TOOLHELP.80 TimerCount`; the caller builds a 12-byte TIMERINFO and reads
its elapsed DWORD at +4. The retained 16-bit disassembly establishes this;
the CLI's generic 32-bit crash disassembly alone does not.

The handler fills the two elapsed-millisecond DWORDs from one existing guest
clock sample, preserves dwSize and surrounding bytes, returns BOOL in AX,
and pops the far pointer and return frame. This emulator models one active
VM, so elapsed and active-VM clocks coincide. It does not read host-user
input or introduce a wall-clock dependency. The contract is described by the
[Microsoft Windows 3.1 SDK Tool Helper chapter](https://bitsavers.trailing-edge.com/pdf/microsoft/windows_3.1/Microsoft_Windows_3.1_SDK_1992/PC28915-0492_Programmers_Reference_Volume_1_199204.pdf#page=294)
and [Microsoft KB Q81592](https://jeffpar.github.io/kbarchive/kb/081/Q81592/).

`test/test-win16-toolhelp-timercount.js` uses an authored NE imported far call,
not retained run files. It traps on the baseline and passes 15 cases on each
new normal/compat module, covering zero/high/wrapped clocks, structure sizes,
output guards, preserved registers and Pascal stack balance. It is discovered
in the unit tier. Four neighboring short-path/filesystem runs pass across
normal/compat, and the existing atoms/ToolHelp test passes. The locked full
build passes after shifting five existing union-gate attribution line anchors
by 20; the first build's stale-anchor failure is retained, not hidden.

Tested normal module SHA-256:
`479d5212bf51ba9308fbe1d9b9e449f3c895bbaa32cb2650766a8111a824e734`.
Tested compat module SHA-256:
`f6d4990189779e3d7ec46d17b4cd7aa6984516bf2dc7a627d23f7a5bd8b2b333`.

## Fresh original result and scope closure

A separately authorized fresh native run with the new module got past
TimerCount, created SText and WinTrek windows, and trapped at batch 1 in
`USER.445 DefFrameProc`, return segment 1:0750. The original segment 1:074B
relocation confirms that import. This MDI frame API is the next concrete
blocker; no second API implementation is attempted in this task.
Both failed native scopes exited 1, signal null, leaked false, and are closed.
No stale endpoint was contacted. No screenshot is offered as gameplay proof.
The first launch-helper attempt had a relative require-path error before
spawning a guest; it was corrected before the first native scope began.

Native recipes are retained as `native.cjs` and `native-green.cjs`; commands,
controls, gzip logs and native-supervise receipts are in the run. Both used
`--vfs-include=* --no-build --no-close --quiet-api --quiet-blocks
--control-stdin --frozen --tick-ms-per-batch=5 --max-seconds=300
--max-batches=10000`, then requested 150 steps. The first run used working-tree
host JS with the published module; the second used the Git-pinned host reader
and the new module. Neither reached gameplay.

## Publication capacity and recovery

The final publication preflight measured **1502683136 free bytes** on /home,
leaving 2683136 bytes above the 1.5 GB floor. The 3043891-byte Git index rounds
to 3047424 allocated bytes; the two temporary indexes used by the required
explicit-path commit need 6094848 bytes before other writes. The shortfall
is **3411712 bytes**, before log/object/pull overhead. This is an advance
capacity bound, not an observed out-of-space failure. No staging, commit,
pull or push was attempted, and no cleanup, settings change or capacity
poll/retry was requested. The tested code, candidate entry and this note are
**uncommitted WIP**, not published support.

The run retains exact owned tracked diffs and new-file patches. Reproduce
from the recorded Git commit plus those patches using `source-view.cjs`
(the pinned base is in handoff.json), then the locked full build via build.cjs.
Compare the recorded module hashes and compiler inputs; the canonical modules
are not duplicated. Recover the complete five-member fixture from the retained
original ZIP and compare package-inventory.json. Do not fetch a partial closure.

All guest input/API/disassembly work here is solely Win98 emulator
compatibility; no Wine reference, security research or real-user capture was
used. Foreign WIP, Rival notes, exports, 8UT proof, holds, donors and recovery
maps/helpers were preserved. No worker or test box was created; box ID, state,
expiry and stop receipt are null. Result metadata is written last.
