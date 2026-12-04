# DirectInput GetObjectInfoA shared output, 2026-12-04

Run: `20261204-refill-1212-di-objectinfo-shared` in ignored `scratch/runs/`.
Windows 98 emulator game/API compatibility; keyboard input here is emulated
guest state. This fixture never acquires, polls, injects or captures input.

The defect reproduced through public compiled x86 calls. After public
`DirectInputCreateA`, `CreateDevice(GUID_SysKeyboard)` and `SetDataFormat` with
an authored standard keyboard format, `GetObjectInfoA` (vtable slot 14) returns
DI_OK to a linear output but throws `ESHAREDHEAP_LINEAR_ACCESS` to a real
`HeapCreate(HEAP_SHARED)` / `HeapAlloc` output. COM, heap, DLL and guest cleanup
passed in both failing scopes. The immutable committed-WAT baseline reproduced
the same failure, independently of neighboring source edits.

The narrow repair in `handle_IDirectInputDevice_GetObjectInfo` gathers the
caller-sized output with `guest_span_in`, passes its guest alias to the existing
formatter, and scatters/releases with `guest_span_writeback` on success. No
formatter, lookup, acquisition or adjacent handler was changed by this task.
The existing formatter performs contiguous stores and cannot directly consume
authority-backed shared addresses.

`test/test-directinput-device.js` already checks keyboard/mouse object lookup
through private handler exports. It does not cover public compiled x86 calls
or real shared allocations. The new `test/test-di-objectinfo-shared-output.js`
adds exactly one configured-keyboard case, queried once to each output class.
It initializes the 316-byte ANSI structure and requests standard DIK_A offset
`0x1e` with DIPH_BYOFFSET. Size and offset have independent literal assertions;
GUID, type, flags, name and other bytes are compared only for agreement.

Contract sources: Microsoft's [GetObjectInfo documentation](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee417906(v=vs.85)),
[object instance structure](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee416612(v=vs.85)),
[keyboard offsets](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee418641(v=vs.85)),
and [SDK header](https://raw.githubusercontent.com/microsoft/win32metadata/main/generation/WinSDK/RecompiledIdlHeaders/um/dinput.h).
The authored format preserves the standard 256-byte layout. The ANSI SDK
structure's fixed fields sum to 316 bytes on x86; DIK_A is `0x1e` in the header.

Validation:

- Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed before and
  after repair. The candidate module matches its retained compiler facts, and
  all 152 candidate source-input hashes matched the working tree at verification.
- Canonical and compatibility modules each pass two queries in 30 public x86
  calls, including cleanup. Entire 364-byte active/inactive allocations,
  unrelated 73-byte shared allocation, GUID, format, 4128-byte object array,
  factory outputs, 4096-byte stack and 128-byte code allocation are guarded.
  Stdcall cleanup and EBX/EBP/ESI/EDI preservation pass; span usage remains zero.
- Committed WAT plus only this handler repair passes. The same module also
  passes with modified host modules replaced in memory by committed versions
  from the same base (`468faf90c472ab2890fd34338e2efe2417bdb5c8`).
- The affected original `test/test-directinput-device.js` passes using its
  retained compiled render artifact. No game, browser or timed route was run.

Limits and retained failures: the first mixed-tree baseline's post-build source
diff does not recover its compiled DirectInput fragment hash because neighboring
WIP changed during capture. Its exact module/facts are retained, but its source
diff is not claimed exact. The later immutable committed baseline avoids that
ambiguity; the candidate's captured relevant diff recovers its compiler input
exactly. Initial original-test preparation used an invalid relative artifact
path and failed before runtime; fresh preparation with an absolute `.wasm` path
and the original test then passed. The build portion of that earlier combined
scope passed before the preparation error. An exploratory optional `diff` Node
module lookup was unavailable; retained recovery verification uses JavaScript
without extra dependencies. Failing GetObjectInfo calls trap before post-call
guard checks; their cleanup passes, but complete failing-call ABI/guard checks
are not claimed. No Windows VM reference or opaque-field correctness is claimed.

Shared-source policy: this note is independently publishable. The exact handler
repair and its dependent new test remain uncommitted in the shared tree; foreign
and neighboring edits are preserved. Evidence retains the minimal reverse-checked
`handler.patch`, new-file patches, source diffs, module hashes, compressed modules,
compiler facts and finite process receipts. Recovery uses the recorded Git bases
plus patches, never a source-tree snapshot. `result.json` is written last.
No bench box was created: box ID/state/expiry/create/stop receipt are all null.
