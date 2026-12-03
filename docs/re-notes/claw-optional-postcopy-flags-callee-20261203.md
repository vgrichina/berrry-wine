# Claw optional post-copy callee: bounded flags gap, 2026-12-03

**Whether optional 0x4c475a → 0x4c55b0 preserves P+8 mask 0x01 remains UNKNOWN.** The complete outer callee has no direct write to P+8, but that is insufficient: its first non-null old-container cleanup reaches unresolved indirect call **0x4c8a0e**, with ECX=Q=[R+4], R=[P+0xb0], and target **[[Q]+4]**. Neither its target nor its possible aliases back to P are established here. No concrete reachable write to the real plane flags was proved. Stop at this edge; do not promote the direct-store result into whole-call preservation.

This original-game static inspection is solely for compatibility of the Windows 98 WebAssembly emulator. It extends [the post-copy callee result](claw-postcopy-callee-after-recovery-20261203.md) and [descriptor binding](claw-action-descriptor-flags-binding-20261203.md), without repeating 0x4c49f0 or claiming full loader/geometry behavior. Prior WIP and disk-stop notes remain unchanged. No runtime, camera, floor, descent, landing or captured-viewport inference follows.

## Identity and byte boundary

Read in place: `test/binaries/candidates/captain-claw-demo/installed/clawdemo.exe`, 1,227,776 bytes, SHA-256 `16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376`. PE32 ImageBase=0x400000, .text RVA=0x1000/raw=0x400; original guest VA maps to file offset VA−0x400c00. These are original binary addresses, not emulator region bases.

Evidence: `scratch/runs/20261203-claw-optional-postcopy-flags-callee/`. `inspect.cjs` reproduces static byte/PE checks and bounded objdump listings; it never executes the guest. Four exploratory requests covered exactly **1,267 unique original bytes**, below 2,048: [0x4c55b0,0x4c58b0), [0x4c8a00,0x4c8a80), [0x4c8790,0x4c88a0), [0x4e7b2d,0x4e7b90). Requests included padding, neighboring code and two partial final instructions; none is semantic evidence. They were batched before resolving the cleanup edge; no further target expansion followed its identification.

Retained complete instruction intervals total **1,165 bytes**:

| Interval, half open | Bytes | Instructions | Coverage |
| --- | ---: | ---: | --- |
| 4c55b0..4c5765 | 437 | 158 | Complete callee, last RET 8 at 4c5762 |
| 4c8a00..4c8a44 | 68 | 25 | Complete cleanup, last RET at 4c8a43 |
| 4e7b2d..4e7b69 | 60 | 27 | Complete allocation wrapper |
| 4e7b69..4e7b74 | 11 | 4 | Complete deallocation wrapper |
| 4c8790..4c889f | 271 | 95 | Initialization prefix only; branches to 4c897d remain outside |
| 4c5770..4c58ae | 318 | 83 | Record-reader prefix only; branches to 4c5ecf remain outside |

Every retained decoded row matches original file bytes, covers its interval contiguously, and has valid local branch boundaries. `inspection.json` retains hex, rows, branches and eight source pins. Prefixes are explicitly unclosed; they cannot establish helper preservation. No broad binary dump or media copy was retained.

## Outer stores and pointer flow

0x4c55bf (`8b f9`) saves ECX=P in EDI, preserved to the epilogues. ESI starts at zero and later becomes a record counter. EBX starts as the first argument (data pointer), and EBP is reused for container/resource/count values. Neither becomes an independently proven plane pointer.

The only two explicit EDI-relative stores in the complete callee are DWORD **P+0xb0** at 0x4c56e5 (`89 87 b0 00 00 00`, new allocation result) and 0x4c570e (`89 b7 b0 00 00 00`, zero on initialization failure). Neither overlaps [P+8,P+12). There is no flags read, masked flags operation or string store in this outer body.

