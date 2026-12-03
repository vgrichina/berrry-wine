# Claw loader plane-subobject side effects, 2026-12-03

**No fixed-offset direct store to constructor zero[P+0xb0] occurs in 0x4e6c58 or its conditional size-changing callee 0x4e6b35. Preservation remains UNKNOWN:** the final indexed store can overlap that location through an unresolved backing-pointer alias, and nested storage helpers remain unexpanded. This static original-game disassembly solely learns Windows 98 WebAssembly emulator compatibility requirements. It establishes neither an actual write to P+0xb0 nor whole-constructor preservation or gameplay.

## Original and bounded evidence

Original: `test/binaries/candidates/captain-claw-demo/installed/clawdemo.exe`, 1,227,776 bytes, SHA-256 **16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376**. Original PE code VAs map to file offsets VA minus 0x400c00, checked through the PE section mapper; these are not emulator region bases.

Evidence: `scratch/runs/20261203-claw-loader-plane-subobject-side-effects-static/`. `inspection.json` pins the binary, required notes and predecessor inspection/result, starting Git revision, contiguous semantic instruction rows, exact bytes and branch destinations. `inspect.cjs` reproduces the byte checks using the existing original, without binary copies. `new-disassembly.txt` retains the requested listings. All **375** predecessor retained rows were rechecked against the original; only relevant constructor/loader rows are reused here. No earlier cleanup-chain disassembly was requested or used to extend its conclusions.

Newly requested half-open intervals total **781 bytes**, below 2,048: **4e6acb..4e6c58 (397)** and **4e6c58..4e6dd8 (384)**. The entire requested ranges, including incidental neighboring code and the truncated final incidental instruction, are charged. Incidental code is unused. Complete semantic intervals are **4e6acb..4e6ae2**, **4e6b35..4e6c58**, and **4e6c58..4e6c7f**. The checks verify 305 new listing rows against original bytes, contiguous requested and semantic coverage, and relative transfer targets; every local semantic branch lands on a retained instruction boundary. Semantic rows contain no unknown instruction. The only normal returns in these three bodies are 4e6ae1 `c3`, 4e6c55 `c2 08 00`, and 4e6c7c `c2 08 00`. Ordinary returns from unexpanded calls are assumptions when describing continuation, not established helper contracts.

## Call and subobject layout

Retained constructor 4c437b `8d 8e 9c 00 00 00` forms **S=P+0x9c**, then 4c4385 `e8 41 27 02 00` calls 4e6acb. That initializer sets the vtable at S+0 to 0x500b34 (4e6acf `c7 00 34 0b 50 00`), then zeros S+4, S+0x10, S+0xc and S+8 with 4e6ad5/8/b/e `89 48 04/10/0c/08`, and returns. Its initialized header occupies [S,S+0x14); this is not a proof of complete allocation extent or lifetime. Constructor 4c4379 `33 ff` sets EDI=0 and 4c439b `89 be b0 00 00 00` separately writes zero at **P+0xb0=S+0x14**. That is immediately beyond the initialized header, not its S+0x10 field.

On the conditional next-loader boundary, retained 4c43f5 `8b e9` holds P in EBP. Following lookup RET8, 4c4490 `0f be 4c 24 14` sign-extends the low byte of the loop-index stack local to **i**; 4c4495 `8b 44 24 10` loads the lookup output **v**. Pushes at 4c4499/9a (`50`, `51`) pass v then i; 4c449b `8d 8d 9c 00 00 00` sets ECX=S, and **4c44a1 `e8 b2 27 02 00` calls 4e6c58(S; i,v)**. No test of lookup's boolean return intervenes; its initialized-zero output can be passed if lookup finds no node. The effective index is a signed byte (-128..127), not necessarily the full loop count. Actual values and valid indexing preconditions are unknown.

In 4e6c58, ESI=i and EDI=S. The signed comparison 4e6c60 `3b 77 08`, 4e6c63 `7c 0b` skips resizing when **i < signed[S+8]**. Otherwise it calls **4e6c6b -> 4e6b35(S; i+1,-1)** (`e8 c5 fe ff ff`), with i+1 formed by LEA and arguments pushed at 4e6c68/6a. After either path's normal continuation, 4e6c70 `8b 47 04` loads D=[S+4]; 4e6c73 `8b 4c 24 10` reloads v, and 4e6c78 `89 0c b0` writes **DWORD[D+4*i]=v**, followed by RET8. There is one normal exit and no other nonstack store in 4e6c58.

## Complete direct store table

S-relative fields behave as backing pointer (+4), logical size (+8), capacity (+0xc), and growth parameter (+0x10), inferred from the bounded operations below. These behavioral names do not establish C++ type identity or ownership. In 4e6b35 let r=first argument, gArg=second argument; ESI=S throughout ordinary continuations. All listed stores are DWORDs.

