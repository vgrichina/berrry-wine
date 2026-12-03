# Claw container cleanup indirect target: static boundary, 2026-12-03

**P+8 mask 0x01 preservation remains UNKNOWN.** The concrete construction candidate is now byte-backed: the 0x70-byte container published at P+0xb0 by 0x4c56e5 receives a separately requested 0x44-byte object at container+4 in 0x4c8790; that object is initialized with vtable **0x503440**, whose original slot +4 is **0x4c8990**. This binds the target for that construction path, conditional on the object retaining that vtable. It does **not** bind the old R loaded at 0x4c55cf to that allocation history, prove disjointness from P, or exclude nested callback writes. No actual reachable flags write was proved.

This original-game disassembly supports Windows 98 WebAssembly emulator compatibility. It extends [the optional postcopy boundary](claw-optional-postcopy-flags-callee-20261203.md), without repeating the proved 0x4c49f0 postcopy callee. No runtime geometry, selected-plane identity, camera, floor, landing or gameplay claim follows.

## Identity and inspected-byte boundary

Read in place: test/binaries/candidates/captain-claw-demo/installed/clawdemo.exe, **1,227,776 bytes**, SHA-256 **16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376**. PE32 ImageBase=0x400000. Code VA maps to file offset VA−0x400c00; table VA 0x503440 maps separately through its PE section to file offset **0x102440**. Original guest addresses are not emulator region bases.

Evidence: scratch/runs/20261203-claw-container-cleanup-indirect-target-static/. inspect.cjs and inspection.json pin ten inputs, HEAD, relevant dirty diff, original row bytes, contiguous instruction coverage and every local branch target. All readback checks PASS; these are static checks, not tests or execution.

Exploratory requests (half open) were exactly [0x503440,0x503448), [0x4c889f,0x4c8a00), [0x4e0790,0x4e0890), [0x4e088c,0x4e09c0), [0x4c4340,0x4c43e0): **1,081 unique original bytes**, including the four-byte overlap, padding, incidental neighboring functions, and incomplete tails. Newly requested initializer continuation overlaps one byte previously inspected by the predecessor, so 1,081 is also a conservative new-byte count. Charging this turn's reused outer/init-prefix/cleanup spans as well gives **1,857 unique bytes**, still below 2,048. SHA hashing and exact-target xref scanning are identity/search operations, not a broad decoded listing. Only exact xrefs to 0x503440 and 0x4c8790 were searched; raw hits are not a complete writer census.

Retained complete semantic intervals:

| Original VA interval | Bytes | Coverage |
| --- | ---: | --- |
| 4c55b0..4c5765 | 437 | Prior complete outer body, readback only |
| 4c8790..4c8986 | 502 | Complete container initializer, both returns |
| 4c8990..4c89ae | 30 | Complete slot +4 deleting wrapper |
| 4c89b0..4c89f6 | 70 | Complete normal destructor body, SEH handler unexpanded |
| 4c8a00..4c8a44 | 68 | Prior complete three-slot cleanup |
| 4c4340..4c43da | 154 | Complete normal plane constructor, SEH handler unexpanded |
| 4e0790..4e08ed | 349 | Complete normal Q initializer, called helpers unexpanded |
| 4e08f0..4e0929 | 57 | Complete normal Q cleanup |
| 503440..503448 | 8 | Two original vtable dwords |

Partial tails at 0x4e088c and 0x4e09bd from exploratory listings are not evidence; complete Q-initializer continuation begins at 0x4e088c. Incidental 0x4e0930 onward and padding are charged but carry no conclusion. All conditional branch arms within retained functions are listed and local targets checked; helper results, exception/unwind paths and their handlers are not semantically closed.

## Construction and table join

The prior outer body requests 0x70 at 0x4c5630, calls allocation wrapper 0x4e7b2d at 0x4c56a4, zeroes A+[0,4,8,12] on non-null return, sets ECX=A at 0x4c56e3, stores A at P+0xb0 (0x4c56e5), then calls 0x4c8790. This is a producer-to-field join, not an inference from neighboring allocations. This allocation occurs **after** the old-R cleanup under investigation; it is not that cleanup's reaching definition in the same invocation.

The initializer saves ECX=A in ESI (0x4c879c). For its first 0x44 request (0x4c87a4/a6), non-null EAX=B receives B+4=0 at 0x4c87b2 and **[B]=0x503440** at 0x4c87b5 (c7 00 40 34 50 00). Null allocation selects EAX=0 at 0x4c87bd. Both arms converge at **0x4c87c1: [A+4]=EAX** (89 46 04). Two analogous allocations fill A+8/A+12; all three must be non-null to continue. Failed initialization returns zero at 0x4c8983; the outer failure path calls cleanup at 0x4c5700. This establishes a concrete cleanup path for newly constructed A/B, conditional on allocator/helper contracts, without asserting old-R ancestry.

