# `$uop_fast` dispatch candidate — 2026-12-02

T-d77a4343 rejected one opcode-cache candidate before performance measurement.
**No optimization landed and no speedup or zero-regression result is claimed.**
The original `src/07d-uop-engine.wat` was restored. Evidence is retained in
`scratch/runs/20261202-uop-fast-shared-optimization/` (ignored).

The [corpus census](corpus-hotpaths.md) selects `$uop_fast` by its 17.57%
equal-game V8 mean, with Heroes III 35.21%, Elasto 22.66%, BG2 8.81% and
LF2 3.60%. SpiderMonkey internal attribution remains unsupported, not zero.
This experiment selects dispatch structure, without ranking internal operations
by visit counts or substituting another function. These historical sampled
shares do not predict savings or establish the cumulative 15% goal.

## The single candidate and native evidence

After inspecting matching baseline native code in both engines, the candidate
loads the opcode once into existing local `$k` at the beginning of each loop,
passes that value to `$uop_hist_note` when enabled, and uses it for `br_table`.
It removes the opcode reload after diagnostic accounting and moves its fetch
ahead of the histogram-enable test. No operation arm, entry/exit protocol,
flags update, memory guard or service implementation changes. The histogram
helper updates private globals without modifying the program memory. No new
local, global, function, export or region is introduced. There was no second
variant.

The baseline full locked build passed. Its exact source attestation and the
isolated variant compile differ in only `src/07d-uop-engine.wat` among all
152 compiler input hashes. Binary comparison finds exactly one changed body,
current compiler-bound `$uop_fast` index **1618** (historical census index 1601
is not reused). Every non-code section and the local declaration bytes match.
`baseline-source.json`, `variant-source.json`, their Git-based source patches,
compiler facts and modules retain these identities. The variant's **full**
build stopped at the callback-ownership census: its `$uop_fast` body hash
requires a lifetime review. The foreign-owned review registry was not edited.
The separate maintained compiler invocation produced the isolated module; it
is not presented as a passing full build.

Both modules include the shared tree's foreign WIP, preserved through the
exact Git/patch/input identities; they are not clean published gameplay
baselines. In particular, the compiled DirectX input hash is
`e5fa6a0dd880ee3413005fe60f8303d8397f104c3c6c8c65aadbe45e9078427f`.
The later board identifies this as excluded GetCaps WIP. The direct-runner
test invokes no host callbacks or DirectX code; no gameplay acceptance is
inferred from it. No attempt is made to recover or exercise that WIP.

| Artifact | SHA-256 |
|---|---|
| Baseline module | `34d4c7e827dc175315dfd36f694bf61d2e6cd870b16f9355762573dc62d5a183` |
| Variant module | `e119daa9717d25987fb550af7a98a9d95b709580b32f22e4b924e71e7e5c6938` |

Compile-only captures use maintained `tools/wasm-native.js` extraction and GNU
objdump on the ops box, without running a guest or collecting CPU timings.
`capture-native.cjs baseline` and `capture-native.cjs variant` reproduce the
captures from retained modules. Each `*-native.json` records exact ELF hashes,
versions, flags, module hashes, selected code segments and capture-helper hash;
the corresponding `*-uop-fast.bin` and `.asm` retain the actual native bytes.

| Engine / tier / architecture | Baseline bytes | Variant bytes | Observed dispatch consequence |
|---|---:|---:|---|
| V8 15.7.57 / TurboFan / x86-64 | 26,880 | 27,776 | Opcode is saved at stack offset `-0x40` and reloaded at `0x12fb`; the original dispatch loads it from program memory at `0x12fb`. Additional PC spills/reloads appear. |
| SpiderMonkey C158.0 / Ion / x86-64 | 20,247 | 20,527 | Opcode is saved at `-0xc` at `0x42` and reloaded at `0x5d`/`0x65`; the original loads it from program memory at `0x65`. Operation entries additionally reload PC. |

V8 flags: `--perf-prof --no-liftoff --no-wasm-lazy-compilation`.
SpiderMonkey flag: `--wasm-compiler=ion`. V8 inlines histogram work into this
function; SpiderMonkey retains its histogram helper call. The native evidence
shows that fewer source loads do not imply less native state traffic. Code
growth and spills are structural observations, **not measured slowdowns**.
These local engine versions differ from the predecessor quiet census's V8
16.1.11 / SpiderMonkey C162.0. No result from those versions is borrowed for
this candidate; no ARM64 or default browser-tier evidence is claimed.

