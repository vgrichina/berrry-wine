# Serious Sam CPU8040 — existing-local FPU IP bookkeeping (2026-12-18)

This is Windows 98 emulator CPU compatibility/performance work. Guest memory
and input observations serve emulator testing only. Evidence is retained in
`scratch/runs/serious-sam-fpu-current-20261218T8040/`.

**Outcome: source adoption refused after main changed.** The frozen bd7 pair
passes the tests and real-game controls below. API commit6b0029ab3 changes the
canonical module and the maintained original-snapshot transport refuses it.
CPU8000 numbers do not qualify that new source. The physical06 proposal remains
identified, uncommitted WIP; only the regression and this report are published.

## Frozen bd7 source and the one proposed change

The initial strict pull selected `11257171aead32ba86a07f25efdfc3853adbdcbc`.
Main subsequently advanced to `bd7ca9da0c95d447154daf16b2a616b2affe54ff`.
All 162 WAT inputs and compiler inputs stayed byte-identical; host-side changes
were included in the fresh current-host runs. A new canonical control compile
and locked candidate full build reproduce every authenticated module byte.
Later KKnD2/TinyCC/Lua documentation commits change no consumed runtime input.
The worker edits the physical `src/06-fpu.wat`; other owners' WIP is excluded
from canonical compilation and execution by an audited Git source view.
Current compiler facts locate `th_fpu_mem_ro` at function 1094. Its existing
`$g` has no use before the group assignment. Save the original IP there after
the eager base-register load, advance IP by four, then read the displacement
through saved IP. Preserve the existing group assignment immediately afterward.
The function retains eight i32 and two f64 locals. The extra-local 7116 encoding
is rejected. No other function, global, layout or optimization is changed.

The production-handler regression covers two base-load faults, three
out-of-bounds displacement loads including wrapping IP, and an aliased
base/displacement word followed by the correct FLD group. It verifies fault
ordering, unchanged FPU state on traps, IP and resume-IP behavior, and the
successful 1.25 load. Both freshly compiled control and candidate pass all six
cases. The test is discovered in the unit tier and has no scratch dependency.

## Exact measured-module authentication

Fresh raw control/candidate are
`7b44bfee1a637556d41bf16ff22024499370607ba3c8d6c47a805e35a062d8a6` /
`a92fc378e1494defd512d6ed1e4c08ef40082cf28781846f1c39171cf82c9957`.
Fresh named modules are
`225c6d8279a5e95b89492ebf487bad873df234c769fa3c255a17bbc568abcb7d` /
`8f61eb25277ff8fb8df06fea4a7fa543eb4a6548006dbacb1ccd0169a475b55a`.
Actual named modules and compiler facts were durably retained and cold-read
before another build. Maintained cross-build tooling proves sole changed body
1094, identical non-code sections, and identical local declarations.

The frozen bd7 supported execution twins are **every-byte identical** to measured
control `7712222ef9379cc58279ba2c648f8ab67052bbe376ce87543016195cc06b1fc1`
and candidate `6779c73449d3754e7d92892c72e56dc8d469ca1dd7cc56e984bd7d193e01ee11`.
Current preparation of each fresh named module reproduces that exact twin.
Original6900 preparation reproduces `a79df464bfc9b17ff5544e78e1d3b52896409c3f635b82b3593103c640465a07`;
original-to-control declares only already-landed sampler function 8335, while
original-to-candidate declares 8335 and 1094. No META rewrite, loose match,
FP normalization or source-similarity inference establishes identity.

## Narrow measured scope

The complete CPU8000 fixed experiment has 60 fresh C/V/exact-byte-null samples:
five repetitions for both V8 and SpiderMonkey, each with all-thread and
main-thread coverage. Its original 450-batch Karnak workload retires
84,654,105 blocks in 8,908 run calls with 128 presentations. Complete state,
raw globals, FP99, native HOST/API/GPS/PNG and fixed-work evidence remain bound
to the original measured modules. CPU8040 authenticates the literal retained
receipts and the twenty original backcopy inventories and final 21-inventory, 976-artifact recovery journal before reusing them.