| Store VA and original bytes | Target/value | Branch condition or role |
| --- | --- | --- |
| 4e6c78 `89 0c b0` | [D+4*i]=v | All normal 4e6c58 continuations; D read after optional resize |
| 4e6b45 `89 46 10` | [S+0x10]=gArg | Only if gArg != -1; skipped for this loader call |
| 4e6b5a `89 5e 04` | [S+4]=0 | r=0, after 4e6b54 helper return |
| 4e6b5d `89 5e 0c` | [S+0xc]=0 | Same r=0 path |
| 4e6b60 `89 5e 08` | [S+8]=0 | Same r=0 path |
| 4e6b7b `89 46 04` | [S+4]=helper result A | r!=0, old backing D=0; after 4e6b75 |
| 4e6b8a `89 7e 0c` | [S+0xc]=r | Same D=0 path, after 4e6b82 |
| 4e6bb6 `89 7e 08` | [S+8]=r | D=0 path or existing-capacity path |
| 4e6bf3 `89 45 0c` | Callee argument stack slot = proposed capacity | Existing backing, r > signed capacity |
| 4e6bf8 `89 7d 0c` | Same stack slot = r | When r >= proposed capacity |
| 4e6c48 `89 5e 04` | [S+4]=helper result A | Growth path, after 4e6c3f helper return |
| 4e6c4b `89 7e 08` | [S+8]=r | Same growth path |
| 4e6c4e `89 46 0c` | [S+0xc]=chosen capacity | Same growth path |

PUSH/CALL/POP/RET and the EBP frame also access the active stack. No additional explicit memory-destination operation occurs in these two bodies. Under ordinary valid/disjoint stack assumptions, the two argument-slot stores do not target P. Fixed S-relative writes end at S+0x13=P+0xaf and do not overlap S+0x14=P+0xb0. The final indexed store has no such separation proof: equality **(D+4*i) mod 2^32 = P+0xb0** is a sufficient exact-target condition; overlapping four-byte ranges also matter if alignment is not assumed. No reachable runtime alias satisfying either condition was established. Pointer values, allocation disjointness and helper effects cannot be inferred from these store expressions.

## Callee branches, nested boundaries and stop

4e6b35 first optionally updates the growth parameter, then tests r=0. That path passes [S+4] to **4e6b54 -> 4e7b69** (`e8 10 10 00 00`), zeroes the three header fields and jumps to the common epilogue at 4e6c51. The helper is unexpanded; its free-like role and even normal-return behavior are not proved. This branch is included for complete normal-return coverage; it is not shown to occur in an actual loader execution.

For r!=0 and D=0, the first unresolved nested call is **4e6b75 -> 4e7b2d(4*r mod 2^32)** (`e8 b3 0f 00 00`). It returns A in EAX if it returns normally. The code publishes A in [S+4], calls **4e6b82 -> 499af0(A,0,4*r)**, and sets capacity/size to r. This is the exact next edge on the null-backing path; no allocator disjointness, failure handling or read-only contract is assumed, and 4e7b2d is not expanded.

For nonnull D with r <= signed capacity, r <= signed old size reaches the size store without another nested call. If r > signed old size, the first nested call is **4e6bae -> 499af0(D+4*n,0,4*(r-n) mod 2^32)**, where n=[S+8]. The multiply by 0x3fffffff followed by shift implements that wrapped byte-count expression. 499af0 has a fill-like call shape only; its body, write span, validity and aliases are unresolved.

For r > signed capacity, a nonzero [S+0x10] supplies the growth increment; otherwise the code derives signed old-size/8 clamped to 4..1024. It chooses the signed maximum of capacity+increment and r, with the displayed x86 wrapping arithmetic. The first nested edge is **4e6c02 -> 4e7b2d(4*chosenCapacity mod 2^32)**. After normal return it calls **4e6c15 -> 499b50(A,D,4*n)**, **4e6c34 -> 499af0(A+4*n,0,4*(r-n))**, and **4e6c3f -> 4e7b69(D)** before publishing A/size/capacity. These names are addresses, not proved allocator/copy/fill/free contracts. The helper argument expressions may themselves alias S+0x14, and none of these calls is assumed read-only or separated from P. No deeper helper is decoded.

Thus on the no-resize path the first unresolved risk is the direct destination alias at **4e6c78**. On the resize path the branch-specific first unresolved calls above precede it. Even bypassing those calls does not establish a safe backing-pointer alias. The task stops at these exact boundaries, with ordinary local branches/returns covered but exceptions, invalid memory, callback/reentry and asynchronous effects unproved.

The earlier lookup's nonzero-global lazy critical-section path remains unresolved at **4999b0 via 49b795**, or **EnterCriticalSection at 49b7ed** for an existing slot, as recorded in the predecessor. Studying this conditional next-loader boundary does not bypass that earlier uncertainty. Constructor zero[P+0xb0] through 4c55cf, actual oldR/Q identity and lifetimes, retained vptr, same-P reentry, whole P+8 alias contracts, plane selection and gameplay remain **UNKNOWN**.

Only this new factual note is published. No code change, build, tests, runtime/game/browser, benchmarks, downloads, binary copies, workers or boxes were used. Evidence is below 128KB, with result.json written last; original/foreign artifacts are untouched. Available disk is checked against 6,000,000,000 bytes before material writes/git; samples do not certify intervals. Box ID/state/expiry/stop receipt are all null. Final verification/publication and ownership release are in result.json.
