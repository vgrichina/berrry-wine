# Spelunky Classic / HD native cost, CPU7552 (2026-12-17)

### 2026-12-17 — SAME6984 native cost and coverage limits (SPELUNKY-CPU7552)

Evidence: `scratch/runs/spelunky-fold-native-cost-20261217T7552/`; full
[native/coverage diagnostic and recovery appendix](../perf/recipes/spelunky_classic/folds-6412/native-cost-7552.md).
Rehashed219 consumed pins, regenerated37 retained disassemblies exactly and
checked20 segments against four recovered native images. Only existing
`th_delphi_rtti`14629 changes. Actual synthetic Node capture is v24.18.1 /
V8 13.6.233.17-node.50: Liftoff9088→11776B, hotTurboFan13824→15424B.
Forced V8 15.7.57 is21056→22720B; SM JavaScript-C158.0 Ion5923→7537B,
frame96→112B. These are structural costs, not game CPU measurements.

Ion retains return guard/checked stack read, spills, pending/callback tests,
hot-bump/re-resolution, budget/steps/history and frame/return-address traffic
before its positively mapped direct `th_uop_enter` tail. V8 external targets
cannot be attributed from concatenated captures. Classic6984's405177 markers
prove eligible seam selection before that owner, not every accepted/running
uop landing. HD count and both games' actual-game SM tiers remain UNKNOWN;
SAME6984 actual-game Node tiers are missing too. Neither static compilation nor
the3680 synthetic live markers establishes helpers callable inside active uop.

Next: on unchanged SAME6984 and supported retained original argv, distinguish
fold completion/resolved470/owner acceptance/decline/execution per thread and
capture actual executing tiers before changing continuation glue. Complete
original memory/globals/FP/API/GPS/PNG/blocks and quiet C/V/exact-null gates stay
OPEN. No new game/compile/box/slot, timing/FPS, second candidate, adoption or
deployment.7492/7516/7544 WIP preserved;7544 launcher1SIGTERM/finalEMPTY/
resultABSENT/senderUNKNOWN remains failed/unknown, with no explicit automatic
review rejection observed. Documentation only; box fields all null.

### 2026-12-17 — SAME6984 HD coverage remains unknown (SPELUNKY-CPU7552)

Evidence: `scratch/runs/spelunky-fold-native-cost-20261217T7552/`; see the
[paired native/coverage appendix](../perf/recipes/spelunky_classic/folds-6412/native-cost-7552.md).
7148's exact original HD26000 native C/V A/C/R,512MiB/all7003 cells/three
instances,107 presents/164396 APIs and HOST/GPS/API/PNG proofs authenticate.
Their pinned source/module/argv and raw control snapshot bases are preserved;
candidate bases retain nested recovery recipes. No new original was launched.

The identical SAME6984 module has paired Node24 synthetic LF/hotTF and forced
SM Ion disassembly; this establishes structure, not actual HD hot code.
Receipt engine is Node v24.18.1 / V8 13.6.233.17-node.50, SM JavaScript-C158.0.
Ion helper5923→7537B/frame96→112B retains checked return, spills, hot-bump,
bookkeeping and a mapped direct uop-owner tail. Actual HD fold-entry/owner
acceptance counts and actual-game Node/SM helper tiers remain UNKNOWN.
Classic405177 seam markers and synthetic3680 live markers do not fill HD gaps.

Next exact diagnostic separates completed fold/resolved470/accepted landing/
decline/uop execution on unchanged candidate and supported retained originals.
Inside-uop callable helper/correct-return scope and full memory/globals/FP/API/
GPS/PNG/blocks, both-engine quiet C/V/exact-null/gain/HD≤1% gates remain OPEN.
No timing/FPS, new compile/slot/box, second lever, adoption or deployment.
7492/7516/7544 WIP and failed scopes remain untouched; no interrupted Host/native
callback integration was retried. All box fields null; docs-only publication.
