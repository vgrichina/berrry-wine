# Claw loader lookup side effects, 2026-12-03

**Constructor zero at P+0xb0 is not proved preserved to 0x4c55cf.** The first lookup's comparison helper 0x498a90 is conditionally read-only, not unconditionally read-only: its nonzero-global path enters a lazily allocated critical section. No actual write to P+0xb0 or reachable alias was established. This original-game static inspection supports Windows 98 WebAssembly emulator compatibility; it is not execution or whole-route preservation evidence.

## Identity and byte boundary

Original file: test/binaries/candidates/captain-claw-demo/installed/clawdemo.exe, 1,227,776 bytes, SHA-256 **16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376**. Guest code VAs map to file offsets VA minus 0x400c00; these are original PE addresses, not emulator region bases.

The predecessor's rows were recovered from its retained wrapper scratch/usage-watch/goal12-20261203-claw-container-producer-readonly-trace/events.jsonl.gz, SHA-256 **40b77b7cb5ebe0838e7acc98ff11d20d7f04a103a38de5651b549f542876dc5c**. No unpublished note was assumed. This task independently checked 494 instruction rows recovered from command outputs against the original file, retaining only relevant constructor/loader/lookup rows. This count is not the predecessor's separate 605-row claim.

New disassembly requests, half open, total **547 bytes**, below 2,048:

| Requested interval | Bytes | Use |
| --- | ---: | --- |
| 498a90..498b90 | 256 | Complete comparison helper through RET at 498b86; padding charged |
| 49b780..49b850 | 208 | Complete lock acquisition through RET at 49b7f5 and release through RET at 49b815; incidental next-function tail charged, unused |
| 4c446e..4c44c1 | 83 | Lookup caller/output and next loader call |

Evidence is scratch/runs/20261203-claw-loader-lookup-side-effects-static/: inspection.json pins inputs, original instruction bytes, import-name joins, contiguous semantic coverage and local branch targets; new-disassembly.txt retains bounded listings. Original SHA, 224 newly listed rows, recovered prior rows and complete retained semantic intervals pass byte readback. No cleanup callee was decoded again. Import names are read from original PE thunks, not inferred from call shape. Global 0x52a394 lies in the .data virtual zero-fill tail, with no raw backing; initial zero-fill does not prove its value during this loader call or exclude earlier writers.

## Call, write and return proof

The prior constructor store 0x4c439b is **89 be b0 00 00 00**, writing EDI=0 to P+0xb0. The loader saves P in EBP. At 0x4c4473 it takes the address of local [ESP+0x10], pushes it as lookup output at 0x4c447b, pushes the local string pointer, initializes that output to zero at 0x4c4483 (after the pushes), then calls **0x4c448b -> 0x4e78f4** (e8 64 34 02 00). This output is a caller stack local, not P+0xb0, under ordinary valid/disjoint stack assumptions.

0x4e78f4 passes its own first argument's stack address as the bucket-index output to 0x4e789a (0x4e78fe). The latter writes that index at 0x4e78c1 (89 10), reads the bucket/chain, and compares each candidate string using **0x4e78d5 -> 0x498a90** (e8 b6 11 fb ff). EDI is the search string; the pushed candidate is [ESI+8]. Comparison zero selects that node; nonzero advances ESI=[ESI]. The caller removes both comparison arguments with POP ECX, and 0x4e789a returns node-or-zero with RET8 at 0x4e78f1. No chain store occurs.

0x498a90 tests global [0x52a394]. On zero, 0x498a9f..0x498adf compares bytes without memory stores or calls, returning 0 for equality or -1/+1 for the first unsigned-byte mismatch. Equal termination can branch to the shared zero-return at 0x498b80. PUSH/POP and RET touch only the active stack. All normal exits are plain RET, leaving arguments to the caller.

On nonzero global, **0x498ae2 calls 0x49b780(0x19)** (e8 99 2c 00 00). Character reads use classification bytes at 0x52a291 plus unsigned byte index; direct stores at 0x498b00/12/1f replace the second argument's caller-stack slot [ESP+0x18] with a temporary comparison value. They do not write either string. Both multibyte mismatch and equal-termination exits call **0x49b800(0x19)** at 0x498b5e or 0x498b78, then return -1/+1 or 0 respectively. No other direct nonstack store occurs in this comparison helper, but its nested calls preclude an unconditional read-only conclusion.

