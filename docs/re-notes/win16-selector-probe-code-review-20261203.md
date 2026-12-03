# Selector-aware ValueProbe source review

Reviewed **fc0960688985cdc64a6da2fb41517c36e676e6df**, including its parent diff,
against original source declarations at that same commit. No demonstrated
defect in its documented bounded, table-based diagnostic read contract was
found. This reviews Windows 98 emulator guest memory diagnostics for game
compatibility. No original game, WASM module or browser was executed.

## Source-backed findings

- **Export contract.** `src/08c-ne-loader.wat:108–142` defines selector-to-index
  as unsigned `>>3`, and exports **index-taking** base and limit readers. Base
  rejects index zero, loader scratch `WIN16_SEG_MAX`, and indices at/above
  `WIN16_SEL_MAX`; limit rejects scratch and the upper bound. ValueProbe rejects
  null indices before calling both. Bounds are declared at
  `src/01-header.wat:4060–4066`; pooled selectors above the original segment
  range remain eligible. The table stores a byte count at descriptor +4.
  `src/09e-win16-api.wat:1720–1723,6073–6084` independently confirms byte-size
  semantics. Therefore `off + width <= limit` accepts the final byte without
  permitting an extra byte; zero size cannot supply any supported scalar.

- **Malformed selectors and validation limits.** `lib/value-probe.js:134–149`
  rejects nonintegral/negative/over-16-bit values, indices zero, zero bases,
  absent/throwing exports and spans exceeding the exported byte size. It does
  **not** require low bits `111`: values `0x10` through `0x17` address the same
  live entry. This matches the emulator's general `win16_far_to_guest`
  (`src/08c-ne-loader.wat:144–147`), segment-register load
  (`src/05c-seg16-ops.wat:71–74`) and LAR lookup (lines 284–296). It is not the
  stricter `win16_bridge_selector_valid` (`src/09e-win16-api.wat:866–887`), which
  checks canonical form, bridge arena, flags and segment class. Registry-owned
  global spans add allocation identity checks (lines 4009–4034). A readable
  probe value consequently does **not** certify a valid bridge argument,
  canonical selector, code/data rights, allocation lifetime or ownership.
  Applying the bridge predicate here would also exclude legitimate general
  table entries, including standalone index 1 and pooled blocks.

- **Arithmetic and nesting.** Literals retain their magnitude until evaluation.
  Checked selector/offset expressions reject unsigned overflow and underflow
  at each `+`, `-`, `*` and left shift, before later masking could hide it
  (`lib/value-probe.js:130–170`). Bitwise operations retain existing unsigned
  semantics and five-bit shift counts. Entire scalar spans must fit 64KB;
  base-plus-offset-plus-width is checked in JS before translation, including
  the last addressable guest byte. These bounded integer calculations are
  exact; a multiplication large enough to lose integer precision already
  exceeds the permitted u32 range. Nested flat/segmented loads preserve the
  checked context. Flat top-level arithmetic intentionally retains wrapping.
  Segmented f64 is rejected by the parser. Larger DPMI descriptors remain
  limited to their first 64KB by this syntax; this is not a general 32-bit
  segmented-address evaluator.

- **Passive translation and cross-page reads.** CLI wiring at
  `test/run.js:114–120,7241–7243,11715–11718` supplies `mem-utils.g2w` with the
  current image base and buffer. `lib/mem-utils.js:136–153` performs direct,
  DIB, then packed-PTE translation without guest mutation; sparse misses with
  a complete table return `0xf0`. ValueProbe translates **each byte**, rejects
  zero/sentinel/noninteger/out-of-buffer translations and assembles little
  endian scalars (`lib/value-probe.js:107–132`). It handles nonadjacent backing
  pages and refuses a missing tail rather than reading a neighboring slab or
  zero sink. It does not call WAT `guest_to_wasm`: that export calls `$g2w`,
  whose miss and lazy paths can invoke paging/fault handling, clear the sink
  or settle a GPU surface (`src/03-registers.wat:258–293,384–420`;
  `src/13-exports.wat:1240–1241`). Passive reads do not force those updates.

- **Unknown versus zero.** Unreadable scalar bytes return NaN. Both operands
  must be finite before arithmetic/bitwise conversion, so unknown cannot turn
  into zero via `&0`, shifts or nested address arithmetic. `onTag` serializes
  NaN as `?` (`lib/value-probe.js:210–222`); a mapped numeric zero remains `0`.
  Buffer identity is refreshed before reads. These are synchronous observations,
  not an atomic multi-byte or descriptor snapshot against other writers.

## Controls and limits

Evidence: `scratch/runs/20261203-win16-selector-probe-code-review/`.
Five small review control groups load the exact committed production parser,
evaluator and JS translator from Git. A 4.1MB ordinary ArrayBuffer and synthetic
region placement exercise a DWORD across two nonadjacent PTE backings, an
unmapped later page with a poisoned sink, nested unknown propagation, mapped
zero arithmetic and selector low-bit equivalence. All pass. The fixture supplies
only one descriptor through fake exports; it neither duplicates the selector
implementation nor executes/verifies WAT exports. Those contracts were checked
statically above. The new maintained tests were read only after the declarations;
their reported 52 passes were not rerun or adopted as this review's result.

No shared source edits or tests, full build, ordered-record feature, original-game
execution, timing, snapshot, replay, download or deployment occurred. Working
source may differ from the reviewed commit and is outside this conclusion.
No claim covers live Win16 gameplay, permissions, object validity, callback
pairing, cross-instance correlation or absence of execution. The stdole32 laptop
request remains unresolved and was not retried. No box was created: box ID,
state, expiry, creation/deletion times and stop receipt are all null.
