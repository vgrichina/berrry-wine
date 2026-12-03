# Claw post-copy position callee preserves plane flags, 2026-12-03

**Original callee 0x4c49f0 preserves the entire P+8 dword, hence mask 0x01, on every normal returning path.** This closes the first callee gap in [the descriptor binding note](claw-action-descriptor-flags-binding-20261203.md). It does not establish preservation through the remaining loader: the next unresolved edge is the optional **0x4c475a → 0x4c55b0**, with ECX=P. No historical camera, floor, descent, landing or captured-viewport geometry follows.

This static disassembly supports original-game compatibility in the Windows 98 WebAssembly emulator. The original executable was read in place, never executed or copied. Descriptor/header/count work was not repeated, and no REZ read was needed. Evidence: `scratch/runs/20261203-claw-postcopy-callee-after-recovery/`. Reproduce the bounded readbacks with `node scratch/runs/20261203-claw-postcopy-callee-after-recovery/inspect.cjs`; this invokes objdump and checks file bytes, not guest execution.

## Original identity and boundaries

Input: `test/binaries/candidates/captain-claw-demo/installed/clawdemo.exe`, 1,227,776 bytes, SHA-256 `16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376`. PE32 ImageBase=0x400000, .text RVA=0x1000/raw=0x400, so code file offset=original VA−0x400c00. These are original guest VAs, not emulator memory addresses.

The retained byte-verified intervals are [0x4c49f0,0x4c4bd4) (484 bytes, 172 instructions), helper [0x498360,0x498387) (39 bytes, 15 instructions), and caller tail [0x4c4710,0x4c4782) (114 bytes, 41 instructions). All 637 bytes are retained as hex in `inspection.json`, with complete decoded listings alongside. Each listing covers its interval contiguously; every local branch target is an instruction boundary inside its interval. The callee ends at RET 0x4c4bd3 (`c3`); padding and the next function are excluded.

At 0x4c473a, `8b cd` sets ECX=EBP=P, then 0x4c473f `e8 ac 02 00 00` calls 0x4c49f0, returning to 0x4c4744. The final descriptor copy at 0x4c4604..4607 is already established in the prior note and was not re-inspected.

## Exhaustive callee store and alias review

At 0x4c49f6 `8b f1` saves ECX=P in ESI. ESI is unchanged until its epilogue restore. At 0x4c49fc `8b 56 08` reads P+8 into EDX. At 0x4c4a05..07 `8b ea 83 e5 04` copies the value to EBP and masks 0x04; at 0x4c4a94..96 `8b da 83 e3 08` copies it to EBX and masks 0x08. These are register operations. Their saved stack copies at [ESP+0x14]/[ESP+0x18] are later tested, never stored back to the plane. EBP and EBX are subsequently reused for dimensions/positions, not as plane pointers.

All 20 explicit plane stores are DWORD stores at the following sites (hex VAs):

| Destination | Store instruction VAs | Original bytes, in listed order |
| --- | --- | --- |
| P+0x10 | 4c4a2e, 4c4a61, 4c4a88 | `d95e10`, `c7461000000000`, `d95e10` |
| P+0x14 | 4c4abd, 4c4af0, 4c4b17 | `d95e14`, `c7461400000000`, `d95e14` |
| P+0x84 | 4c4b27 | `89be84000000` |
| P+0x88 | 4c4b39 | `898688000000` |
| P+0x40 | 4c4b3f, 4c4b4d, 4c4b52, 4c4bab | `894e40`, `895640`, `c7464000000000`, `897e40` |
| P+0x44 | 4c4b5c, 4c4b6a, 4c4b6f, 4c4bc9 | `894644`, `894e44`, `c7464400000000`, `895e44` |
| P+0x48 | 4c4b8f, 4c4ba8 | `894648`, `894648` |
| P+0x4c | 4c4b92, 4c4bc6 | `894e4c`, `894e4c` |

None overlaps [P+8,P+12). The other eight explicit stores address only [ESP+0x10], [ESP+0x14] and [ESP+0x18] in the reserved local frame. Implicit PUSH/CALL stores also address the stack. The loader's previously established allocated plane P is distinct from this active stack frame; the result assumes that ordinary valid-object call contract, not arbitrary corrupt pointers or external asynchronous writes. There are no indirect stores, string stores, callbacks, tail jumps or hidden calls in this interval.

The only two calls are 0x4c4b1d `e8 3e 38 fd ff` and 0x4c4b2d `e8 2e 38 fd ff`, both to **0x498360**, returning at 0x4c4b22 and 0x4c4b32. The complete helper saves EBP, sets EBP=ESP (`55 8b ec`), reserves 12 bytes, temporarily changes the x87 control word, converts ST(0) to a stack-local integer, restores the control word, and returns EDX:EAX. Its only explicit memory writes are:

- 0x498366 `9b d9 7d fe`: WORD [EBP−2], saved control word.
- 0x498372 `66 89 45 fc`: WORD [EBP−4], temporary control word.
- 0x498379 `df 7d f4`: QWORD [EBP−12], converted integer.

It has no call or jump and does not change ESI; `c9 c3` at 0x498385 restores EBP and returns. Its EBP is its own stack base, so none of these writes aliases P+8. No assumption about an unresolved CRT implementation is needed. The enclosing callee's loops also write only the enumerated fields; termination was not proved, but no normal instruction in those loops changes P+8.

## Exact remaining edge and publication scope

After return at 0x4c4744, the loader reads D+0x8c (`8b 86 8c 00 00 00`), tests zero at 0x4c474a, and skips to success at 0x4c4770 if zero (`74 22` at 0x4c474c). Otherwise it pushes D+0x80 and the computed data pointer, sets ECX=P at 0x4c4758 (`8b cd`), and calls **0x4c55b0** at 0x4c475a (`e8 51 0e 00 00`). That callee was not inspected: its potential writes to P+8 are the next exact unresolved edge before the loader's flag selection. No full Action runtime-binding claim is made.

The inspection checks original SHA/PE mapping, contiguous instruction coverage, exact original byte rows, local jump boundaries, the two call targets and the manually reviewed exhaustive store list. No tests, build, game/browser/WASM execution, benchmark, download, worker, production edit or Boat operation occurred. This note alone is publishable; earlier foreign WIP remains untouched. Git identity, owned note patch, publication receipts and disk observations are retained in the run; `result.json` is written last. Disk admission was 6,075,154,432 bytes available, above the 6,000,000,000 floor; intervals between observations are unproved. Evidence is below 1MB. No temporary resource or process is retained; box ID/state/expiry/stop receipt are all null.
