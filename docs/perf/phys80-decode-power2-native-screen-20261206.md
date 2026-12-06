# phys80_decode power-of-two normalization

T-d77a4343 / T-797f7d86, 2026-12-06. One untried optimization was implemented,
tested and withdrawn because all six available canonical captures are
**INCOMPARABLE** with the current build. No optimization lands; there is no
whole-suite CPU result or proof that no game slows by more than 1%.

This is Windows 98 WebAssembly emulator performance engineering on the x87
physical-register decoder. Evidence is confined to
`scratch/runs/shared-hotpath-untried-native-candidate-20261206T060039/`.

The retained rankings and prior verdicts were read before selection. The
internal uop analysis locates LDX32 first, but its previous transformations
are excluded. The concrete selected opportunity is in the SM top-15
`phys80_decode` native owner: 2,603,811,364 / 142,961,881,797 historical sample
period ns (1.821%), robust in Elasto Mania, Deus Ex and Disciples II. This
supports inspecting the decoder, not attributing that whole share to its
normalization or predicting any saving. No new census or game capture ran.
All previously excluded and automatically rejected actions remain untouched.

## Change and native evidence

The sole source edit replaced `f64.div(convert_i64_u(mant), 2^63)` with
`f64.mul(convert_i64_u(mant), 2^-63)` inside `phys80_decode`. Both full locked
builds passed. `transform.json` proves that only function 1031 changed and
all non-code sections remain identical between this control and variant.
It reconstructs the exact control module from the retained variant in memory
and checks the original SHA, avoiding an additional retained module copy.

| x86-64 engine | Control normalization | Variant normalization | Function bytes |
|---|---|---|---|
| V8 15.7.57 TurboFan | `vmulsd`, offset 0x67 | `vmulsd`, offset 0x67 | 448 → 448 |
| SpiderMonkey C158.0 Ion | `divsd`, offset 0xf4 | `mulsd`, offset 0xf4 | 384 → 384 |

V8 already folds the division. Ion has a concrete instruction substitution;
its downstream host call, spill/reload and multiplication remain. This is
native structure, not measured CPU improvement. Capture metadata records the
engine hashes, tiers, module hashes, commands and selected native bytes.
The current native engines differ from the historical profiling and quiet
suite engines; no cross-version CPU inference is made. Temporary whole-module
native dumps were removed; only the selected function bytes remain.

Control module SHA-256:
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Variant module SHA-256:
`2665c2129d9ded3b1b976ad10307120ed5cd1c729be7069935164c18f6931406`.

## Semantics

A converted u64 mantissa is zero or a finite normal binary64 value in
[1, 2^64]. Multiplication by the exactly representable 2^-63 and division by
2^63 both scale it exactly into [2^-63, 2], with no underflow or overflow.
The outer multiplication by the original pow2 bridge remains in its original
order; it is not reassociated. Zero, maximal exponent, NaN and sign branches
remain unchanged. The decoder reads no linear memory and writes no globals,
so the expression introduces no operand-alias or fault-order change.

Before the source edit, the actual control helper passed 56,640 cases covering
2,360 mantissas: binade/rounding boundaries and deterministic samples, both
signs, extreme and special exponents. Diagnostic exports were added only in
memory; all other wasm sections were checked identical. Assertions checked
bitwise finite/zero results, NaN class, exact pow2 call arguments/count/order
and zero unexpected imports. The variant passed the same fixture. These are
focused controls, not replay endpoint qualification.

Maintained real-module register-alias tests (52 cases) and pending-redirect
fault tests (26 cases) passed before and after the edit, including lazy images,
cold/cached paths, fault abandonment and successful split memory access.
Both finite supervised scopes exited zero without leaks and released their
global emulator slot. No game executable was run as a gameplay session.

## Canonical admission and withdrawal

The maintained Node 24 candidate preparation bound current source provenance,
compiler facts, shipped module and snapshot twin. The canonical plan exited 2
before replay/allocation: `red_alert_95_demo` has non-code section 2 (imports)
mismatch. An additional offline check revalidated the complete six-game
manifest and checked every original module with the maintained qualifier:

| Canonical capture | Compatibility |
|---|---|
| Red Alert 95 | INCOMPARABLE: section 2 |
| Baldur's Gate II | INCOMPARABLE: section 2 |
| Solitaire | INCOMPARABLE: section 2 |
| Heroes III | INCOMPARABLE: section 2 |
| Age of Empires II | INCOMPARABLE: section 2 |
| Captain Claw | INCOMPARABLE: section 2 |

No declaration remapping, host binding substitution or relaxed endpoint was
attempted. The strict 512 MiB memory/all-globals endpoints remain required
and were not executed for this incompatible candidate. Whole-suite before/after
CPU, speedup and the ≤1% gate are null. No quiet box was warranted or created.
Box ID, state, expiry, creation/stop times and stop receipt are null.

The first supplemental offline compatibility invocation used the default
Node lacking zstd support and failed before any runtime; its log is retained.
A separate Node 24 offline invocation completed all six checks. This was not
a replay retry or contact with a failed runtime endpoint.

The source was restored with an exact original-file SHA guard; the restored
locked build passed. Only this verdict is published. Retained recovery inputs
are Git identity, the candidate's exact binary source diff/compiler facts,
the one unique variant/base and its necessary snapshot twin, and the own
source patch. No repo snapshot, game/media copy, worker, benchmark allocation,
public deployment or final CPU measurement on the busy ops box occurred.
See `result.json` (written last) for final build/publication/ownership receipts.
