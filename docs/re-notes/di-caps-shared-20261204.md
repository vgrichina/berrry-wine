# DirectInput keyboard GetCapabilities shared output — 2026-12-04

This is Windows 98 emulator game/API compatibility work. Input is emulated
inside the guest; the fixture neither acquires the keyboard nor injects or
captures host input. No game, browser, Wine reference, or remote box is used.

The existing `test/test-directinput-device.js` covers GetCapabilities through
an injected internal WAT helper and linear output (including 24/44-byte sizes).
No equivalent public compiled-x86 COM call into actual allocated HEAP_SHARED
output was found before authoring the single new case.

`test/test-di-caps-shared-output.js` loads an authored PE, calls the public
DirectInputCreateA export at version 0x0700, and creates GUID_SysKeyboard.
It queries slot 3 once with linear output and once with a public
HeapCreate(HEAP_SHARED)/HeapAlloc allocation. It uses a literal 44-byte
DIDEVCAPS. The first six DWORDs independently specify size 44, attached flag 1,
keyboard type 0x0403, zero axes, 256 keys, and zero POVs. These are this
emulator's configured system-keyboard facts, not a claim about arbitrary
physical keyboards. The remaining five DWORDs are checked for agreement only.
Microsoft documents the eleven DWORD fields and their meanings in
[DIDEVCAPS](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee416607(v=vs.85)).

The initial retained module passed linear output and raised
`ESHAREDHEAP_LINEAR_ACCESS` for the allocated shared destination. Full cleanup
passed. The exact handler used g2w, linear zero_memory and i32.store on the
caller buffer. Only `handle_IDirectInputDevice_GetCapabilities` was claimed
after reproduction. Its repair uses a bounded DWORD clear loop and gs32, preserving the
existing supported sizes, values, HRESULTs and stdcall behavior.

Both output allocations have full prefix/suffix and inactive-allocation
checks, plus an unrelated 73-byte allocation and full GUID guard. Every call
checks a 4096-byte stack, stdcall ESP, EBX/EBP/ESI/EDI, and span closure.
Cleanup releases device/root, shared allocations/heap, DLLs and guest memory.

Evidence: `scratch/runs/20261204-refill-1212-di-caps-shared/`.
The result manifest records exact tested modules, focused/original tests,
required locked build, source provenance and failure limits. Production is a
mixed foreign worktree: the narrow reverse-checked repair and dependent new
test remain uncommitted; only this independently useful note is published.

The initial repair attempted guest_memset; both canonical and compatibility
checks still raised ESHAREDHEAP_LINEAR_ACCESS because that helper also uses
linear translation. Those failed runs are retained as candidate1. The final
repair does not change that general helper.

Validation: the mandatory `flock /tmp/wine-build.lock bash tools/build.sh`
passed. Final canonical and compatibility modules each pass two queries and
29 public x86 calls, including the complete output/stack/ABI/span checks and
cleanup. The original DirectInput test also passes using a retained prepared
harness module. The baseline module's exact historical source association was
not established. The final compiler-input check matches 151 of 152 files;
the shared DirectX fragment changed concurrently in neighboring foreign WIP.
The exact tested binaries, compiler input hashes, observed source diff and
minimal own handler patch are retained, but a fully sealed foreign-source or
host dependency graph and HEAD-only isolation are not claimed.
