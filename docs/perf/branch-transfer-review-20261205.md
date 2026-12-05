# Branch transfer target reuse: rejected before implementation

For **T-d77a4343 / T-797f7d86**, the single hypothesis was to reuse
`$branch_end_at`'s first `$page_resolve` result across `$bx_hot_bump`, omitting
the second lookup when `$bx_walk_hot_probes` changes. **That lookup is required
for invalidation.** No source optimization was implemented or published.
This finding rejects this particular reuse, not other branch-transfer work.

This is interpreter compatibility/performance engineering for the Windows 98
emulator. The [retained corpus profiles](corpus-hotpaths.md) motivate the scope;
their CPU samples do not measure this hypothetical change.

## Matching current native code

Run: `scratch/runs/branch-transfer-shared-perf-20261205T182537/`.
The locked full build passed. Its retained named module is
`35dd42d74b6156e51a9f858313792feb8045dfa40be65c9e2768f849e95c3f04`;
compiler facts are
`0c6ce386cd1d56f4675c34a5e20af9f40506911a7d7890c8ff6786a660c1bd96`.
`commit.txt` and `control-source.patch` identify the shared checkout's exact
build inputs, including other workers' existing source changes. The compiler
facts bind `$branch_end_at` to function 497. Source was inspected before the
hypothesis was selected; immutable-module captures followed the initial native
inspection. `inspect.cjs` reproduces the authoritative retained captures.

| Engine on x86-64 | Tier | Branch-end code | First resolve / bump / second resolve offsets |
|---|---|---:|---|
| V8 15.7.57 | TurboFan | 3,840 bytes | `0xc30` / `0xc81` / `0xca5` |
| SpiderMonkey C158.0 | Ion | 1,042 bytes | `0x113` / `0x17d` / `0x19f` |

Both retain a probe-counter comparison before the second lookup and a zero
result exit before patching or decrementing the budget. V8 spills the initial
target across the bump, then restores it only when the probe count is unchanged;
Ion uses a stack slot for the target. Thus there is a real conditional lookup
to investigate, rather than a source expression already eliminated by the JIT.
The uninterrupted EIP comparisons already reuse a register on both engines.
Native sizes include engine-generated tails/metadata and are not CPU costs.

`native.json` records versions, tiers, module identity, function indices,
capture options, byte ranges and hashes. Selected native bytes and full
disassembly for branch-end, resolve and install are retained for both engines.
V8 captures use `tools/wasm-native.js`'s `extractV8`; Ion uses its `extract`.
External call addresses in isolated native binaries are relocation-dependent;
call-site interpretation also uses the source and initial whole-module view.
No ARM64 machine was measured, and no candidate native capture exists because
the hypothesis failed the semantic check before implementation.

## Why the first pointer cannot be reused

The current call path is:

`branch_end_at → bx_hot_bump → uop_try → uop_install → page_retire_ga → page_retire_at`.

An installation retires the old decoded block. Retirement first overwrites its
header with a desk-return handler, clears its page-index extent and advances
the chain epoch. The saved pointer can still point into allocated memory, but
it no longer names the transfer that the first lookup found.

The second lookup returns zero after that retirement. Current branch-end then
returns **before** chain patching, budget/steps decrement, page-fast counting,
debug-history stores and dispatch. Reusing the nonzero saved pointer would
perform that bookkeeping and enter the rewritten header. A later desk return
does not undo the extra budget, counter and observer transitions. Checking only
whether the pointer is nonzero cannot preserve the required endpoints.

The focused `semantic.cjs` fixture adds diagnostic exports to the retained
module; every other section, including code and data, is verified byte-identical.
It calls the real install/retirement and branch-end functions, using synthetic
page entries without loading any guest executable. Both stream and descriptor
cases demonstrate a nonzero first result becoming zero after installation,
rewritten headers, cleared cover entries and an advanced epoch. Current desk
leaves budget 7, steps 0 and prior debug history intact after the retirement.
This directly tests installation's effect; it does not claim an end-to-end
compiler/game run or execute an altered branch-end body.

All **12 cases passed**: those two retirement cases; debugger, code16, yield,
breakpoint, both SBH targets and nonpositive-budget gates; and successful
transfer bookkeeping with a zero-step resume. There were zero host calls.
Pending observers and all source remain unchanged; this fixture does not add
new observer-coverage claims. The full locked build passed in `build.log`.

## Suite linkage and CPU outcome

The supplemental record is
`scratch/perf-suite/branch-transfer-review-20261205.json`; its duplicate
`suite-links.json` retains each original recipe hash, work denominator and
WASM/WARP pins. Original qualified recipes and capsules were not rewritten.

| Original recipe under `scratch/perf-suite/` | V8 candidate CPU | SM candidate CPU |
|---|---|---|
| `captain_claw_demo/recipe.json` | not run | not run |
| `cave_story/recipe.json` | not run | not run |
| `elasto_mania/recipe.json` | not run | not run |
| `caesar3_demo/recipe.json` | not run | not run |
| `deusex_demo/recipe.json` | not run | not run |
| `disciples2_demo/recipe.json` | not run | not run |

No matched A/B, full replay endpoint comparison, per-frame improvement or
regression percentage is claimed. The ≥15% median / ≤1% individual slowdown
gate was not evaluated: an invalidation-changing candidate cannot enter it.
The completed phys80-tail run supplied tooling context only; none of its CPU
receipts or retired variants is evidence here. No rejected PSHUFW/GetCaps scope
was reopened, and restored phys80 source was untouched.

No quiet box was created: box ID, state, expiry and stop receipt are all null.
The sole direct fixture held emulator slot 3 under a finite timeout; it exited
successfully and released the lock. No game, Wine reference run, worker or
public deployment was launched.
