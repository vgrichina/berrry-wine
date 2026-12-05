# Arcanum compact census: first reported commit refusal, remaining local-trace gap

Evidence: `scratch/runs/arcanum-compact-first-refusal-diagnostic-20261205T213819/`.
This is Windows 98 WebAssembly compatibility engineering. Guest memory and
disassembly identify the APIs and allocator behavior needed by the original
game. No emulator code changed, no memory increase or carved-arena release was
attempted, and no allocator fix is claimed.

The compact passive reader passed before the one original run. It reads the
retained compiler-derived spans, globals, arena headers, private chains and
PTEs directly. It calls no getter, classifier, allocator or `get_free_list`.
Full arrays and before/after global values stay inside the observer; the reply
contains bounded counts, sums, validation failures and at most sixteen instance
summaries. The reader checks every observed instance, even beyond that output
limit. Original frozen observations have depth zero and all 4,412 globals per
instance unchanged. Private links match actual allocation boundaries, without
duplicate ownership; map backing, reservations and PTEs validate.

The model stress test uses real WebAssembly globals for two modeled instances,
8,192 maps, 8,192 reservations, 1,024 empty retired carved arenas and 2,048 free
links. A separate deliberately inconsistent case populates all 1,048,576 PTE
words and correctly reports the orphan entries. A cycle negative control is
diagnosed. Responses are 1,126..1,147 bytes, independent of those population
sizes. This two-instance stress is a model, not an actual two-thread CLI fixture.
The actual tiny CLI fixture creates sparse retired arenas, consumes balanced
key/left/right input edges, and passes the passive census. The latest fixture
also exercises a bounded extension of the existing OOM logger. Node 24.18.1
zstd syntax round-trips. Requests are atomically published locally before
stdin transport, nonce matched, sequential, and limited to five **total** steps.
The successful fixtures quit ordinarily with native zero and both EOFs before
the original. One intermediate fixture had an authored assertion expecting
run depth one from a direct exported allocator call; its actual depth was zero.
That fixture closed under SIGTERM, guest zero/both EOFs, with all requests ACKed.
The correction passed in later fixtures. Initial setup under shell-default
Node 20 also failed before any guest; all actual launches used Node 24.

The original used canonical module
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`.
The named sibling differs only in custom sections; compiler facts match that
artifact and the helper/page-publication source hashes. All 37 original media
pins match before and after. Actual `/proc` argv verifies `--memory-mb=512`,
`--dump-virtual-maps`, `--trace-host=heap_oom_trace`,
`--trace-api=HeapAlloc,HeapReAlloc,VirtualAlloc`, and trace window 500..505.
Registry `bigMemory` reserves two global flock slots (1 and 2), with actual
linear memory fixed at 512 MiB. Bounds are 180-second admission, 600 runtime,
780 overall; minimum sampled free `/home` is above 2.18 GB.

Every compact census from ACK 495 through 505 completed. At ACK 504 there are
257 maps and 40,906,752 untouched backing bytes. During the next single step,
the existing logger reports exactly one sparse commit failure, reason 3.
Its synchronous passive extension captures:

- EIP `0x00575370`, caller `0x0052419b`, API return address `0x00575388`.
- `HeapReAlloc` payload **367,200 bytes** (`0x59a60`), old pointer
  `0x6d0b984c`; the allocator's aligned need is 367,208 bytes. The refused
  sparse envelope is **1,048,576 bytes**, not the guest payload.
- At the callback, 296 maps, 295 reservations, primary backing high-water
  equal to the compiler-derived pool end minus 12,288 bytes, no Win16 arena,
  and depth one while main is executing. This callback is distinct from the
  depth-zero frozen censuses. Its unpublished map and vacated reservation
  slots are zero.

At ACK 505, all 296 backing records are contiguous, nonoverlapping and cover
301,977,600 bytes; the only free backing is the 12,288-byte suffix. All 73,725
mapped PTEs agree. There are 284 empty retired carved arenas retaining
297,795,584 bytes, each fully covered by one instance's validated private links.
Both instances retain unchanged globals at depth zero. The first refusal now
has observed backing pressure, unlike the earlier ACK 501/502 evidence.
Nevertheless this does not establish a safe release predicate or an emulator
defect: cross-instance carved-arena safety remains relevant.

**This is an internal sparse attempt refusal, not a failed guest API.** API
trace #5909 confirms that the same `HeapReAlloc` ultimately returns
`0x010f859c`, using the allocator's fallback. API logs are buffered; their text
position after the synchronous OOM line does not define execution order.

The exact outstanding blocker is narrower but remains real. The canonical
host callback runs **after** `virtual_map_release`; reservation deletion zeroes
the address/size record. It exposes neither `$new_top` nor a VM rejection-site
identifier. Consequently the actual failed reservation address and first raw
VM rejection branch remain unobserved, and are null in the analysis. Source
and the frozen occupancy support the inference that no 64 KiB split leaf fits:
at 512 MiB there is no extension, and `virtual_map_commit_split` returns zero
at `size <= 65536`. This is a source/state inference, not a captured branch or
proof of the earliest lower-level refusal before the heap logger. No fabricated
reservation address or direct branch claim is made.

Two diagnostic bookkeeping limitations are explicit in
`first-refusal-analysis.json`. The synchronous callback labels its batch 504
(the last completed tick), while the actual step ACK and frozen census are
505. Reading that cached trace also updates the controller's local batch to
504, explaining the raw `proof.json` label. No guest step follows ACK 505.
Also, the fixture's added backing-summary member was inserted only into the
first serialized logger wrapper; the original wrapper retains registers,
stack and state but no such member. The original backing-gap proof comes from
the frozen census and exit maps, not the fixture summary.

The original stopped immediately after that frozen census, cached trace read
and ordinary quit: native zero, both EOFs, all requests ACKed. No UNKNOWN,
resend, stale endpoint contact or second original occurred. All owned native
processes and the board watcher are closed, and slots released. No boxes,
workers, WARP, menu, gameplay, save, CPU or speedup qualification is claimed;
box ID/state/expiry/create/delete/stop receipt and both engine CPU values are
null. Historical UNKNOWN and rejected scopes remain unchanged. Validation and
scripts are scratch-only; publication is documentation only, preserving the
foreign helper resource-name/NC edits byte-exact. `result.json` is written last.
