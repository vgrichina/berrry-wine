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

## Released repair follow-up, 17:40

Run `20261204-refill-1740-di-device-info` located the exact released result at
`scratch/runs/20261204-refill-1212-di-deviceinfo-shared/result.json`; its stem
is `di-deviceinfo-shared`. No completed equivalent successor was found. The
same exact `handle_IDirectInputDevice_GetDeviceInfo` repair was adopted, with
no changes to neighboring DirectX functions or formatter helpers. The public
fixture is byte-identical to the released fixture, including its independent
keyboard GUID, literal ANSI size 580, full guards, ABI and resource cleanup.

Fresh canonical and compatibility runs each pass two queries and 29 calls.
The original `test-directinput-device.js` mouse GetDeviceInfo assertions also
pass, executed verbatim in memory with its original exports and a fresh mouse.
The full original suite is deliberately excluded because it calls Acquire;
this follow-up makes no full-suite pass claim. Adjacent allocated-shared
GetCapabilities (29 calls) and GetObjectInfo (30 calls) pass too. All five
runtime scopes exit zero with no tracked leaks. No Acquire, real device/input
capture, game, browser or Wine route was used.

The first tested canonical module is
`ad68c4d7222709c265e474e87f4331199ba14a60d75c5e2acb12f8c02c6a3cfa`;
the compatibility module is
`2001185b9405fa480e327e63cc0455eaefdc085e0884516715835293a049b1ef`.
These are shared working-tree builds, not a fresh isolated-commit validation.
Exact Git identities, relevant binary diffs, compiler input identities and
owned patches are retained; no source or module copies were made. The earlier
1212 isolated-WAT result and its host-isolation limitations remain historical
evidence, not a claim about this follow-up's committed isolation.

Two actual mandatory locked-build failures are retained: first, the concurrent
CLASS_SMALL_ICON declaration lacked its global; after that owner corrected
it, the build compiled but failed the silent-handler inventory gate (229
versus pinned 230) during another owner's D3D9 SetClipStatus implementation.
Neither failure was treated as contention or retried on unchanged inputs.
The D3D9 owner then tightened the pin to the reviewed 229-entry inventory.
A fresh mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes;
all 152 compiler input hashes match the source at build verification. That
build includes a concurrent class-registration repair, so its changed module
bytes receive a fresh focused/adjacent validation rather than inheriting the
earlier runtime pass. Final canonical SHA-256 is
`c3681452eff0f96bd64f122874a010ce0d848dbb03a400f4cbf8f2a8f087b415`, and
compatibility SHA-256 is
`b03f610d6cf99d3729d4d14fd0f339d0221590295bf6d411ecd3cab2ed800e5e`.
The original 1212 shared-access failure remains recorded without being
relabeled. Publication includes only this handler's narrow repair, the
unchanged dependent fixture and this note; every foreign DirectX hunk remains
in the shared worktree.
