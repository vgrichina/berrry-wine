# LaserAge SFX header dialog: default-stack/local-heap repair (9544, 2026-12-19)

Resolved the demonstrated cause of the original WinZip Self-Extractor's header-error path. The original now advances through header decompression and stops at the next explicit unsupported API, **KEYBOARD.135 OemToAnsiBuff**, batch 414. No installer UI, installation or gameplay is claimed.

Prior work: [9520 DOS LFN open-existing](laserage-installer-cause-9520-20261219.md). Its final runtime remains **UNKNOWN: launcher 143, no receipt**. That scope was never contacted or reused. This task used two fresh ordinary scopes and the original media in place.

## Self-file bytes and causal path

Original: `scratch/runs/coordinator-laserage-intake-20261219T0241Z/LASERA~1.EXE`, 3,980,087 bytes, SHA-256 `554a85234fde1b9a27c312aeebbd2d6b19e06bb62884912af2598f140b210f2a`. Guest file inspection and disassembly serve Windows 98 emulator compatibility only. No Wine reference, security or cryptanalytic objective, guest patch, asset substitution, fabricated handle or header-check bypass was used.

Read the retained actual 9520 traces and DOS/VFS source before changing code. The sequence is AX=716Ch/BX=0040h/DX=0001h, DS:SI self pathname, returned DOS handle 5; AX=4200h/BX=5/CX:DX=0, returned DX:AX=0; then AH=3Fh/BX=5/CX=5366h with DS:DX pointing at the locked global buffer, returned AX=5366h. The DOS seek wrapper takes AL from the zero origin argument and delegates to the real VFS cursor.

A read-only host observer in the fresh baseline and fixed scopes confirms actual open handle `70000001h`, position 0, requested/returned 21,350 bytes, and position 21,350 afterward. Every delivered guest byte matches original file offsets 0..21,349. Both hashes are `f476a907b95c07e625f1b33a5f764cf7d4df8eefc591dd1b924842a42836ae0c`; the first 16 bytes are `4d5a01010100010005000000ffff0000`. The earlier apparent log ordering is not evidence of a separate loader read: the observer records open followed by read, while Win16 trace messages flush separately.

At segment-1 offsets 22A0h..239Fh the guest reads the header region, searches for its marker, computes and compares its checksum, then unlocks/frees the buffer. Those calls return in the actual trace. The later code at 23C4h requests `LocalAlloc(0040h, 0D6Ah)`; AX=0 branches at 23D5h into the same error routine. Thus this displayed header error is caused by allocation failure after the earlier header checks, rather than a demonstrated DOS read mismatch.

## Compatibility repair

The original NE declares static DGROUP allocation 0A80h, stack 3A00h, initial heap 2000h and initial SP=0. Previously the emulator placed the initial heap below the stack. A large allocation skipped to the segment end, stranding the earlier heap capacity. The five requests 8008h, 0814h, 0814h, 0651h and 0D6Ah fit with the declared stack and static data inside 64 KB, but the fifth returned zero.

For a nonzero loader-selected shared stack whose bounds fit, place the downward-growing stack below the local heap. Permit LocalAlloc to grow DGROUP upward when the instance stack-bottom bound is below the heap base. Explicit SS:SP, separate-stack and overflowing layouts retain their previous placement. DOS open/read/seek code and its raw-byte behavior are unchanged.

This ordering follows the historical Microsoft description of DGROUP and its local heap after static data and stack: [Microsoft Systems Journal, volume 6, default-data-segment and subsegment sections](https://www.pcjs.org/documents/books/mspl13/msj/msj6/). No native Windows behavior is inferred from Wine.

## Tests and original progress

`test/test-win16-default-stack-heap.js` is an authored NE using public KERNEL.5 calls, with the same declared capacities and request sizes. RED reproduces the original offsets 6562h, E56Ch, ED82h, F598h, then zero. GREEN checks five real allocations, all zeroed payload bytes, non-overlap, balanced Pascal frames, shared DS/SS and the complete instance stack bounds. The new test is discovered in the unit tier.

The focused regression, 28-call LFN test and DOS seek test pass on both normal and compatibility modules. DOS filesystem, directory/attribute, boot-drive, LocalHandle and real-fixture NE loader neighbors pass. Four additional run-dependent authored DOS3Call sequences use real VFS handles and verify open/seek/read/cursor/next-read/close, byte equality, raw RTF, SP/registers/CF and no active handle leaks on both modules. Tracked tests do not read retained runs.

Required final `flock /tmp/wine-build.lock bash tools/build.sh` passes with Node 24.18.1, all gates and budgets unchanged. The callback review anchors only the modified task-setup producer; five union-gate source anchors shift by seven lines without changing metafile semantics. All 163 compiler inputs match the recorded Git base plus owned files; 27 foreign-path hashes, including HyperBall 9536's note, are unchanged.

Final normal module SHA-256: `6f05972ffc5edb4c8191cf6cf77880e23d7d4e70736db785abeff1ad6f16d811`; compatibility: `e366fa7ec457d4907ab493621d2b9a1fcb495b10736a58e11d466eb84a6ad2be`. Tested base is `e04d1d93717ba7512932bc633003d48a6cda43ea` plus owned changes; its runtime code matches published 966e10185 before this repair.

The fresh baseline reaches the dialog and closes at the ordinary 20-million-batch limit, native exit 0, both streams drained, no leaks. A requested `1000:quit` was not a supported scheduled action and was parsed as a NaN message; it did not stop that run. This mistake is retained explicitly. The fixed fresh scope uses the documented `1000:stop` harness bound plus the same max-batches=20000000/max-seconds=600 and native 610/630-second deadlines. It traps earlier at batch 414, native exit 1, both streams drained, no leaks. The formerly failing allocation now returns DBEEh; decompression performs further real allocations/frees before OemToAnsiBuff. No screenshot was produced. Both scopes are closed, all tracked processes and supervisor receivers are absent, and no stale endpoint is used.

Evidence is `scratch/runs/laserage-header-read-9544-20261219/`: exact commands, traces, byte comparisons, authored checks, RED/GREEN results, locked build receipts, source audits, relevant patch and publication receipts. `result.json` is written last. Recover modules by rebuilding the recorded Git commit with Node 24.18.1; no module or media copies were made. Disk remained above 1.5 GB; build/original execution waited until each complete operation fit. No cleanup, filesystem setting, resource queue, worker, deployment or remote box was created. Box ID/state/expiry/stop receipt are all null.