| Engine/coverage | Control median instructions | Candidate median | Reduction |
| --- | ---: | ---: | ---: |
| Node24 V8 all threads | 568424799676 | 568179664835 | 0.0431253% |
| Node24 V8 main thread | 566762032124 | 566518729342 | 0.0429286% |
| SpiderMonkey 163 all threads | 876564364089 | 876076901699 | 0.0556106% |
| SpiderMonkey 163 main thread | 876564554976 | 876077664072 | 0.0555454% |

Every candidate sample is below every control and null sample within its
engine/coverage group, with improvement exceeding arm spreads and absolute
null shift. These are retired user-instruction reductions on this workload.
They establish no elapsed-time, CPU-time, FPS, ARM64 or broad-corpus gain.
No sample topups or new quiet experiment are used.

Actual measured Node24 Liftoff entry changes 19→15 instructions and 11→9 memory
instructions, image 9664→9600 bytes. Hot TurboFan entry changes 11→10, with five
memory instructions, 8896-byte image and 0x80 frame unchanged. SpiderMonkey 163
Ion changes 17→15 instructions, 11→10 memory instructions, 7149→7141-byte image,
with 0x60 frame unchanged. Original complete native images and process custody
remain in the authenticated CPU8000/7236 evidence; synthetic predecessor
captures are not substituted for them.

The retained CPU6960 census attributes 72.679020% of sampled Wasm time to
software-raster families and 38.665900% to sampler work, versus 9.406184% to
x87. Software raster/sampler work is the next dominant opportunity requiring
its own current profile and native evidence. CPU8040 adds no second lever.

## Validation and publication

All 400 original x87 sequences run in both modes on both modules (1600
executions), with complete same-tier control/candidate state equality. The known
case 376 fast/slow discrepancy is unchanged. Raw FPU-state, fault-order, MMX
alias/image and x87 compare/unordered/fscale caller tests pass on both arms.

The Node24 locked serial full build passes all 55 processes and compiler/layout/
data/budget gates; actual raw and named outputs reproduce the exact candidate
above. Actual compiler facts and modules are cold-retained before another build.
The diagnostic concatenation is regenerated every byte from 161 canonical inputs
and the sole owned Git patch before its redundant generated copy is retired.

The first build failed before compilation because the own Git source loader
exposed three untracked peer review steps through physical directory listings.
That inconsistent source view, its failed closure and exact loader version are
retained. Canonical review enumeration and canonical streams repair the loader;
the unchanged census then reports 488 boundaries and the fresh full build passes.
No maintained census, review, runtime or peer source is edited to repair it.
Metadata-only output-buffer and mock-harness syntax preflights are also retained;
none ran a guest or performance sample.

Fresh bd7 current-host Sam passes maintained A/C/R on both arms and exact C/V
comparisons: all six actual processes close normally with BOTH_EOF/no leaks.
All 512 MiB and all 7,003 raw globals per actual instance match at
START/MARK/END; raw FP99 observations at every crossing, complete census and
snapshot reports, every non-META endpoint chunk, HOST/API/GPS, literal PNG
and the original fixed work match. Both full continuations in each arm have
1,224,726 FP observations. The complete original qualified6900 endpoint and
PNG also match under the unchanged maintained authority-bijection policy.

Two corpus setup failures remain explicitly retained. The first control was
refused before restore because the own harness omitted the original7136
private D3D renderer INI fixture. Maintained INI application now reproduces
the exact clean-file SHA and size in both qualified seeds. A separately named
control then restored all four instances and executed the guest workload, but
endpoint writing rejected a reference envelope used as a raw page dictionary.
The documented existing raw files now serve only as immutable storage
dictionaries; the original qualified7136 endpoints remain the acceptance
authority. Full maintained write/readback preflights reproduce every original
encoded byte, including META, and every decoded chunk. No raw capsule or media
copy, META rewrite, mask or comparator relaxation repairs either failure.
Each failed scope closed with BOTH_EOF/no leaks; candidates never started there.

The fresh qualified D3D-null corpus control and candidate both pass A/C/R.
All six processes close with BOTH_EOF/no leaks. Complete C/V and original7136
non-META endpoint state, HOST/API/GPS, literal PNG, full 512 MiB and every raw
global in four actual instances match. Each full scope executes 5650 run calls
and 485513056 blocks, with 977370 FP99 observations and zero crossing throws.
The original fixed presentation denominator is 1052.

