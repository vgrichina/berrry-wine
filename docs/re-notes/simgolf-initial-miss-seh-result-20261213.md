# SimGolf initial translation miss and synchronous SEH (5148)

This is Windows 98 emulator compatibility work using emulator metadata and
public API scalars only. Diagnostic support is not a game fix or a causal RED.
Evidence: `scratch/runs/simgolf-initial-miss-seh-result-cause-20261213T5148/`.
The 5136 note explains why a present PTE at `unmapped_trace` cannot reconstruct
its initial miss. No allocator operation has been demonstrated wrong.

The new default-off `miss_observe_configure(lo, hi, cap)` export selects a
half-open guest range and at most 128 events per instance/configuration.
Invalid ranges or caps above 128 disable it; cap zero disables it. It adds no
shared region, guest reads, waits, locks, mutation of guest state, scheduling,
exception override or change to an existing callback's order. Disabled hooks
make no host calls. The failed page-table lookup preserves its already-loaded
PTE word only while observation has a remaining budget; the read-only
`miss_observe_lookup_pte()` getter returns that word. This is separate from
live metadata read at the initial hook.

Events use the existing integer trace import: `0x51480000 | stage`, followed
by five scalars: address, matching span, kind, protection/detail, result.
`span=1` at translation/SEH hooks is a range-selection span, **not access
width**. Scalar g2w has neither width nor read/write intent. Both remain null
in the observer. The legacy SEH record's read classification is unchanged;
it is not reinterpreted as knowledge of the actual guest operation.

| Stage | Meaning / payload |
|---|---|
| 1 | Actual g2w miss, before writer invalidation and SEH; fault mode, API depth, raising guard |
| 2 | Synchronous dispatcher admission (result 1) or refusal (result 0; active/missing return thunk) |
| 3 | Handler admission; bounded walk index, no handler pointer followed by the observer |
| 4 | Existing handler actually returned; raw disposition in result |
| 5 | Handler did not return within the existing path; yield reason and existing round count, no invented result |
| 6 | Existing synchronous dispatch result after context restoration; walk count and ok |
| 7 | Successful existing retranslation after a continuing handler |
| 8 | Default/mode-5 reserved path returns sentinel after its existing diagnostic |
| 10, 11 | Targeted VirtualAlloc entry/return: original address, size, allocation flags, protection, actual return |
| 12, 13 | Targeted VirtualProtect entry/return: original address, size, protection, actual return |

A NULL-placement allocation is selected only at return when its actual result
range overlaps the target; no entry or pre-allocation state is claimed for
that call. Fixed-address entry records retain their original unrounded public
arguments. VirtualAlloc's implementation is unchanged behind a diagnostic
wrapper; VirtualProtect observations are outside its existing DLL lock.
No output pointer is followed to obtain VirtualProtect's old-protection value.

The run-only observer forwards the existing trace import's receiver, arguments
and result. It reads only declared reservation/map records overlapping the
single event target and its PTE, plus real PID/TID and existing Worker stack
setup scalars. Map records may be coalesced with different per-page protection:
the target PTE is recorded independently. Local event ordering is synchronous;
shared metadata remains unsynchronized and no cross-Worker total order is
claimed. The original-game selection range is limited to the known thread
stack and adjacent page, `[0x7ee60000,0x7ef61000)`.

Authored public-PE controls prove absent PTE snapshots before handler mutation,
true commit plus CONTINUE_EXECUTION, commit plus CONTINUE_SEARCH, no handler,
declined SEH, continuing without commitment, and committed protection metadata.
They distinguish SEH acceptance from successful retranslation and a reserved
sentinel diagnostic from actual guest termination: these authored programs
subsequently complete with their own ExitProcess(0). A PAGE_NOACCESS commit
also records the existing translator's present-PTE recovery; this diagnostic
work makes no new Windows protection-enforcement claim. Actual initialized
TIDs 1..16, default-off operation, finite caps, invalid caps, ordinary Worker
public-output equivalence and zero-original-fetch controls qualify the probe.
Every authored PE load uses `checkLoadPeEntry(e.load_pe(n))`.

The full Node 24 build, focused SEH ownership/termination, stack lease/bootstrap,
GDI copy/GL fragment/4788 composition and LoadPE gates are required before
publication. Existing AST ownership interpreters now model the disabled
metadata tap (one executes the actual production helper); their ownership
assertions and mutation controls remain intact. Active tracing is tested
against the actual module with independently authored PE programs.

No original disassembly, private RAM/stack/opcode/pixel reads, asset decoding,
guest/config patch, media fetch, new license, gameplay input, Wine reference,
performance/WARP/Boat or deployment is authorized by this diagnostic addition.
All frozen actions and the 4788 renderer fix/8274 copy diagnostics are preserved.
