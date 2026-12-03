# Claw plane indexed-write address, 2026-12-03

**The store at 0x4e6c78 is a backing-array write, not a fixed S+0x14 field store. Its overlap with P+0xb0 remains UNKNOWN.** The loader supplies a signed-byte index with no proved nonnegative bound; the null-backing resize obtains its pointer through allocation code, but neither a live disjoint allocation nor sufficient backing bounds are established. This original-demo disassembly is compatibility engineering for the Windows 98 WebAssembly emulator. It proves no runtime clobber or preservation.

## Identity and evidence

Original `test/binaries/candidates/captain-claw-demo/installed/clawdemo.exe`: 1,227,776 bytes, SHA-256 `16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376`. Code VA maps to file offset VA−0x400c00, checked by the PE mapper, not an emulator region base.

Evidence: `scratch/runs/20261203-claw-plane-indexed-write-address-static/`. `inspect.cjs` rechecks **259 retained constructor/loader/resize rows** directly against the original and checks **161 newly listed rows** (345 requested bytes). Exact half-open new spans are **4e7b2d..4e7b69 (60)**, **4999b0..499a75 (197)** and **499af0..499b48 (88)**; padding in the second span is charged. Exploratory requests 4999b0..499a33, 499a20..499a80 and 499af0..499b50 were subsumed by these bodies except padding 499a75..499a80 (11 bytes) and 499b48..499b50 (8 bytes): total unique requested coverage **364 bytes**. Those padding bytes are not used in the argument. `disassembly.txt` retains the complete semantic bodies; `inspection.json` retains original bytes, contiguous coverage, checked relative transfers/local branch boundaries, import join, input hashes and Git revision. No broad caller census was performed. Source pins include `lib/pe.js`; objdump decodes the retained original, not emulator output. A failed exploratory attempt to read a nonexistent `readPE().imports` property produced no import conclusion; the retained script instead parses original PE descriptors/thunks.

## Caller to destination

Let P be loader ECX saved in EBP at 4c43f5; S=P+0x9c. Retained constructor 4c437b/4385 initializes S through 4e6acb with backing D=[S+4]=0, size n=[S+8]=0, capacity c=[S+0xc]=0 and growth [S+0x10]=0. Separate 4c439b `89 be b0 00 00 00` initializes T=P+0xb0=S+0x14 to zero. This is initialization, not proof those values survive to this call.

The loader requires input-header DWORD[H]=0xa0 (4c43ea..4408). It reads N=[H+0x7c], starts loop local k=[ESP+0x14]=0 (4c4418..4422), and enters if unsigned N>0. After each iteration 4c44ad..44bb increments full DWORD k and loops while unsigned k<N. There is **no N<=128 check** in this retained loop. Scanning the input string changes ESI separately; k counts iterations, not scanned byte positions. The local token writes at 4c4459 and terminator at 4c4469 have no explicit local-buffer capacity check in this span; valid token/string/stack storage is another precondition, not proved by the loop test.

For a nonempty token (4c4467/446e), 4c4473 takes the address of output local [ESP+0x10]. After pushing that pointer and the token pointer, 4c4483 initializes the same output to zero at [ESP+0x18], and 4c448b calls 4e78f4. Retained lookup evidence says a found node supplies DWORD[node+0xc] through this output; a miss leaves zero. No boolean-result test intervenes before the next call. Lookup internals are not expanded again here.

| Original instruction(s) | Proven argument/data edge on ordinary continuation |
| --- | --- |
| 4c4490 `0f be 4c 24 14` | i=sign_extend_8(low_byte(k)), always -128..127 at this instruction |
| 4c4495 `8b 44 24 10`; 4499 `50`; 449a `51` | v=lookup output, push v then i; v is not assumed nonzero |
| 4c449b `8d 8d 9c 00 00 00`; 44a1 `e8 b2 27 02 00` | ECX=S; call 4e6c58(S;i,v) |
| 4e6c59 `8b 74 24 08`; 6c5e `8b f9` | ESI=i, EDI=S |
| 4e6c60 `3b 77 08`; 6c63 `7c 0b` | signed i<n skips resize; no independent i>=0 test |
| 4e6c65..6c6b | otherwise call 4e6b35(S;r=i+1,gArg=-1) |
| 4e6c70 `8b 47 04`; 6c73 `8b 4c 24 10` | reload D=[S+4] after resize, v from second argument |
| 4e6c78 `89 0c b0` | DWORD[(D+4*i) mod 2^32]=v; RET8 at 6c7c |

Popping EDI at 6c77 does not change EAX=D, ESI=i or ECX=v used by the store. v is the lookup payload, not the resize/allocation return value. These joins assume ordinary calling conventions, valid stack and normal helper returns; no execution demonstrates them.

## Direct null-backing resize and bounds

