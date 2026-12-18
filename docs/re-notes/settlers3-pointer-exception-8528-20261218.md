# Settlers III pointer exception and consuming transfer, 8528

2026-12-18. **Concrete tested next blocker; no emulator repair.** One corrected original baseline captures both mapped CHResult pointees, CatchableTypes/PMDs, the second throwing CALL and the final consuming CALL/JMP into an `MZ` header. The bad import value's producer and the header's module identity remain unknown. Gameplay, an owned action and normal Quit remain UNREADY. The second allowed original is unused, reserved for a proved, tested repair.

Evidence: `scratch/runs/settlers3-pointer-exception-8528-20261218/`; `result.json` is written last. This is Windows 98 emulator compatibility engineering: guest disassembly and installer input identify required emulator behavior. The [8496 failed capture](settlers3-zero-transfer-8496-20261218.md), [8472 address16 POP repair](settlers3-addr16-pop-8472-20261218.md), [8440 import-identity repair](settlers3-copy-source-8440-20261218.md) and their earlier unknowns are preserved. No production source, guest bytes, exception/return, allocator capacity, foreign WIP/review, donor, recovery map or deployment was changed. No Wine, subworker or external box was used.

## Corrected observation and controls

The run-local observer arms/rearms the existing native instruction observer **at unconditional `cxx_throw`**, with the unchanged 250,000-step bound. It keeps a bounded API ring while instruction tracing is off and reads each guest byte only after checking its current translation, including sparse pointees. It preserves the original imports' arguments, receiver and return. The main-process and actual Node Worker controls pass installation before instance assignment, mapped sparse pointer `0x08806420`, CatchableType/PMD capture, unchanged guest object bytes, cap exhaustion at step 250,001, subsequent throw rearm, API history while disarmed, and an actual CALL into a zero target after rearm. This is diagnostic machinery, not a production change or a public baselineFAIL/fixedPASS repair pair.

The original records have zero steps at the first throw, 16,908 at the second, and 12,498 after rearm at the terminal trap. Neither original postthrow scope exhausts the cap. `baseline/guest-worker-trace.js` contains the exact tested observer. All 260 HTTP responses across 116 paths match pinned Git, the retained module/map or that declared observer; there is no fallback to foreign host code.

Canonical build under `flock /tmp/wine-build.lock bash tools/build.sh` passes, compiler RSS 306.1 MB. Module/facts/map are retained under the same lock. All 162 compiler inputs match Git `a582bd04016adf6e2995cff9c067aa5397db1fbf`; module SHA-256 `1873fe975bc513d47035086b1814e0681d67a0c3ef41de7b6f8eb5a5902aef7b`, map SHA-256 `2fb85bf97f356ecf817b7c3e691f8c33ac647ae43dcdcf5092944e19a9715ddd`. Source manifests verify 32,555 reads across 6,986 paths against Git, excluding foreign WIP/reviews. All 16 focused decoder/stack/SMC/VirtualFree/decommit/SEH/KERNEL32-import regressions pass. Later peer commits are not relabeled as the original's tested build.

## Actual pointer-exception data

Endpoint 5, TID 1 retains the RaiseException information words: magic `0x19930520`, object-variable address `0x074ff3c4`, ThrowInfo `0x00629140`. The pointer variable contains `0x08806420`, then `0x088069b0`. Both pointees are now captured through checked mappings with raw/fetch agreement.

The first CatchableType at `0x00629100` has properties 5, type `.PAVCHResult@Win32@@`, size 4, PMD `{mdisp:0,pdisp:-1,vdisp:0}`, copy function 0. The remaining captured pointer types are CRunTimeError, CException, CObject, CTrace and void; their individual PMDs are retained, including CTrace's virtual-base adjustment. These are pointer exceptions, not inline CHResult instances at the object-variable address.

Both pointed-to objects start with words `0x005ffcc4`, `0x005ffcd0`, `0x6c425c00`, followed by their mapped message pointer, 57, 63 and **`0x80070002` at pointee offset `0x18`**. Both message pointers yield `error check, file D:\Siedler3\Win32\Registry.cpp, line 74`. The bounded pointee spans also contain `The system cannot find the file specified.` The word and message strongly indicate FILE_NOT_FOUND; a constructor/member-store capture proving the precise HRESULT field layout is still absent. The zero DWORD beside the pointer variable remains **not** a proved HRESULT.

