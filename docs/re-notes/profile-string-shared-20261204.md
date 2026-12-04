# GetPrivateProfileString A/W shared output, 2026-12-04

Reproduced a host output defect using public Kernel32 exports reached by authored
x86 CALL instructions. `GetPrivateProfileStringA/W` returned 6 for section `Save`,
key `Slot`, in `C:\shared.ini`, but left actual `HeapCreate(HEAP_SHARED)` /
`HeapAlloc` output unchanged. Independent linear controls returned the exact
literal and NUL. Each spelling was reproduced in a separate finite process;
cleanup succeeded after both failures.

The single in-memory VFS input is explicitly authored as
`5b536176655d0d0a536c6f743d417a375f71500d0a`
(`[Save]\r\nSlot=Az7_qP\r\n`). Expected A bytes are `417a375f715000`;
expected W bytes are `41007a0037005f00710050000000`. Capacity is seven TCHARs;
the expected count is six, excluding the terminating NUL. No game, downloaded
fixture, Wine reference, or Windows reference capture was used for this test.

Only `lib/storage.js`'s `writeStrA` and `writeStrW` changed: destinations in the
shared-heap guest range use the existing synchronous `guest_write8` authority
route. The linear writers retain their existing implementation. The former
host `g2w` translation selected the null sentinel for this separately backed
heap, so a valid return count did not mean the requested allocation was written.
An independent callback-ownership feature review records the synchronous byte
writes and adds no ownership claim. The first attempted base-census update was
incorrect for the anchored review chain and was exactly reversed; unrelated
census changes were preserved.

The new fixture checks the entire 64-byte active allocation, entire inactive
output, unrelated 73-byte shared allocation, entire 64-byte input allocations,
and all 4096 stack bytes. Every completed public call checks stdcall ESP,
EBX/EBP/ESI/EDI, span cursor and overflow. Actual shared allocations are validated
and sized through public heap APIs. It frees shared allocations, destroys the
heap, frees guest allocations, restores the prior VFS entry and IO resources,
and checks that persistent INI storage is unchanged. Kernel32 is borrowed with
GetModuleHandleA; no DLL reference is acquired. The PE and all test data are
authored in memory.

Validation: the repaired A/W linear/shared fixture passes, including isolation
with all WAT read from one recorded HEAD and the 16 dirty host JS/JSON modules
served from that HEAD in memory. Thus the repair does not require the unrelated
working-tree changes. Existing `test-storage-registry.js` (including same-basename
directory isolation), `test-profile-string-quotes.js`, `test-profile-section.js`,
and the complete `test-ini-async-vfs.js` pass. These retain explicit missing-path,
basename fallback, override precedence, resident-byte and async namespace controls.
The mandatory locked build passes after the feature review; its wall-time warning
is retained. Final canonical and compatibility modules each pass four queries
and 25 public calls, including cleanup. The canonical artifact matches its
compiler facts and all 152 recorded compiler inputs matched the working tree at
capture. Initial failed builds, the initial run-helper import-path error and a
finite capture-lock timeout are retained honestly in the evidence.

Evidence: `scratch/runs/20261204-refill-1150-profile-string-shared/`. It retains
baseline and tested modules, compiler-input facts, exact Git identities and
relevant source/module diffs, independently applicable own-file patches, logs
and finite supervisor receipts. `result.json` is written last. This is a bounded
API reproduction, with no gameplay, browser, performance or general profile API
conformance claim. No Boat box was created: box ID/state/expiry/create/stop receipt
are all null.
