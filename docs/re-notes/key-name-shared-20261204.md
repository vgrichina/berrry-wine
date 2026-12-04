# GetKeyNameText shared output, 2026-12-04

Run: `20261204-refill-1150-key-name-shared`, under the matching ignored
`scratch/runs/` directory. This is Windows 98 emulator game/API compatibility
work. The keyboard data belongs entirely to the emulated Windows guest;
the fixture neither captures nor changes real-user input.

Inspection first found five existing key-name tests: `test-key-name-text.js`,
`test-keyname-bounds.cjs`, `test-getkeynametexta-capacity.cjs`,
`test-keyname-extended.cjs` and `test-keyname-navigation.cjs`. They cover
direct handlers or public compiled-x86 calls with process-linear allocations,
but no actual allocated `HEAP_SHARED` key-name destination.

The new `test/test-key-name-shared-output.js` loads an authored PE, resolves
public USER32 exports and calls them through emulated x86 PUSH/CALL/RET.
It creates a real shared heap with `HeapCreate(0x04000000,4096,0)` and uses
`HeapAlloc`, `HeapSize` and `HeapValidate` for output and unrelated allocations.
It checks only fixed English scan code `0x1e`, explicit `lParam=0x001e0000`,
capacity two characters, and independently authored literal `A` plus NUL:
ANSI bytes `41 00`, UTF-16LE bytes `41 00 00 00`, return count one.
[Microsoft's A contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getkeynametexta)
and [W contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getkeynametextw)
specify the scan-code field, character-key naming, capacity including NUL,
and returned length excluding NUL. No Wine or Windows reference run was used.

Each query compares all 64 bytes of the active allocation, all 64 inactive
bytes, and all 73 bytes of an unrelated shared allocation. Every public call
checks the full 4096-byte stack, exact stdcall cleanup, EBX/EBP/ESI/EDI,
and zero span cursor/overflow. Finally blocks free shared allocations,
destroy the heap, release the acquired DLL reference, free guest allocations
and stop host audio. The fixture checks that the initial English layout is
unchanged by the queries.

Baseline ANSI linear output passed; ANSI shared output threw
`ESHAREDHEAP_LINEAR_ACCESS` at the handler's `g2w` destination translation.
Cleanup passed. Baseline W was not reached. After an exact disjoint claim
of `handle_GetKeyNameTextA`, the repair formats shared destinations in
64 bytes of private heap scratch and copies exactly the clamped name plus
NUL through `gs8`, then frees scratch. The ordinary formatter and its helper
remain unchanged. The existing W wrapper already writes through `gs16`.

An isolated compilation of HEAD plus only this function repair passed all
four A/W linear/shared queries and 30 public x86 calls, including guards,
ABI, span and resource checks. The mandatory locked build passed with a
wall-time warning. All five original key-name tests passed. The subsequently
captured canonical and compatibility modules each passed four queries and
30 public x86 calls. The canonical module SHA-256 is
`58eb466cf0096832eef0a027504f4dc770cd093d1e338b1e72d6be36bd3340c6`;
its compiler facts match that artifact and all 152 source input hashes
matched the checkout at verification. This later shared-checkout module
includes other workers' changes; the isolated run establishes that this
function repair also works without those changes.
Exact modules, relevant source diffs, compiler facts,
owned patches and supervised process receipts are retained in the run.

The first evidence setup omitted a Node import; its attempted fixture stopped
on missing module before emulator launch. A later 30-second capture-lock
timeout likewise led to an absent-module prelaunch failure. These failed
scopes are retained, separately from the successful defect reproduction.
The first function-only reverse check used relative line-one hunks and
failed; corrected source hunk positions pass `git apply --reverse --check`.

The production file contains foreign changes. The repaired function and its
dependent new test remain uncommitted with a minimal reverse-checked repair
patch and new-file patch. This independent investigation note is published.
This task establishes neither other scan codes/layouts, short or invalid
buffers, sparse pages, gameplay, nor performance. No game/browser route,
benchmark box, deployment or worker was used; all box fields are null.
