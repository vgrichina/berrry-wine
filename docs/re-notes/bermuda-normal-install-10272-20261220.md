# Bermuda original ordinary installer — 2026-12-20

Worker `BERMUDA-10272`, started 03:21:50 UTC, bounded to 04:01:50 UTC.
Guest binary/API/input inspection serves Windows 98 emulator compatibility
only. No Wine, manual guest disassembly, guest patches or real-user capture.

The [10228 recovery](bermuda-original-demo-10228-20261220.md) and
[10244 launch preparation](bermuda-installer-gameplay-10244-20261220.md) now
have sufficient actual headroom. Fresh verification in place passed all 264
file types, lengths, CRC32s and SHA-256s, plus all 21 directories and a fresh
standard `unzip -t`. Retained ZIP: 13,706,765 bytes, SHA-256
`13ea47f92e2cea02c8d90ffe62ae1906bac30b4332c12c3b63edb8056bd9130d`.
No download, extraction, duplicate staging or media mutation. There is no
readme/license member. Installer terms never became visible; no manual guest
disassembly was undertaken before that boundary.

Four separately admitted, supervised ordinary `INSTALL.EXE` scopes used the
complete original tree, guest path `c:\joydemos\bermuda\install.exe`, full VFS,
child-process support, default clock/rendering and no seeded settings, saves,
registry or direct payload launch. Ports 20272–20275 were fresh; every failed
control scope was marked UNKNOWN and never contacted again. Maintained
`tools/native-supervise.cjs` provided finite deadlines, process-group cleanup,
output bound and the unchanged 1,504,194,304-byte disk floor. All three emulator
slots and the build lock were held through each launch. Every fresh admission
passed the original 1,537,133,228-byte installation/output requirement and
2,621,440-KiB available RAM requirement. Minimum sampled runtime free space was
1,553,506,304 bytes. No capacity polling, threshold waiver, reserve change,
foreign cleanup, tmpfs, workers or boxes.

## Demonstrated faults and repairs

1. Baseline `be682cda…` fails at batch 0, after InitTask/InitApp/GetWinFlags,
   dereferencing unmapped selector 0641. Selected API and host traces localize
   this to the loader copying NE ITERATED data as literal bytes. Original
   DGROUP segment 9 has flag 8: 2,718 encoded bytes expand to 2,844 bytes across
   55 records. Raw data at offset A90 contains selector-looking compressed
   bytes; the expanded value there is zero. The loader now validates and
   expands WORD-repeat/WORD-length/literal records for both task and DLL loads,
   preserves relocation-table placement after the encoded extent, relocates
   using expanded offsets, grows allocation to expanded data and rejects
   malformed or over-64-KiB expansion before publishing allocations. The
   [Microsoft NE format description](https://msarchive.pcjs.org/mspl13/msdos/encyclopedia/appendix-k/)
   specifies this representation. No guest change.
2. The repaired loader reaches batch 40, then fails on unimplemented
   `GDI.470 GetCurrentPositionEx`. The Win16 bridge now queries the existing DC
   implementation and writes the two signed WORDs of POINT16, returning the
   real BOOL and consuming six argument bytes. It retains existing logical
   coordinate behavior and invalid/deleted-handle/null-output failure behavior.
   See the [public API contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getcurrentpositionex).
3. The final ordinary installer passes both faults and reaches batch 62, then
   fails on **unimplemented `USER.225 EnumTaskWindows`**. This remains the next
   demonstrated blocker. At batch 60, CENTURY Setup Utility windows were hidden
   or zero-sized and the selected screenshot was only a blank teal desktop.
   No usable setup dialog, terms, installed game, player/world consequence or
   natural guest Quit was reached. Window creation is not gameplay.

All four native receipts record exit **1**, no supervisor termination and
`leaked:false`; all roots, tracked children and supervisors are absent. No
host Quit was sent. Native failure/cleanup is not natural guest Quit.

## Validation and recovery

Final full Node v24.18.1 build passed with
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`.
Canonical normal module: 2,938,410 bytes, SHA-256
`358c1674143cec8de5155fbf3f7512fd3f7854b37792454fb779bb03c39c66c8`;
all 163 compiler inputs matched at final launch. No custom compilation or
module copy. The first build attempt correctly failed the callback-ownership
gate; the committed review records unchanged synchronous loader ownership.

Authored public-NE regression tests demonstrate RED on the missing behaviors
and GREEN with both normal and compatibility modules. Iterated tests cover
task/DLL expansion, relocations beyond encoded data, BSS, zero repeats, minimum
allocation growth, 64-KiB expansion and malformed records. GDI tests cover real
DC state, signed coordinates, exact four-byte output/canaries, null output,
invalid/deleted handles and Win16 register/stack preservation. Both new
`test-*.js` tests are discovered in the unit tier. Final focused checks also
passed additive-far relocation, all 2,945 NE-loader checks and Castle's GDI160
SetMetaFileBits neighbor. Initial fixture mistakes (task instance header overlap
and LineTo on a bitmap-less memory DC) were corrected; original failed logs
remain, alongside corrected RED/GREEN evidence.

Evidence is `scratch/runs/bermuda-normal-install-10272-20261220/`: verification,
four admissions/receipts/control logs, selected API traces, relocation metadata,
`installer-final/setup60.png`, full build/focused logs, own patches and closure.
Initial Git is `89c5ea99401f37df427d39ef300ed9cd50ffd909`; relevant foreign tracked
diff was preserved byte-for-byte (SHA-256
`740137b3e2e8f77f2c02bf44735dc00c6c07fddadcb80f71d81e350027a364dd`).
Git archives the source changes and tests; rebuild the committed source with
the retained foreign diff and the ordinary build command rather than retaining
duplicate source/module snapshots. Original media recovery remains the 10228
ZIP and manifest, with protected 10264 archives/maps/helpers unchanged.
`result.json` is written last after publication, Telegram and release. Overall
route outcome remains failed at USER225 despite both repaired blockers passing.
Box ID/state/expiry/stop receipt are all null.
