# Heap reader captured-import binding review, 2026-12-03

Two new P2 compatibility defects are demonstrated in published
`0a08309c5078f26debe2521418a52329422e3522` and corrected in this review.
This is passive Windows 98 emulator heap compatibility diagnostics. The
[selected-memory fix](heap-reader-selected-memory-binding-fix-20261203.md) and
[preceding construction review](heap-reader-construction-observation-code-review-20261203.md)
were read first. Their release-accessor and changing-memory demonstrations are
existing corrections, not new findings here.

## Findings

**Import property names differ from real declarations.** The new projection uses
`WasmSigs.parse` names, whose decoder maps each UTF-8 byte to a JS character.
The engine instead decodes UTF-8. A valid selected import `mémoire.内存` is
rejected as `selected-memory-import-mismatch`. A valid function import
`hôte.呼ぶ` is rejected as `unsupported-selected-module-or-binding`. Direct
engine construction of the exact same authored twin accepts both and initializes
the selected Memory. ASCII and literal NUL/`__proto__` controls succeed before
and after. This is a new projection regression: the earlier engine import
resolution did not use parser spelling for non-memory imports.

**Per-name caching collapses distinct declared bindings and reorders getters.**
WebAssembly permits repeated module/name pairs and resolves them per declaration,
including repeated namespace lookup. With two function imports called `env.x`,
an accessor supplies two distinct actual Wasm functions. Direct construction
retains both export identities; the published adapter silently binds the first
function twice. With function and immutable i32 Global imports both called
`env.x`, a getter supplies a function followed by an actual Global valued 73.
Direct construction succeeds; the published projection caches the function and
fails linking the Global. The separate 41-byte two-import engine control also
accepts a function then numeric 73 and rejects a single cached function.

A declaration-order control puts two function imports before Memory. The
published adapter resolves Memory first, skips repeated namespace access, and
then resolves the functions. The corrected adapter's event list equals the
engine's: module/property lookup for each declaration, in declaration order,
with original namespace receivers. Thus a stable duplicate function alone,
as covered in the earlier tests, cannot establish duplicate-binding semantics.
These are observable construction compatibility differences, independent of
quiescence, release authority, or external instance adoption.

## Correction and controls

The reader uses `WebAssembly.Module.imports` on the verified twin for real
names, kinds and order. The finite signature parser still supplies its existing
structural metadata; its general decoder is unchanged. Each declared module
has a getter on a null-prototype projection. As the engine resolves imports,
that getter captures the original namespace and property for the corresponding
declaration, then returns a plain one-property null-prototype namespace. The
Memory declaration checks its captured value against the once-sampled selected
Memory before returning that exact value to the engine. Other declarations
keep their own values, including duplicate names/kinds, with normal engine
validation. No caller keys are enumerated and no guest function executes.

Invalid non-memory namespaces retain the engine's object check. An authored
early-invalid-namespace control confirms no later getter or initialization
runs; an invalid function control confirms lookup order still agrees with the
engine before link failure. Registration errors remain bounded. The previous
release-method correction is unchanged.

The maintained reader suite passes **138** actual Memory/Global cases, adding
seven groups for Unicode Memory/function names, two distinct duplicate
functions, duplicate function/Global kinds, declaration and namespace order,
invalid function linking and an early invalid namespace. The imported functions
are tiny actual Wasm exports with trapping bodies; their re-export identities
can be compared without invocation. An initial JS-function identity assertion
was corrected because engines wrap imported JS functions. A guessed early
function-validation cutoff was also replaced with direct engine event equality:
this engine gathers later imports before rejecting that invalid function.
These were authored control mistakes, not additional production findings.

The classifier suite passes **101** cases. The exact ordinary
`flock /tmp/wine-build.lock bash tools/build.sh` passes with exit 0 and a
wall-time-only budget warning. Its log is retained with the evidence.

Evidence: `scratch/runs/20261203-heap-reader-captured-import-binding-code-review/`.
`control.cjs` reconstructs only the small authored input generator from the
recorded Git revision, loading immutable production source in memory. Its eight
groups compare direct engine and adapter outcomes, identities and accessor logs
in `before.json` and `after.json`. `engine-semantics.cjs` is an independent
two-import control. No tracked tests read retained runs. Source pins, relevant
binary Git diffs, the owned new-note patch and publication receipt are retained;
`result.json` is written last. Git remains the source archive.

Construction remains effectful and is not rollback or attachment. External
participant exclusion remains a caller premise, runtime integration/adoption
remains missing, peer ownership remains UNKNOWN, and releasePermitted remains
false. None is claimed as a new defect. These tiny controls establish import
construction behavior on the local engine, not cross-engine or gameplay
qualification. No game, browser, original binary, full-sized module, replay,
benchmark, box/key, download, fixture search, live integration, worker or rejected
action retry is used. Box ID/state/expiry/creation/deletion/stop receipt are null.
