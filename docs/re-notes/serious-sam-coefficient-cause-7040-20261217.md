# 2026-12-17 — Coefficient raw outcome cause7040

This is a bounded diagnosis of6992's failed coefficient gate, using fresh
process scopes and its retained module pair. The candidate remains rejected;
no production optimization, test change, mask, golden update, gameplay claim
or CPU win is made. This is Windows98 emulator compatibility/performance work;
guest binary/input/memory observations establish emulator behavior only.
Sam6968, its ownership and endpoints, and all old failure scopes are untouched.

Initial strict pull succeeded on shared main. Investigation HEAD was
`547d6a3c372a9e42ca7c9a8613f7675e19cec45b`; the retained compiler/module inputs
remain pinned to6992's `1ef245e65ef2a5797f0546cc2a80e5604140f5bf` source view.
Foreign WIP was excluded using that audited Git view and was preserved.
The tracked102824-case `test/test-gl-lod-coefficients-6916.js` and its helper
remain byte-identical to their original pins.

## Native result versus observer

On Linux x86-64, Node24.18.1/V8 `13.6.233.17-node.50`, two automatic-tier runs
of the same control module produced72 differing raw outcome words. The first
is zero-based case9755: `0xffc2468a` versus `0x7fc12345`. A fresh variant
run reproduced6992's original **control** outcome SHA256 exactly. Therefore
the different hash is not a reliable attribution to the five-byte guard edit.

Fixed Liftoff C/V streams match at every one of102824 cases. Fixed TurboFan
C/V streams also match at every case. The two tiers differ at25804 cases.
Their complete original input-plus-result hashes are respectively
`28ae2b25554f9b65ca7836dfee8c95e1db1cb71580f6c76f1f7509242999c06e`
and `d82351cc3fda5b40925021bd4c0686b702ff5bbc57f941ff72fd5d82906bc6ae`.
Those fixed-tier runs are diagnostic controls, not replacement acceptance gates.

The run-only observer retains all original coefficient loops, literal
assertions, eager faults and full512MiB/original-global hashes. It additionally
records each returned i32 in a binary tape. A separate wrapper calls the
unchanged observed sampler and stores its result inside Wasm before returning
the same i32. Every raw stored word equals its JS-visible integer. Repeated
automatic control runs still differ with this wrapper. The difference is
already present inside Wasm; JS hashing, serialization and float conversion
do not manufacture it.

Actual Node jitdump and compilation traces identify coefficient sampler8335
in both Liftoff and TurboFan. The observed sampler's Wasm body is identical
across C/V. The sole module body change remains border sampler8227. Native
captures show changed source-operand choices for FP additions between tiers;
for example, the line-derivative sum takes the U contribution first in
Liftoff (`0x477`) and the V contribution first in automatic TurboFan (`0x4a5`).
Case9755's fixed-tier results are `0x7fc12345` and `0xffc2468a`, respectively.
No NaN exemption is granted by this observation.

## Data lifetime

`__lr_set` loads coefficient words from the integer-written tuple into Wasm
globals. The sampler reads them synchronously and returns an integer
reinterpretation of its local rho. The reference call follows that captured
result. The next case overwrites the tuple and coefficient globals; original
result words survive only in the streaming digest. The later eager-fault cases
overwrite coefficients again before the final memory/global hashes. Equal
final memory and globals therefore cannot prove equality of earlier returned
words. The harness has fixed512MiB memory and disables guest thread creation;
the actual native Worker construction observer records no Workers.

## Boundary and recovery

Both historical hashes were reconstructed exactly from the original102824
generated inputs and the fixed-tier raw streams. Control matches a Liftoff
prefix with first differing TurboFan result at index9845; variant matches
one with first differing TurboFan result at9667. The inferred transition
windows are9840..9845 and9666..9667. These bound the first changed result;
the old processes did not retain native install timestamps or raw row tapes.
The new files are explicitly **reconstructions**, not claimed original captures.
Their complete original input-plus-result SHA256s match respectively
`8ba8a66d9bfd6e8038249a60767dc79b15a46293fe7d148bf0b63074735cc14f`
and `ac24789a630c6943bc2c540b713cd98da288c1eb73d960338724ae1bbe6e7964`.

Exactly44 historical reconstructed rows differ. The first is zero-based9667
(one-based9668), control `0xffc23456`, variant `0x7fc12345`. It uses line1,
unit1, XY `(1,-1)`, directions `3f800000,3f000000`, and these U/V/Q words:

```text
00000001 ff823456 3e800000
3e800000 40000000 7f800000
80000001 7f812345 ffc2468a
```

`reconstructed-historical-differences.json` retains every differing row and
both raw words. The reconstructed binary tapes retain every case, including
all equal rows. A one-bit result corruption was rejected by both the full
original hash and the raw row comparator. No payload was masked or omitted.

The unchanged tracked test was also run directly: automatic control/control
hashes differ again; all fixed-tier C/V hashes match their corresponding
observer hashes exactly. Thus adding the binary tape is not the source of
the underlying instability.

The decisive same-instance control sets case9755's tuple/globals **once**,
calls the sampler through the raw-store wrapper1000000 times with no reference
calls, and records a single result change at call13367: `7fc12345` to
`ffc2468a`. Actual compilation traces show Liftoff then TurboFan for8335.
The full512MiB and all5150 original mutable raw globals match before/after,
after clearing the private sink cell. Every inside-Wasm store equals the raw
i32 export. This separates a real transient native result change from an
observer/hash/data-lifetime failure.

No maintained runtime/test/tool defect was established. Changing
automatic acceptance to a fixed tier, excluding NaNs or rewriting expected
hashes would change the requested gate and is not a repair. The original
rejection stands; snapshot qualification, original450 capture, PMU and quiet
box work are not earned.

All20 diagnostic/test children exited0 without signal. All three native
supervisor scopes closed0, no leak, BOTH_EOF; actual native Worker creation
count and join obligations are both0. ALL3 admission,4500MiB/2100000000-byte
entry floors,2500MiB/1610612736-byte continuous floors and3500ms fair handoff
were retained. No peer was interrupted. The only tracked change is this note;
there was no code commit and no full-build claim. Original failures, modules,
facts, test/helper hashes and all raw recovery bases remain unchanged.

Evidence is `scratch/runs/serious-sam-coefficient-cause-cpu-20261217T7040/`.
`initial-inputs.json` pins the original audit, modules, facts and failures;
`prepare*.cjs`, `observe.cjs`, `store-helper.cjs`, `constant-input.cjs` and
`analyze.cjs` retain the bounded diagnostic recipes. All future execution needs
a fresh run directory and ordinary admission; do not resume retired process
scopes or use their endpoints. No source tree or game media was copied.
Quiet box ID/state/expiry/stop receipt are all null; none was created.