For the second throw, the live ring proves CALL **`0x5af75b`, bytes `e8 70 6e 01 00`, to `0x5c65d0`**, then the `_CxxThrowException` wrapper's CALL through RaiseException at `0x5c6609` and the native export JMP at `0x7c9b3c`. The callback EIP `0x07500b38` is not the throwing game caller. The first throw has matching candidate stack/code, but no prethrow instruction correlation. The guest continues through registry, COM and DirectInput startup after the throws; the final transfer below is not a sampled SEH landing.

## Final consuming transfer and mapping limits

`baseline/causal-5-6.json` contains the actual consecutive terminal ring:

| Address | Captured instruction/effect |
| --- | --- |
| `0x56bf3f` | `e8 64 cd 06 00`: CALL `0x5d8ca8`; pushes return `0x56bf44` |
| `0x5d8ca8` | `ff 25 44 80 5f 00`: JMP DWORD PTR `[0x5f8044]` |
| `0x7da3e4` | Bytes `4d 5a 00...`: DEC EBP |
| `0x7da3e5` | POP EDX consumes the CALL return `0x56bf44` |
| `0x7da3e6` | Zero bytes; existing mapped-EAX `$th_zero_entry` trap |

Thus the immediate consumer and origin of the late EBP/ESP skew are captured. IAT bytes at `0x5f8044` and their writer were not separately sampled; the observed JMP landing establishes its consumed destination, not its producer. The caller/three-argument ABI resembles DirectSoundCreate, but **the import name and module identity are unproved**. `MZ` is observed, not a validated full PE header at that landing. No stale endpoint is read to fill those gaps.

The actual current KERNEL32 cell reports base `0x7b9004`; its checked PE header reports SizeOfImage 98,304 (`0x18000`), ending `0x7d1004`. Both the new landing and old target `0x7da5e6` are **outside** that extent. In particular, `0x7da5e6 - 0x7b9004 = 0x215e2 = 136674`, larger than 98,304. This corrects the task's initial inside-padding hypothesis, also corrected by the coordinator on the board. The ordinary DLL table still has zero rows; static-system module cells were not captured. Neither a KERNEL32 overlap defect nor another module's exact ownership/allocation lifetime is established.

Eight authored controls reproduce the captured CALL/JMP/MZ/zero sequence across uop/block settings and cold/cached paths, with the original's native instruction observer active. An ordinary authored RET target returns correctly. A preliminary control without native observation reaches a later zero block: the native observer changes instruction boundaries. Consequently this run's `0x7da3e6` is not falsely called a fresh reproduction of the old exact `0x7da5e6` PC, nor is the PC difference called a repair. The control explicitly supplies its own IAT value; it does not prove the original writer, import identity or a decoder defect. No speculative remapping, exception suppression, synthetic export change or second diagnostic original is justified.

## Original route, closure and recovery

One original scope, `baseline/`, runs 22:03:04–22:04:02 UTC: original SETUP → DirectX notice OK → Welcome → unchanged default `C:\BlueByte\Settlers3Demo\` destination → original FileConverter and s3Demo. Chrome is explicitly `/opt/google/chrome/chrome`, with normal Auto/Threads/clocks/app-default quality. All three existing emulator locks are held in ascending order. Browser admission is 2,029,424,640 bytes disk and 5,296,724 KiB available RAM; native minimum disk is 1,901,129,728 bytes, above the unchanged 1.75 GB guard. There is no guard trigger, deadline expiry or SIGTERM.

Native exit 1/no leaks, Chrome exit 0/both EOFs, profile removed and all 29 recorded runtime/supervisor/watchdog PIDs independently absent. Per-host guest retirement/memory-release receipts remain unavailable on the fatal path; closure is not normal Quit. No failed endpoint was contacted again. All 81 originals (57,854,015 bytes) and retained ZIP remain unchanged; ZIP SHA-256 `f7a2c2cc25d81cf712e628597114afebf4e3a988d4f5b8d89cd6cb17bbd4f3f4`.

Recover with the pinned Git source view, retained module/map/facts and run-local scripts; `source-assets.json` names the existing original files. No media or source-tree copy was created. Harness corrections are recorded in `harness-history.json`, including matching the native observer in the authored transfer control. [Performance preparation](../perf/recipes/settlers3_demo/pointer-exception-8528/README.md) is honest UNREADY: zero runnable entries, one preparation, no WASNAP/WARP or performance claim. External box ID/state/expiry/stop receipt are all null. The worker publishes only this note/preparation, seals evidence last, releases ownership and stops.