0x49b780 reads table[argument] at 0x51c1c8 + argument*4; argument 0x19 selects **0x51c22c**. If nonnull it directly calls imported **EnterCriticalSection** through [0x530940] at 0x49b7ed. If null it calls **0x49b795 -> 0x4999b0(0x18)** (e8 16 e2 ff ff); this allocator is unexpanded. A null result additionally calls 0x499960(0x11) at 0x49b7a5; its termination/return contract is unproved. It then recursively acquires lock 0x11, rechecks the table slot, and either calls **InitializeCriticalSection(ESI)** via [0x53094c] at 0x49b7c3 and publishes ESI with **0x49b7c9: 89 34 bd c8 c1 51 00**, or frees ESI through unexpanded 0x499a80 at 0x49b7d2. It releases lock 0x11, reloads the table slot, enters it and returns. These branches are byte-backed; no global-table/plane disjointness or allocator callback contract is inferred.

0x49b800 reads that same indexed pointer, passes it to imported **LeaveCriticalSection** through [0x530938] at 0x49b80e, and returns at 0x49b815. Neither wrapper has another direct nonstack store beyond the acquisition publication above. Critical-section APIs have memory side effects; their guest implementation, object identity, binding at execution and alias contract are not closed by PE import-name identification.

After a normal comparison/lookup return, 0x4e78f4 checks the node. If nonnull, 0x4e790a loads node+0xc and **0x4e790f: 89 01** stores it through the caller-supplied output pointer, then returns 1; a null node returns 0 without that store. Its RET8 is at 0x4e7913. No further call occurs inside this lookup wrapper. Under the established caller stack-address join, its direct output cannot itself replace P+0xb0.

## First unresolved edge and limits

The first unresolved nested side effect on the nonzero-global, null-lock-slot path is **0x49b795 -> 0x4999b0(24)**. On an already initialized slot, it is the **EnterCriticalSection** call at 0x49b7ed and the identity/separation of its argument. These are conditional paths; neither global value nor lock-slot state at the actual lookup is established. The helper is therefore not globally read-only, and further allocator/error/free/API bodies are not expanded.

Conditionally, if 0x52a394 is zero throughout this comparison and stack/object separation plus ordinary calling conventions hold, the inspected lookup chain performs only stack output writes and reads external data. It does not directly disturb constructor zero[P+0xb0]. Even that conditional local result ends at lookup return: the next loader call is **0x4c44a1 -> 0x4e6c58** (e8 b2 27 02 00), with ECX=P+0x9c and arguments read from the lookup output and local index. This call is unexpanded here. It is the next unresolved loader side effect on the zero-global branch, not a proved writer. The nonzero-global branch remains unresolved earlier, so this task does not assume a read-only helper and proceed deeper into the loader.

Consequently zero[P+0xb0] at 0x4c55cf remains **UNKNOWN**, not proved disturbed and not proved preserved. Same-P reentry/intervening writers, actual oldR reaching definition/lifetime, Q identity/lifetime/retained vptr, allocation separation, and whole P+8 alias contracts remain unknown. No actual oldR/Q provenance, cleanup-target universality, plane-flags preservation, selected Action-plane identity, gameplay or performance conclusion follows. No claim is made about exception/unwind/asynchronous paths or malformed string termination. The bounded task stops at these edges.

Only this new factual note is eligible for publication. No source/test/index edits, tests/build/runtime/benchmarks/downloads/binary copies/workers/Boat boxes or foreign-file cleanup occurred. Evidence stays below 128KB; the original binary, foreign WIP, referenced artifacts and ~/.codex are preserved. Material writes/publication are guarded at free >=6,000,000,000 bytes; samples do not certify intervals. The 8GB target remains outstanding. Box ID/state/expiry/stop receipt are all null; no owned processes, slots or temporary files remain. Publication and final resource receipts are recorded in result.json, written last.