4e6b35 skips the growth-parameter update because gArg=-1. If r=0 it takes the earlier free-like path, not 4e6b75. For r!=0 it reads D at 6b68; only D=0 reaches 6b6f..6b75. EBX becomes B=(4*r) mod 2^32 and is pushed to **4e6b75 -> 4e7b2d(B)**. On normal return A=EAX, 6b7b publishes [S+4]=A; 6b7e/7f/81 pass (A,0,B) to **4e6b82 -> 499af0**. 6b8a sets c=r and 6bb6 sets n=r. The outer store then reloads D from S; equality D=A additionally requires that the fill and intervening effects did not overwrite [S+4]. Publication before fill does not itself prove that separation.

499af0 is now decoded, rather than called read-only by name. It fills B bytes with the low byte of its second argument, using leading byte stores 499b13, aligned REP STOSD 499b31, and trailing byte stores 499b37; B=0 exits without a destination write. This describes ordinary flat-segment, forward-direction (DF=0), valid-address execution. The caller does not establish DF in these spans. With those preconditions its destination range is [A,A+B), with x86 wrapping where relevant. It preserves ESI/EDI under ordinary nonoverlapping stack assumptions and has no nested call. It can affect the header or T if that range aliases them: it is not an alias proof.

From i alone, r lies in -127..128. **Conditionally n>=0 and resize taken imply 0<=i<=127, r=1..128 and B=4..512**, so i is within an r-element allocation if such an allocation actually exists and survives. For this conditional direct path the store covers its final DWORD [A+4*i,A+4*i+4), ending at A+B. These conditions do not establish heap/object separation. Negative i can skip resize whenever i<n, including an initialized n=0: the check alone permits a write before D. Conversely no actual negative iteration is established. If n is negative, resizing can receive negative r; r=0 takes the other path, while negative r yields a huge wrapped B. No unconditional size/capacity invariant follows from one static caller or initial header values.

## What the allocation wrapper proves

4e7b2d saves B in EBX and calls **4e7b3b -> 4999b0(B)**. Nonzero EAX is retained in EDI and returned at 7b63..7b68. On zero it can obtain a handler through **4e7b4f -> 4f3329**, load [EAX+0x28], invoke it at **4e7b5c `ff d6`** with B, and retry if that handler returns nonzero. A null handler or zero handler result allows returning zero. The initial candidate handler comes from [0x4fff00]; its runtime value is unknown. These failure/helper/callback contracts remain unexpanded.

4999b0 passes (B,[0x52a580]) to 4999d0. That body rejects unsigned B>0xffffffe0, converts zero B to one, and calls 499a20 with the resulting size. Null failure with nonzero second argument can invoke **499a03 -> 4a0e20(size)** and retry; this helper is unexpanded. 499a20 rounds the size up to 16 bytes. If it is <= unsigned[0x51e784], it calls 49b780(9), **499a45 -> 49ef90(roundedSize/16)**, then 49b800(9); a nonnull result is returned. Otherwise, or on null small-block result, **499a6c** calls original IAT slot **0x530834**, joined from original descriptors/thunks to **KERNEL32.dll!HeapAlloc**, with ([0x52f3e4],0,roundedSize). This identifies an imported allocation request, not the emulator's runtime binding or its correctness. The small-block allocator, lock bodies, heap state, handlers and P's live allocation membership are not proved here. No earlier lazy-lock investigation is reopened.

## Classification and next observation

An exact-target alias requires (D+4*i) mod 2^32=T. Without alignment assumptions, any overlap of the two four-byte ranges matters (destination start T−3..T+3 modulo 2^32). This is an equation, **not evidence of reachable aliasing**. Even a fresh allocation does not exclude overlap from an invalid negative/out-of-bounds index; a nonnegative bounded index does not establish that the allocator returned a valid block disjoint from a live P. Null return is not tested by the direct resize before fill/store. Unexpanded allocation/handler effects also prevent a whole-call preservation claim.

The precise missing contract is: at this loader invocation P owns live storage containing [T,T+4); D designates a live backing block of at least 4*c bytes disjoint from it; 0<=i<n<=c (or a successful, nonwrapping resize establishes i<r<=c); stack/token storage, allocator/fill/API state and intervening effects preserve those identities and bounds. Static code establishes neither that contract nor a counterexample. Other resize branches retain their predecessor's unresolved helper effects; they were not expanded.

Next actionable emulator observation, **not run here**: in an authorized original-demo load, capture P/k/i/v and [S+4,+8,+0xc] immediately before 4c44a1, the selected resize branch, B/A at 4e6b75 return, and D/i/v/effective address plus T's before/after DWORD at 4e6c78. Correlate with live allocation extents/ownership and a T write watch over this call. One observed nonoverlap classifies that occurrence only; actual field replacement additionally needs the observed overlapping write and value consequence. No guest patch or Windows reference is required for this proposed emulator observation.

Only this new note is changed. No game/emulator/browser/native execution, build, production edits, downloads, binary copies, workers or boxes were used. Evidence is below 128KB; result.json is written last. Disk is guarded at 6,000,000,000 available bytes before material writes/git; samples do not certify intervals. Box ID/state/expiry/stop receipt are all null. Publication and ownership-release receipts are in the run result.