The original table bytes are **8c884e0090894c00**: slot 0=0x4e888c, slot +4=**0x4c8990**. Only slot +4 is followed. Exact vtable-literal search finds the three stores in this initializer (the heuristic reported sites two bytes before their actual instruction boundaries); exact rel32 search finds 0x4c56eb as the sole raw call hit for 0x4c8790. These narrow searches do not establish all stores to P+0xb0, R+4 or Q's vptr.

0x4e0790 initializes Q's fields including Q+8=0, Q+0x40=array result, and Q+4=1 on success. Its normal direct stores do not rewrite Q's vptr. It calls unexpanded numeric/allocation/vector-construction helpers, so even this normal direct-store fact is not a whole-initialization noninterference proof.

The plane constructor explicitly zeroes P+0xb0 at **0x4c439b** (89 be b0 00 00 00), after EDI=0 at 0x4c4379. Thus a fresh constructor result starts with no old container under ordinary calling conventions. This does not certify the field at 0x4c55cf after intervening loader/helper calls or for re-entry. No fresh-allocation contract or lifetime claim is inferred from size/placement.

## Bound target and alias boundary

At 0x4c8a0e the guest has ECX=Q and pushed argument 1. If [Q]=0x503440 there, the target is 0x4c8990. It saves Q, calls **0x4c89b0** at 0x4c8993, tests the argument's bit 0 at 0x4c8998, and for this argument takes the deallocation call **0x4c89a0 → 0x4e7b69(Q)**. Other-argument clear-bit behavior is listed but not taken by the inspected cleanup caller.

0x4c89b0 writes [Q]=0x503458 at 0x4c89cd, calls **0x4e08f0(Q)** at 0x4c89db, then writes [Q]=0x4fbe74 at 0x4c89e4. Normal SEH setup/restoration writes FS:0 and stack locals; no direct Q+8 store occurs. That does not prove P+8 preservation without Q/P separation.

0x4e08f0 branches on Q+4. If zero it returns. If nonzero it reads T=[Q+0x40]; for T=0 it skips array destruction and clears Q+4 at 0x4e0920. For T!=0 it reads count=[T−4], passes callback **0x4bd5b0**, count, stride 8 and T to **0x499550** at 0x4e0911, then deallocates T−4 at 0x4e0917 and clears Q+4. Vector helper, callback, allocator/free internals, and exception handlers are unexpanded. No statement about their writes follows from their conventional names or arguments.

The exact first unresolved provenance edge remains the **reaching definition/lifetime of the non-null R=[P+0xb0] at 0x4c55cf and its Q=[R+4] at 0x4c8a03**, including the vptr retained at Q up to 0x4c8a0a. The later producer chain above is a candidate history, not a universal proof for that old value. Therefore the actual target at 0x4c8a0e remains conditional. For that candidate target, separate unresolved edges are Q+0x40/T ownership and **0x4e0911 → 0x499550(callback 0x4bd5b0)** plus frees and SEH paths.

Direct stores are alias-sensitive: cleanup's R+4 zero would hit P+8 if R=P+4; Q+4 zero would hit P+8 if Q=P+4; destructor [Q] writes would hit P+8 if Q=P+8. These equations identify missing exclusions, not actual reachable aliases. Under valid disjoint allocations and a closed noninterference contract for nested helpers these direct stores miss P+8; neither premise is established here. No concrete flags modification, no whole-call preservation, and no selected Action-plane promotion is claimed. Stop at this boundary; no broader xrefs or further original bytes were inspected.

## Resource and publication record

No source/test edit, tests/build, guest/browser/WASM/replay, media copy, download, worker, Boat or .codex operation occurred. Foreign WIP remains untouched. Evidence is below 1MB; Git is the note archive and the owned new-file patch is retained. The initial write guard refused at 5,879,115,776 free bytes; an ordering mistake nevertheless wrote only inspect.cjs in the following tool step. Its invocation then refused at 5,876,953,088 before opening the EXE or writing listings. After recovery the inspector completed with floor checks before writes; exact admission is in inspection.json. This breach is disclosed rather than described as continuous compliance. Disk observations do not establish free space between samples; 8GB cleanup target remains outstanding.

Publication receipt records the explicit-path note commit and strict pull/push. No persistent process, slot or temporary resource remains. All box ID/state/expiry/stop-receipt fields are null. Ownership release precedes result.json, written last.
