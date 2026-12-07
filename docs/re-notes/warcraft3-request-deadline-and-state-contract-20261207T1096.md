# Warcraft III: actual request deadline and state decision

The actual invocation of Game6f4e37a0 reaches the already-proved first close at Game6f4e38aa because its nonzero deadline has expired and its state is 2. This proves the local decision, not an emulator defect or the cause of missing upstream progress. No emulator source change is justified by this evidence. Original-game inspection and ordinary guest input here are Windows98 emulator compatibility engineering only.

## Executed decision

In root token4, coop-3, actual caller return EXE00440c4b, ESI is 0f8c00b0. The intercepted GetTickCount call at 6f4e3852 completes at 3857 with EAX688687358; EDI holds that actual value at 3864. The prior [ESI+124] deadline is 688640495. Signed subtraction yields 46863, consistent with the actual x86 branch outcomes.

| Game site | Actual observation |
| --- | --- |
| 3864 | Nonzero deadline; fallthrough to3866 |
| 386c | Signed difference46863 positive; fallthrough to386e |
| 3876 | Deadline store688640495→0 at0f8c01d4 |
| 3880 | Owner [ESI+100]=0f5f00b0 nonnull; fallthrough |
| 3887 | Owner+38 endpoint0f9600b0 nonnull; fallthrough |
| 3890 | State [ESI+e8]=2; taken to38a1 |
| 3898 /389f | Not executed: state<4 bypasses the comparison helper and its result branch |
| 38aa | Actual endpoint call through6f428822 completes at38af, EAX2, cleanup0 |

The observed owner+80 input at0f5f0130 contains sixteen zero bytes. Because helper6f4c3b20 was not executed in this invocation, its result is null. No helper call was forced, and neither a zero helper return nor a state-setter zero return is labelled an error. The outer request returns1. The registered13e0 callback is not substituted for the already-proved first close producer.

## Initialization and clock domain

Bounded actual initializer roots capture the following stores at the same raw request address:

| Root / instance | Actual producer and caller | Store |
| --- | --- | --- |
| token1 / main | State setter6f4ddb40, call6f4dba3d, return6f4dba42 | +e8:0→1; setter return0 |
| token2 / coop-7 | State setter6f4ddb40, call6f4dedfa, return6f4dedff | +e8:1→2; setter return1 |
| token3 / coop-7 | Deadline setter6f4ddd20, call6f4dee0d, return6f4dee12 | Actual GetTickCount688630495 + input10000 → +124=688640495 |
| token6 / coop-7 | State setter6f4ddb40, return6f4de0c7 | +e8:2→0; setter return0 |

The deadline initializer and consumer complete through the same Game6f007614 → EXE ordinal372/40e320 → GetTickCount provider. The retained clock-contract.json reconstructs and hashes the frozen runtime wiring and the exact compiled GetTickCount implementation from the compiler153 patch; it does not substitute current foreign WIP. [Microsoft's GetTickCount contract](https://learn.microsoft.com/windows/win32/api/sysinfoapi/nf-sysinfoapi-gettickcount) specifies elapsed milliseconds as a DWORD. Independent arithmetic and native positive/negative branch cases agree with the captured ISA decisions. No API/ISA contract violation is proved; elapsed values alone do not establish a timing defect.

The initializer address/value correlations span separately completed invocations and carry **no allocation lifetime lease**. They are raw-address evidence, not proof of persistent object identity. The next useful boundary is actual bootstrap/handshake progress between these observed initialization calls and the deadline callback, beginning at6f4dba3d and6f4dedfa/6f4dee0d. A matching real Windows VM reference is needed before attributing missing progress to virtual-clock speed or scheduling. Never use Wine as a reference.

## Qualification and sole original

Independent task-local native-v1 fresh and strict-restored fixtures exercise deadline zero/future/expired, state2/state4, equal/unequal16-byte comparison, null owner and null endpoint, in main and cooperative instances. Each scope retains294 records,2 root pairs and1182 instruction callbacks; guest result and enqueue/teardown counters independently agree. Scoped store mode is exactly native_store_arm(1,2,0,0,1000000). Actual import observations are callsite→completed return, without a fictitious thunk entry. All serialized query/input/PNG/atomic/save/strict-restore families were qualified before the original, including the exact433,155 gesture and decoded/reviewed native PNGs. New fixture directories alone were written.

The original used exact DIRECT0500 S1595, module SHA256 ae53031bfa42c3c98c7ad392ad1204c80c9a5ca4054dbe08586816f90fcc6f0c, immutable148 runtime /153 compiler /12 media, and0564 argv. Full512MiB memory,12×4411 globals and all19 post-host parts were proved restored before STEP. The H31072 active-v2 pair was acquired and released before admission; this task then used one slot with a finite900s queue and no preemption.

One fresh Prologue click433,155 held120, released2, followed by150 neutral advances:272 advances,1 choice,2 reviewed PNGs, finalS1867 request-error dialog. No dismiss or diagnostic snapshot. The trace retains61 records,6 completed root pairs,10 completed calls,24 branches,5 stores and1808 instruction callbacks. All66 captured code regions match relocated original PE bytes; loss, pending and unmatched counts are zero, with observers retired and no cap reached. One other non-close request was boundedly skipped. Static bytes are not presented as execution.

Both native scopes and the original quit normally with inputs UP and queue0. All owned runtime/controller/watch/publication children are joined or independently proved absent; both EOFs, gzip finish/fsync and slot release are verified. No benchmark box was created: box ID/state/expiry/create/delete/stop receipt are null. CPU/FPS are null because no valid performance measurement was taken.

## Recovery and evidence

Run: scratch/runs/warcraft3-request-deadline-and-state-contract-20261207T1096/. Principal evidence is request-contract.json, clock-contract.json, captured-code-verification.json, native-v1/qualification-review.json, preflight.json, postflight.json and all-scope-closure.json. recovery.json records exact module/compiler/runtime/media/selector recipes, relevant Git binary diffs, fixture byte reconstruction and the owned-new-files patch. Only a separately authorized future controller may use that recipe; closed endpoints remain closed. No source-tree/media copy or heavy capture was retained.

The offline initial plan target assertion and initial branch-review indexing mistake remain in offline-plan-failure.json and offline-review-v1-failure.json with their failed scripts. Corrected offline checks passed before dependent work; these were not runtime retries. Historical failures, frozen LF20320/UT input, RF0948 rejected actions and parts, and foreign WIP remain unchanged. No automatic-review rejection occurred in this task. Publication is note-only; no source build was needed. result.json is written last after recovery/publication and final closure checks.
