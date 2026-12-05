# MMX binop repeated expressions: rejected by native code

T-d77a4343 / T-797f7d86, 2026-12-05. Windows 98 emulator compatibility and
performance work. No guest binary inspection was needed.

The proposed explicit temporary for repeated narrow/extmul shuffle operands
has no demonstrated native work to remove. Fresh captures of the same current
checkout control show both optimizing compilers already share those results.
No production variant was made or committed.

| Sub | Operation | V8 TurboFan native offset | SpiderMonkey Ion native offset |
|---|---|---|---|
| 13 | PACKSSWB | `0x5ec`: one `vpacksswb` | `0x196`: one `packsswb` |
| 14 | PACKSSDW | `0x5bf`: one `vpackssdw` | `0x1b6`: one `packssdw` |
| 15 | PACKUSWB | `0x58f`: one `vpackuswb` | `0x1d6`: one `packuswb` |
| 17 | Signed widening multiply, then high halves | `0x54b–0x553`: one low/high multiply pair and unpack | `0x20d–0x215`: one high/low pair and unpack |
| 18 | Unsigned widening multiply, then high halves | `0x510–0x518`: one low/high multiply pair and unpack | `0x236–0x23e`: one high/low pair and unpack |

Each arm then shuffles that single result and extracts its low 64 bits. The
low/high multiply pair implements one widening multiply; it is not evidence
of duplicate evaluation. Explicitly naming the WAT result therefore lacks a
supported speedup hypothesis. No replacement algorithm was evaluated.

## Same-function dispatch inspection

Both engines retain the scalar equality chain: V8 at `0x15–0x1b6`, Ion
interleaved with operation bodies at `0x29–0x4d7`. The unsigned shift-family
check remains at V8 `0x1bc` / Ion `0x4eb`. V8 inlines the shift helper; Ion
calls it. These are structural observations, not branch CPU measurements.

One follow-up was inspected: move the **unchanged** unsigned `sub >= 128`
return ahead of the equality chain. That split can preserve the original
semantics, but adds a predicate to every nonshift invocation. It must retain
all high unsigned selectors' existing shift-helper behavior, and the original
log/trap for unsupported selectors below 128. A bounded enumeration of only
decoder-issued shift selectors would change that fallback contract.

This follow-up was not selected for implementation. Neither the census nor
these native captures attribute CPU to shift dispatch. Removing comparisons
on one path while adding a check to other paths is insufficient evidence of
a net gain. No operation frequency, comparison count, enclosing function CPU
or retained corpus leaf share is treated as branch cost. The census's 1.247%
V8 / 1.476% SM exclusive shares support this investigation, not a predicted
15% improvement. The dispatch opportunity remains unmeasured; it is not
claimed to be semantically impossible or performance-rejected by A/B.

## Reproduction and validation

Evidence is in `scratch/runs/mmx-binop-shared-perf-20261205T191144/`.
The locked baseline build passed. Its retained control module is SHA-256
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`,
with compiler facts, exact Git commit and binary source diff. The inspected
`mmx_binop` body is byte-identical to current HEAD source. The control includes
foreign WIP elsewhere, preserved exactly; it is not relabeled as an original
corpus module. The existing excluded PSHUFW hunk was neither changed nor
evaluated as a candidate.

Run `node scratch/runs/mmx-binop-shared-perf-20261205T191144/inspect.cjs`
to reproduce the captures using `tools/wasm-native.js` on the retained control.
V8 15.7.57 uses `--perf-prof --no-liftoff --no-wasm-lazy-compilation`;
SpiderMonkey C158.0 uses `--wasm-compiler=ion` and `wasmExtractCode`.
Both are x86-64, function index 1248: V8 2112 bytes, Ion 1394 bytes
(function segment, excluding external constant pools). Exact ranges, commands
and native binary hashes are retained in `native.json`. These are local
code-generation captures, not CPU measurements or claims about another engine
version or architecture. Temporary whole-module native dumps were removed.

The maintained `tools/mmx-check.js` independent model passed 53 operations
and 225,968 boundary/random checks on the frozen control. Maintained
`test/test-mmx-pending-redirect.js` passed 26 cases and
`test/test-mmx-x87-alias.js` passed 52 cases on that same module.
`focused.cjs` adapts only the arithmetic tool's input path, without changing
tracked tests. Maintained pack, multiply, add/sub and shift prefix fixtures
were located; their separate full decoder matrices were not rerun. No variant
exists to qualify. The focused run held one global emulator slot; it exited
and released it.

`suite-links.json` and the supplemental
`scratch/perf-suite/mmx-binop-shared-perf-20261205.json` link all six original
recipes. Recipe hashes match the frozen aggregate index; module, WARP,
snapshot, source patch, input and capture hashes were freshly verified for
each game. Original recipes, work denominators and historical qualifications
remain unchanged. No whole-suite A/B, final CPU measurements, regression-gate
result or speedup claim exists. CPU/guest-second and CPU/presentation are null.
No Boat box was created: ID, state, expiry and stop receipt are null.

No emulator source was edited. MMX commit/materialization, MOVQ identity paths,
caller state and fault ordering remain unchanged. Historical UNKNOWN results,
closed rejected actions, withdrawn scopes and foreign work remain unchanged.