Null-renderer census presentation callbacks are zero. The actual emulated
presentation counter is independently authenticated from compiler fact
`$present_frame_ends` (global4551), export thunk18093 and its exact callee16957
in both executing measured twins. Already-captured START/MARK raw globals show
486→1538 in instance0 and zero in the others, proving 1052 native presentation
events. The comparator retains the zero callback observation separately; no
captured summary, observer, endpoint or raw value is rewritten. Its initial
metadata preflight expected a direct getter, then verified the current compiler's
exact export-thunk/callee pair. No guest rerun repairs this metadata expectation.
The old7136 FP observation count is not substituted for current coverage.

The fresh qualified OpenGL-null control and candidate also pass all six actual
A/C/R processes and the same complete C/V/original7136 state and PNG checks.
Each full scope has 5645 run calls, 484208516 blocks, 1085 native presentation
events and 742106 FP99 observations. Both routes retain zero null-renderer
presentation callbacks separately. All worker exits/awaited joins, BOTH_EOF,
finite supervision, RAM/disk floors and actual tracked-process absence pass.
No elapsed-time or corpus performance result is inferred from these controls.

## Precise current-main incompatibility and closeout

After the running corpus checks, API commit
`6b0029ab3cbfdfd9000ab6f68583ca67d059a051` landed on main. A separate fresh
canonical control and sole06 candidate were compiled under the shared build
lock. Actual named modules, supported twins and full compiler facts were
cold-retained before any further build. The current raw control/candidate are
`b30859a3645f7c0a5eada8b0962442644603c950db96b38aa75f716797cc6000` /
`f233960b86aab999b0142279095d3b57d190032869c655cec553c12639322748`.
Their supported twins are
`d4c52179fdb8d27aced771ec473485aeb7dc4fb3aba5d525f3f7e3a99f143880` /
`8e9cb6f8babddafbd89670143215b7e9187ec8fa7351c8ee034f233db32779eb`.
Neither equals measured771222/6779. Maintained cross-build tooling still proves
that the new C/V pair differs only at function1094 with unchanged non-code
sections and locals. Both pass the six-case production fault-order regression.

The supported module function count changes 18537→18539. Comparing either
measured twin or the original6900 prepared module with its current counterpart
fails the unchanged maintained gate:
`crossbuild: ABI/table/layout/global/custom section mismatch: 3`.
Other changed non-code sections are6,7,9,11 and the custom section; global count
remains7003. This is a demonstrated incompatibility of current source with the
authenticated retained execution/restore transport, not evidence of an FPU
functional regression. No META rewrite, index correspondence guess, masks,
normalization, old failed endpoint or source-similarity argument repairs it.
`post-api-current-source-incompatibility.json` records the exact bodies,
structural pins and all four maintained refusal receipts.

The permitted incompatibility closeout is taken. No06 source change is
committed and no CPU8000 measurement is assigned to post-API main. The owned
physical proposal and exact source patch remain unadopted WIP, as coordinated.
The tracked six-case regression is published after also passing on both actual
post-API modules; its original unit-tier discovery and no-scratch dependency
remain valid. Fresh post-API real-game/performance qualification is unearned.
No new quiet box or performance sample was started. Owner priority subsequently
closes this small lever and directs future CPU work to larger game bottlenecks.

The final audit authenticates all original60-sample/native/976-artifact receipts,
the separate fresh current modules, 24 successful frozen-runtime source logs
covering148 consumed files, and23 closed supervised scopes. Three failed
scopes remain explicitly failed; pre-process resource refusals stay distinct.
Original recipe.json/recovery.json and targetMet:false are unchanged. Git and
owned patches are the source archive; exact compressed modules/facts, retained
logs, selected original PNGs and recovery recipes stay in the ignored run.
No media/raw capsule copies, deployment, worker spawning or new boxes occur.
New box ID/state/expiry/stop/delete are all null. Final publication, Telegram,
ownership release and closure receipts precede result.json, written last.
