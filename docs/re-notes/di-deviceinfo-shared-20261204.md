# DirectInput keyboard GetDeviceInfoA shared output

Run: `20261204-refill-1212-di-deviceinfo-shared` (ignored evidence directory).
Windows 98 emulator game/API compatibility; input means emulated guest input.
No acquisition, input injection, game, browser, Wine reference, or audio route.

Inspected the existing `test-directinput-device.js` internal-handler coverage
and public factory/vtable patterns in `test-directinput-focus-acquire.js`.
The former checks mouse device info but does not allocate shared output through
public HeapCreate/HeapAlloc calls. No equivalent public shared case was found.

The new `test/test-di-deviceinfo-shared-output.js` uses one authored PE,
LoadLibraryA/GetProcAddress for DirectInputCreateA, one system keyboard and
GetDeviceInfo vtable slot 15. It explicitly supplies ANSI DIDEVICEINSTANCE size
580. The independent instance GUID literal is
`6F1D2B61-D5A0-11CF-BFC7-444553540000`; product GUID, device type, text spelling,
FF driver and usage fields are agreement checks only. Each ANSI name must
terminate within its 260-byte field. No AllParameters or input-state substitute.

Sources: [Microsoft DIDEVICEINSTANCE documentation](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee416610(v=vs.85))
defines the initialized size and field layout; the
[Microsoft SDK dinput.h](https://github.com/microsoft/win32metadata/blob/main/generation/WinSDK/RecompiledIdlHeaders/um/dinput.h)
defines GUID_SysKeyboard and the ANSI structure.

Baseline module `19fb1f07a395ae856b51386ff609f8fc24e77d450c66362fe7eb95b81930881d`:
linear output passed; an actual HEAP_SHARED allocation raised
`ESHAREDHEAP_LINEAR_ACCESS`. Cleanup passed. All 152 build-input hashes matched
the source bytes when that baseline was retained.

Only `handle_IDirectInputDevice_GetDeviceInfo` was claimed after reproduction.
The existing formatter expects guest addresses but performs contiguous stores.
The handler now gathers a guest span, passes its translated guest address to
the unchanged formatter, and writes back/releases that span. All neighboring
handlers and the shared GUID/name/instance helpers remain foreign and untouched.

The repaired public test passed on the retained build module and a fresh
canonical module: 2 queries, 29 calls, expected instance GUID, all 580 output
bytes equal. It checks full 644-byte active/inactive allocations, a separate
73-byte shared allocation, all 48 GUID-input bytes, 4096 stack bytes, stdcall
cleanup, EBX/EBP/ESI/EDI, zero span cursor/overflow, and COM/shared allocation/
heap/DLL/guest cleanup. The locked `bash tools/build.sh` and existing
`node test/test-directinput-device.js` both passed. The original test module
was retained too; this is compatibility evidence, not performance evidence.

A separate canonical module using HEAD WAT plus only this handler change also
passed the identical 29-call test. Its inputs and module hash are retained in
`isolated-identity.json`. Host files remain the current working tree, with their
diff retained; this does not assert complete host isolation.

The production file already contains foreign work. Its narrow repair and the
dependent new test remain uncommitted as requested; only this independent note
is published. Evidence includes a reverse-checked repair patch, owned new-file
patches, exact tested modules and relevant source diffs. The initial repair
patch lacked context and failed the reverse check; the corrected complete patch
passes both reverse/current-tree and forward/index checks.

Limits: foreign edits occurred while building. The retained build's later
source comparison differs in the DirectX file; the fresh compile's normalized
source comparison later differs there too. An initial metadata comparison
mistakenly compared compiler-normalized source text hashes with raw UTF-8 bytes;
its original record is preserved alongside the correction. Exact modules remain
available; no claim is made that the entire live checkout stayed unchanged.
Reconstructing the fresh compile's DirectX source from its recorded HEAD and
`fixed-relevant.diff` matches the compiler-input text hash exactly; the other
151 effective compiler inputs matched the saved comparison. The repaired
canonical module is `ca0dd6d3a6f392bea65d1e1a5dcf78383d4547d830365bf305532360e235f214`.
No remote box was created: box ID/state/expiry/create/stop receipt are null.
