# SimGolf public startup fault — 2026-12-13 (5136)

**The startup fault reproduces; its emulator root cause remains UNKNOWN.**
The new metadata locates the reported address at a secondary thread's stack
boundary and identifies a separate page there by callback time. It does not
establish a bad allocation, invalid API result or incorrect emulator operation.
No production fix, allocator rollback, RAM increase or postfix original occurred.

Evidence: `scratch/runs/simgolf-public-startup-fault-root-cause-20261213T5136/`.
This is Windows98 emulator compatibility engineering using public API and
emulator metadata only. The EA/local-only restrictions in
[simgolf-demo.md](simgolf-demo.md) remain in force. No original disassembly,
private RAM/stack/opcode/pixel-buffer reads, asset decoding, guest/config patch,
save/import/reroll, media fetch, new license acceptance, external game network,
Wine/Windows-reference claim, performance/WARP/Boat or deployment occurred.
All frozen actions and the 4788 renderer fix/8274 diagnostics are unchanged.

## Retained 5128 evidence and relevant source

5128 closed after19.4seconds on the existing public message
`[fault] unmapped guest access 0x7ef60000 from eip=0xc1d04a`.
Its Worker log already placed a stack at `[0x7ee60000,0x7ef60000)`.
This was before observed GL/course/cache-boundary activity. Native1/outer1
had null signals, Chrome0 and Stop memory release. The diagnostic is concrete;
it is not reclassified as an unknown primary SIGTERM.

`guest_stack_alloc` in `src/13-exports.wat` page-rounds the requested size and
calls `virtual_alloc_committed`; `initGuestThread` in `lib/guest-worker.js`
retains the allocation lease, initializes the committed pages and publishes
stack bounds. `ThreadManager._threadStackReserve` derives the default from the
PE stack reserve. Inspection found no demonstrated wrong stack-size result.

`g2w_slow` first tries the PTE translator. In default mode, `g2w_miss` attempts
synchronous reserved-page SEH when eligible, then reports a still-reserved
miss. This message does not contain operation width, API handler depth or the
SEH result. Its EIP alone does not identify an original instruction. No
original instruction or stack content was inspected.

The current published source is `73440007285afbf229d6685c24958b3d3f63fd14`.
Relative to5128's `8274e78b8`, the only emulator source change is the published
GetTextFaceW checked-output helper calls. Worker, mapper, stack allocator,
copy diagnostics and region layout match. Retained source and Wasm-section
hash differences document this; the new copy export is not assigned blame.

## Qualified, finite, run-only probe

No production source was changed. A default-off Worker wrapper observes the
existing `unmapped_trace` callback and forwards its receiver, arguments and
return through the original import. It reads only declared emulator
reservation/map metadata and two PTE entries. It retains matching/adjacent
allocation identity/bounds/protection, real PID/TID, endpoint/slot and already
computed Worker stack setup/module scalars. It never follows guest pointers.
Operation/width remain explicitly UNKNOWN/null. Four records and one suppression
notice bound each observer; probe errors are also finite. These are
unsynchronized observations, with no mutation, lock, intervention or
quiescence claim.

The locked Node24 full build passes. A fresh compile of all160 published source
inputs matches the complete retained canonical module through raw EOF, followed
only by its37-byte layout custom section; all9 compiler files and the published
region mirror match. The module is2,810,344bytes, SHA-256
`82dc46302864023d40dd4f7d239b2e83a6d5c858cd508826e54d0e255b8ea016`.
All1,763 local media files and the manifest were checked before the original.

An authored public PE reserves128KiB and commits its first64KiB, then accesses
the uncommitted remainder. The production callback, default-off behavior,
finite forwarding and actual initialized TIDs1..16 pass. Actual ordinary
Worker controls exercise the injected observer and LoadPE gate, correctly
identify the reserve/commit boundary, fetch zero original files, and produce
byte-identical whole public-canvas PNGs with observation off/on. A final
actual Worker control also checks the fixed lease/metadata-only original
capture harness. GDI copy-coordinate, GL fragment/4788 composition and LoadPE
caller gates pass. Every authored load uses `checkLoadPeEntry(e.load_pe(n))`.

Preparation failures are retained: the initial native control assumed a
fixed-address MEM_RESERVE call left the remainder uncommitted, but the existing
fixed-address path committed it. The final control uses NULL placement. Two
later authored assertions incorrectly required a coalesced map record's
protection to equal the target page's protection; the final control checks
the authoritative PTE. These were harness failures, not historical SimGolf
causes or causal emulator REDs. All failed scopes closed before new controls.

## Sole diagnostic original and causal limit

The one fresh original used that current published canonical module, normal
512MiB Worker, expanded cache, default clock/CPU/backend/audio/software
fallback, private VFS and `defaultViewport:null` on every connection. A single
12minute primary deadline plus30second Stop reserve was set by the launcher.
No gameplay input, settings switch or injected dependency timeout occurred.
Original captures retained scalar metadata only, without canvas pixel reads.

After about21.5seconds it closed on the same address/EIP diagnostic. The new
record identifies process1000, **actual Win32 TID2**, endpoint2/slot1. The
inherited Worker console's `tid=1` labels the zero-based slot; it must not be
reported as actual TID1. Its requested1MiB stack is
`[0x7ee60000,0x7ef60000)`, and its public start address is`0xc3ae40`.
Ordinary DLL loader logs place `sound.dll` at`0xbf1000`, before the next module
at`0xda7000`; the reported EIP lies within that public module interval.

At the callback, metadata showed:

| Record | Bounds/state |
|---|---|
| Thread stack reserve/commit | `[0x7ee60000,0x7ef60000)`,1MiB |
| Adjacent separate reservation | `[0x7ef60000,0x7ef61000)`, allocation protection1 |
| Adjacent committed map | Same4KiB interval, live map protection2 |
| Target PTE | PRESENT, protection2 (read-only) |
| Previous stack page | PRESENT, protection64 |

This is **post-mapper/SEH, unsynchronized metadata**, not the page state at
the first failed translation. It cannot establish the API sequence that
created/changed the page, whether a handler completed successfully, an
intended guest probe, or a stale-translation emulator bug.

A separate authored public-PE SEH control demonstrates the ambiguity: its
handler commits the missing page read-only and returns CONTINUE_SEARCH. The
existing mapper emits the same reserved-page diagnostic while the observed
PTE is already present/read-only. Returning CONTINUE_EXECUTION commits the
page without that diagnostic. This reproduces a metadata condition, not
SimGolf's private operation, a Windows-reference result or the historical
cause. It prevents claiming that the callback's present PTE proves a broken
allocator or failed commitment.

The next causal information would be already-computed initial-miss state and
SEH admission/result, plus the relevant public allocation/protection API
scalars. None can be reconstructed from this record. No additional original
was authorized or launched. GL/course/cache-copy qualification remains absent;
black-course work was not resumed.

## Closure and retained limitations

The original has native1/outer1, null signals, Chrome0, Stop memory release,
no retained pin, closed server and removed private profile. Individual
render/audio ACKs remain null. Native receipts and recorded process absence
are checked for all controls and the original; no stale endpoint was contacted.
The separate5116 outer-wrapper SIGTERM after native0, senderUNKNOWN, remains
unchanged. No historical renderer/startup repair, exact causal reversion,
postfix success or CI success is claimed. Box ID/state/expiry/create/delete/
stop receipt are all null. Evidence is sealed with `result.json` last.
