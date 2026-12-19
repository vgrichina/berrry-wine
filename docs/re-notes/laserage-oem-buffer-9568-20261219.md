# LaserAge: Win16 OemToAnsiBuff repair (9568, 2026-12-19)

Implemented **KEYBOARD.135 OemToAnsiBuff**. The unchanged original LaserAge SFX now returns from its actual in-place 3,080-byte conversion and advances from batch 414 to batch 422. The next genuine blocker is **KERNEL.102 DOS3Call, AX=71A0h (LFN volume information)**. No installer UI, installed files or gameplay is claimed.

Predecessor: [9544 header/local-heap repair](laserage-header-read-9544-20261219.md), published `95a30ce068a1c11bfcf476be7fce5b1567aeabd4`. The older 9520 final UNKNOWN/143 scope remains closed and unchanged. This task ran one fresh ordinary original scope and never contacted its endpoint after failure.

## API contract and implementation

This work implements only an emulated Windows 98 guest API for game compatibility. No real-system input, security objective, Wine reference, guest patch or bypass was used.

The Win16 API takes source and destination far pointers followed by a WORD count, with Pascal callee cleanup of ten argument bytes plus the four-byte far return. It is a void function. All counted bytes are translated, including embedded NULs, without adding a terminator. Identical source/destination pointers are supported. A zero WORD count denotes **65,536 bytes**, rather than a zero-byte operation.

Primary references: Microsoft's [Windows 3.0 Programmer's Reference, OemToAnsiBuff, printed page 4-317](https://www.bitsavers.org/pdf/microsoft/windows_3.0/Windows_Programmers_Reference_1990.pdf#page=486) documents the zero-count convention and void result. Microsoft's [DDK Adaptation Guide, section 8.10, OemToAnsiBuff](https://www.pcjs.org/documents/books/mspl13/win/w3ddkadp/#810-function-reference) documents fixed-length arrays containing NULs, in-place operation and an undefined return value.

The added ordinal branch translates selectors/offsets with `win16_far_to_guest`, then reuses `char_translate_buffer` and the existing complete `CP437_TO_CP1252` table. This preserves the established en-US runtime mapping, including `?` for unrepresentable bytes. It neither creates a separate conversion table nor substitutes an identity copy. KEYBOARD.5/.6 and Win32 conversion implementations are unchanged. KEYBOARD.134 and other unsupported ordinals retain fail-fast behavior.

## Causal and neighboring tests

`test/test-win16-oem-buffer.js` builds an authored NE with actual ordinal-import relocations and x86 FAR calls. RED on the published predecessor traps at the first KEYBOARD.135 call before the authored continuation. GREEN on both newly built normal and compatibility modules checks ASCII, high bytes, default mapping, embedded NULs, exact short counts with surrounding guards, in-place conversion and separate source/destination selectors. Two real public GlobalAlloc calls provide distinct 64KB segments for the zero-count test; all 65,536 output bytes and unchanged source bytes, including the final byte, are verified. No test-only handler exports or retained run inputs are needed.

The test also checks preserved BX/CX/DX/BP/SI/DI, DS/ES/SS/CS, arithmetic flags/DF and balanced Pascal SP, plus existing .5/.6 behavior and unsupported .134 trapping. The new `.js` test is discovered in the unit tier. Initial test-authoring runs exposed and corrected the fixture's module-name overlap and leading-guard initialization; their failed logs are retained, and the final authored fixture has both RED and GREEN evidence.

Ten final executions pass: this regression, LFN open-existing, default-stack/local-heap and DOS seek on both modules, plus the Win32 OEM conversion neighbor and real-fixture NE loader test (2,945 checks). Required locked full build passes with all gates and budgets unchanged. No union/callback review changes were needed. Build reads use the established Git-pinned source-view helper against 95a30 plus owned source, preserving all foreign WIP, including Rival Ball's active window-handler change.

Normal module SHA-256: `7e99aed5771586170ff953829ed9ff31f6e8d0fe99e3465ff061aef0b3efaac1`; compatibility: `5601b7d5ac98f5140ac51f2eb7449576373e7223b0ac873bb05f88ea40f63b5f`. Recover by rebuilding this note's published commit with Node 24.18.1; compiler facts, exact owned patch and receipts are retained in the run.

## Original execution and next blocker

Used only `scratch/runs/coordinator-laserage-intake-20261219T0241Z/LASERA~1.EXE`, in place, 3,980,087 bytes, SHA-256 `554a85234fde1b9a27c312aeebbd2d6b19e06bb62884912af2598f140b210f2a`. No package reinstallation, media copy, download or asset mutation occurred.

`--save-vfs` and registry export were armed before launching the original, with `--max-batches=20000000 --max-seconds=600`, native deadlines 610/630 seconds and two weighted emulator locks (2+3). The full 24MiB run reserve fit above the 1.5GB floor. The run held the canonical build read lock and used the newly built module, never the older module as current.

Trace shows KEYBOARD.135 with count `0C08h`, source and destination `001F:DBEE`, returning to guest `0010241Ch`, SP `0012434Ah`, total frame popped 14 bytes. The guest continues through DOS file seek/read, icon/cursor loading and class registration. At batch 422 it reaches the existing unimplemented-DOS trap: AX=`71A0h`, BX=`0081h`, CX=`0010h`, DX=`4330h`, DS=`001Fh`, guest root string `C:\` on the stack. The diagnostic emits `CA16D05F, 71h, 001008BFh`; no support was added for that next API.

The fresh scope ends native exit 1, both streams drained, no leaks, no disk guard trigger; all tracked target/receiver/watcher processes are absent. No screenshot or VFS export was produced before the trap. The failed runtime is permanently closed; control port 19568 is not reused or contacted.

Evidence: `scratch/runs/win16-oem-buffer-api-9568-20261219/`, with `result.json` written last. Disk remained above 1.5GB (full-build minimum 1,535,238,144 bytes; original minimum 1,535,033,344 bytes). No cleanup, filesystem setting, resource queue, worker, deployment or remote box was created. Box ID/state/expiry/stop receipt are all null.
