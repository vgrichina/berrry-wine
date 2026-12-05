# AoE corrected DirectInput capture, 2026-12-05

Tasks T5c9f3a19/T797f7d86. Evidence:
`scratch/runs/aoe-corrected-input-gameplay-recording-20261205T213907/`.
Guest mouse/keyboard handling here implements the emulated Windows APIs; it does
not collect real-user input. No production source changed.

Two complete original AoE recordings now pass unchanged strict FULL replay in
V8 and SpiderMonkey. **The requested useful gameplay outcome remains unproved.**
Personally reviewed frames show selection and movement of the Hunter carrying
one food, but stock remains 255 and the carried food remains one. Neither ACKs
nor presentation counts establish gathering, delivery or a scenario outcome.
There was no third original scope and no speculative input-completion change.

## Exact correction and normal checkpoint

The retained original module is SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All 136 original input pins and matching host/layout identities passed admission.
All 303 generated regions matched its retained facts, including the 288-byte
`DI_MOUSE_INPUT_STATE` range. The export argument was derived from those exact
facts and checked against the prior correction recipe:

```text
--replay-export-scan-ranges=0-131072,128874320-128874336,134006720-134009344,129561344-129561632
```

These addresses apply only to that module. Import seed coverage includes the
retained nonzero chunks; export coverage also includes allocations. This remains
experimental bounded host-write coverage, qualified for these exact logs by FULL
replay, rather than a universal host-writer coverage claim. Source pins, dirty
patch and new-file patch retain the actual capture sources; historical immutable
identity of every installed package is not claimed.

The original normal S6402 restored without fingerprint overrides and saved again
at the actual quiet batch 6402. A second ordinary process restored that new file
and saved its recheck at 6402: all 512 MiB, all 4,410 saved globals in each of two
instances, all 19 part identities and startup PNG bytes match exactly. Both
WARP starts also match normal snapshot memory and globals, with the additional
replay call-depth global zero. An early alignment attempt inspected a buffered,
unfinished log; the retained diagnostic identifies EOF, not differing memory.
Both final alignment checks pass after END.

## Complete windows and limits

| Scope | Window | Guest time | Run calls | Main presentations |
| --- | --- | ---: | ---: | ---: |
| First | 6402–6562 | 8,000 ms | 800 | 263 |
| Second | 6402–6443 | 8,050 ms | 205 | 121 |

Both engines compare the entire 512 MiB and all 4,411 mutable globals in each of
two instances at **both** endpoints; no loose checking or endpoint repair was
used. First-window clock is 50 ms/batch with smaller ordinary block budgets for
responsiveness. The second uses the ordinary journalled 200 ms tick control and
20,000-block budget. Exact arguments, nonce/input/config journals, boundary
clocks and all-instance presentation ledgers are retained. The second continued
unrecorded to 6498; its last reviewed PNG is 6448, not 6498.

The actual Node 24 atomic persistent-nonce driver preflight proves max five
TOTAL steps/request, consumed balanced keys and both buttons, END and closed
writer FDs before ordinary quit zero and both EOFs. Earlier fixture button
assertions were superseded by `fixture-consumed/proof.json`. Missing-range
controls fail FULL in both engines; corrected controls and the actual CLI
fixture pass. Both original scopes also closed normally with END/writers closed
before quit, exit zero, both EOFs, and native receipts reporting no leaks.
Each admitted through one of three weighted global flock slots under finite
180/600/780-second bounds; disk supervision stayed above the 1.5 GB floor.

An isolated suite at
`scratch/perf-suite/aoe-corrected-input-gameplay-recording-20261205/`
passes maintained `loadRecipe`, `projectCapture` and `loadSuite` for the first
technical capture. `qualification.json` explicitly says
`canonicalUsefulGameplay:false`; this is not acceptance of the requested useful
outcome. CPU is null; no quiet box or performance claim exists. The old
failure at event 298441 and its partial log remain unchanged and EXCLUDED.
No recorder/scanner cleanup WIP, source media or prior recipe was modified.
No emulator defect was proved. The only tracked publication is this note and
its game-index link; code/build validation is not claimed.
