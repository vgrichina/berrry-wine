# Deus Ex dispatch byte-range audit, 2026-12-18 (CPU8128)

**NEGATIVE at the prerequisite proof; no prototype or optimization landed.**
The fast loop's opcode domain is not restricted to compiler-produced bytes at
every entry. The owner required immediate closure if that proof failed.

Purpose: Win98 emulator CPU performance only. This audit follows the
[8104 busy-browser profile](deus-busy-browser-8104-20261218.md): 51.39% main
Worker WASM self in `uop_fast`, and a separate census of 4.33 million dispatches
per present. Neither measurement establishes a gain from removing the native
range check. No real-game improvement, instructions:u or M1 FPS is claimed.

Audited canonical main `f5119ec546ce8c1df2678c5f8475f8280e965d2a`, after pulling
main. Its `src/07d-uop-engine.wat` Git blob is
`6e35892e0936718bbbfd545c3a2e1cd8c609acbe`, identical to the canonical engine in
8104. Existing unadopted Spelunky WIP was excluded and left untouched. All source
line numbers below refer to that Git revision, not the dirty shared worktree.

The decisive entry and dispatch facts are:

- `src/07d-uop-engine.wat:6831` exports `uop_run(pc, budget)`, explicitly for
  raw host-supplied diagnostic programs. It calls the internal runner without
  checking opcode words or requiring a compiler installation/coverage lease.
- The internal runner at line 1814 selects `uop_fast_hist`, JIT dispatch, or
  `uop_fast`. Its default fast path has no intervening byte-range validation.
- `uop-fast-loop` at line 3696 indexes its table with `i32.load(pc)`.
  Indices 0..162 have explicit entries; every other unsigned i32 branches to
  `$c0`, the EXIT arm. EXIT loads EIP from `pc+4`, publishes the remaining
  budget and returns. Unsupported fullword opcodes are reachable through the
  diagnostic export and have defined default behavior.
- For example, a host-supplied word `0x101` selects EXIT today. A byte load or
  mask would select opcode 1, MOVI, which writes through the operand at `pc+4`
  and advances to another instruction. Padding 163..255 with EXIT entries
  cannot preserve that distinction after truncation. This is a source-level
  semantic counterexample, not a game-runtime observation.

Producer/guard limits: `uc_emit` in `src/07e-uop-compiler.wat:3457` stores an
i32 opcode in its IR; its check limits item-buffer size, not opcode range.
`uc_encode` copies nonnegative opcode words into the executable program with
`i32.store`. Small constants at current emission sites would be a source
census, not an all-entry runtime invariant. `uop_live` at engine line 5511
checks generation and the program-start bitmap. Those are installation/lifetime
guards, not validation of each executable opcode, and the raw export bypasses
them. No stronger invariant for all compiler paths is claimed or needed after
the direct-entry counterexample.

The existing fullword load's Wasm memory bounds and validation behavior were
preserved. No narrowing load, masking, padding, new validation pass, entry
split, or other recoding was attempted. CALL/RET, SEH and indirect-cache lanes
were untouched. The experiment stopped at this audit gate, so there are no new
V8/SpiderMonkey captures, focused prototype tests, new game seed, WARP,
equivalence result, perf-suite entry or quiet-box measurements. The 8104 inputs
and old 8064 HOST schedule failure remain unchanged. Documentation-only closure
does not claim a fresh full build.

Evidence: `scratch/runs/deus-dispatch-range-8128-20261218/`. The retained
`audit.cjs` reads the pinned Git revision, checks the decisive source structure
and models the exact fullword-versus-byte table destinations. `audit.json`
records checks and source hashes; the relevant excluded peer diff and the owned
documentation patch establish recovery from Git without a source-tree copy.
`result.json` is written last. No emulator/game process or benchmark box was
created: box ID/state/expiry/stop receipt are all null.

## 2026-12-18: separating only the direct export is insufficient

A later coordinator source audit at `bc0c4c770` checked whether the direct
diagnostic `uop_run` export could retain fullword dispatch while ordinary
threaded entries used byte dispatch. There is another relevant entry:
the exported `uop_install(eip, pc)` accepts hand-built programs. Its coverage
check calls `pending_gap` and still calls the internal installer. That installer
sets the generation, arena start bit and map entry without validating opcode
words. `uop_live` checks lifetime and placement, and `th_uop_enter` then calls
the same runner. Separating the direct-run export alone therefore does not
establish the required opcode invariant for normal guest entry.

An implementation would need an explicit compiler-provenance design covering
installation and program transfers as well. That design, its overhead and any
real-game gain remain unproved. This bounded check stopped without an engine
change, prototype, build, native capture or benchmark. The five source-structure
checks and excerpts are in
`scratch/runs/coordinator-deus-dispatch-entry-audit-20261218T1502Z/audit.json`.
They are a static audit, not a runtime equivalence test. An initial audit
delimiter mistakenly referred to excluded physical WIP; that preflight failure
is retained separately, and the successful audit reads only the pinned Git
source. Existing peer WIP, game inputs and earlier negative results are unchanged.