At 0x4c56b0/b2/b5/b8 (`89 30`, `89 70 04`, `89 70 08`, `89 70 0c`), four zero stores address A+[0,4,8,12], where A is the result of allocation wrapper 0x4e7b2d, requested size 0x70 at 0x4c5630. In particular **A+8 is not established to equal P+8**. Under a normal fresh, disjoint allocation contract these stores cannot affect plane flags; that contract and all allocator callbacks are not closed by this task. Other explicit outer stores are stack-relative locals. Implicit PUSH/CALL writes use the active stack. Any preservation statement assumes a valid plane disjoint from that stack, ordinary register/stack calling conventions and no external asynchronous writer.

Plane/data escape edges in the outer body include old R=[P+0xb0] to cleanup and deallocation; A to initialization 0x4c8790 (0x4c56eb), with resource and local-buffer pointers; and **ECX=P directly to 0x4c5770 at 0x4c572b**, once per positive signed second-argument count. Therefore a disjoint allocation assumption alone cannot close this callee.

## First exact unresolved edge and path cases

If the first argument is null, 0x4c55c1 falls through to RET 8 at 0x4c55cc without any helper call or plane store: P+8 is preserved on that path. If it is non-null, 0x4c55cf loads R=[P+0xb0]. For R!=0, 0x4c55d9 sets ECX=R and 0x4c55db (`e8 20 34 00 00`) calls 0x4c8a00.

Cleanup saves R in ESI (0x4c8a01), then loads Q=[R+4] at 0x4c8a03. If Q!=0, 0x4c8a0a loads EAX=[Q], 0x4c8a0c pushes 1, and **0x4c8a0e `ff 50 04` calls [EAX+4]**. The next exact work is to bind R/Q provenance and that vtable slot, excluding P aliases and reviewing the bound target's writes. No target is guessed from nearby allocations. If Q is null, later analogous calls are 0x4c8a23 via [[R+8]+4] and 0x4c8a38 via [[R+12]+4]. Cleanup also zeroes R+4/R+8/R+12 at 0x4c8a11/26/3b after their non-null calls. Without a disjoint R/P layout proof, these relative stores are alias gaps, not proof of actual plane modification.

For R==0, cleanup is skipped. Provided [P+0xc] is valid, either its +8 field being null (RET at 0x4c5614) or its +0x24 field being null (RET at 0x4c5627) gives another no-helper/no-plane-store path and preserves flags. All remaining paths reach allocation at 0x4c56a4. Its wrapper calls 0x4999b0 at 0x4e7b3b and, on allocation failure, can call unresolved **ESI at 0x4e7b5c (`ff d6`)**, sourced from global 0x4fff00 or thread-data+0x28 via 0x4f3329. These helpers were not expanded. Deallocation 0x4e7b69 forwards to unexpanded 0x499a80 at 0x4e7b6d. The later initialization and direct plane-receiver record reader also remain open. No success/failure return classification from those calls implies flags preservation.

## Checks and limits

SHA/size, PE mapping, original row bytes, contiguous coverage and local branch checks passed. These are static readback checks, not tests or guest execution. No code/test changes, build, game/browser/WASM/replay, benchmark, download, worker, Boat operation or original/media copy occurred. The earlier 0x4c49f0 whole-dword preservation proof is used as prior evidence and was not repeated. The descriptor note's full selected-plane conclusion remains conditional.

The first evidence-script invocation stopped at its material-write disk guard (5,956,960,256 bytes), before opening the EXE or writing listings. Read-only validation continued as authorized. After recovery, the same inspection passed with 6,042,935,296 bytes available. Initial admission was 6,046,208,000 bytes. Observations do not establish intervening free space; the 8GB cleanup target remains outstanding. Evidence is below 1MB. Publication/source identities and the owned note patch are retained in the run; result.json is written last after ownership release. No retained temporary process/resource; box ID/state/expiry/stop receipt are all null.