## Qualification refused across the full current measurement inventory

The frozen audit contains 37 suite directories: 14 `game-measurement`,
20 preparation-only and three missing recipes. All 14 measurement recipes
pass the maintained recipe loader. Each original module lacks a `name`
section. The [supported cross-build contract](crossbuild-qualification-20261202.md)
requires complete unchanged function/global identities for a general body
edit; the entry-NOP exception does not authorize this candidate.

Recipe kinds are retained declarations, not fresh source-provenance admission.
The subsequent 11:46:04 board entry independently refuses Commandos and
Homeworld because their compiled inputs include the excluded GetCaps WIP;
those two are not accepted authorized gameplay controls. This audit had
already refused both structurally, without running a replay. Their loader
success does not override the provenance exclusion.

`check-compatibility.cjs` calls the maintained qualifier's `compatible()`
pre-restore gate, rather than fabricating a full qualification receipt.
The exact matching baseline/variant pair is refused with
`general body edits require complete function/global identity names`.
The prepared current candidate also fails against **every** original capsule:

| First incompatible non-code section | Original measurement capsules |
|---|---|
| 1 — types | BG2, Caesar III, Captain Claw, Deus Ex (`deusex_demo`), Disciples II, Elasto Mania, Heroes III, Little Fighter 2 |
| 3 — function declarations | Cave Story, Civilization II MGE, Commandos, Homeworld, Pharaoh, Total Annihilation |

All 14 additionally lack names. `compatibility.json` records exact app IDs,
original module hashes, candidate twin hash and refusal messages. Layout/ABI
drift is not treated as an optimization effect. No capsule was rewritten,
renamed, recaptured or upgraded; no names were injected or qualifier rules
weakened. No replay was attempted after these structural refusals, so there is
no candidate replay-divergence result or gameplay qualification.

Preparation-only games: `aoe2`, `arcanum_demo`,
`baldurs_gate_chapters_1_2_demo`, `civ2_win16`, `deus_ex_demo`, `diablo2_demo`,
`diablo_demo`, `fallout_demo`, `halflife_uplink`, `heroes2_demo`, `mdk2_demo`,
`moorhuhn`, `nfs3_demo`, `quake2_demo`, `rct`, `simcity2000_demo`,
`starcraft_shareware`, `system_shock2_demo`, `thief2_demo`, `warcraft3_demo`.
Missing recipes at the frozen audit: `alpha_centauri_demo`,
`tomb_raider_2_demo`, `ut348_demo`. Later preparation/recipe changes are outside
this frozen audit. Similar app spellings are not merged.

Because no general-edit gameplay pair qualifies, no benchmark box was created
and no alternating A/B trials were scheduled. CPU/guest-second,
CPU/presentation, weighted corpus median, uncertainty interval and worst-game
regression are all **unavailable**, not zero. The actual-improvement and
no-game-over-1%-slower conditions are unproved in both engines, so the
candidate cannot land. The cumulative 15% target remains unfulfilled by this
experiment.

## Semantic coverage, rollback and publication

`test/test-uop-fast-entry-state.cjs` is one retained focused semantic test.
It executes the real module's exported micro-op runner without game media or
host callbacks. Both histogram modes check self-modification of the next
opcode, a service handoff, budget exit and explicit continuation, lazy flags,
and the distinction between an opcode-fetch fault (not counted) and an
operand-store fault (counted before trapping). Baseline and variant pass.
Finite native supervision retains exit-zero/no-leak receipts; each execution
takes two available common emulator slots for its 512 MiB memory plus runtime.
The test uses production default build or an explicit `UOP_ENTRY_WASM` path
and never reads retained run directories itself.

The candidate patch was retained and reversed only in the owned WAT file.
Final full locked build and focused test outcomes, exact published own-file
patches, immutable-reference verification and process closure are recorded
in the run evidence, with `result.json` written last. Only this note and the
semantic test are published; no unmeasured optimization is committed.

Box ID, state, expiry, creation/deletion time and independent stop receipt are
all **null** because none was created. No external box was operated on, no
CPU timing ran on ops, and no workers, Wine, Python, deployment or unrelated
fixes were used.
