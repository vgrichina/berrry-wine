# Caesar III message pump → city sampler, 2026-12-03

**The ordinary pump runs a frame only on its empty-queue branch.** It handles
one message per outer iteration, but consecutive message iterations have no
explicit intervening frame call. The simulation tick gate does **not** gate
the later sampler. A sampled release can also encounter UI guards before the
previously observed action block. Which ordering occurred live remains UNKNOWN.

This is Windows 98 emulator compatibility engineering of original guest-game
code; no real-user input is captured. This task ran only offline PE inspection
and authored JavaScript controls. Evidence:
`scratch/runs/20261203-caesar3-message-pump-sampler-order-static/`.
No prior process or endpoint was contacted, and no game, build, input experiment,
patch, forced call, download, replay, timing run, box or worker was used.

## Identities and evidence boundaries

Installed `test/binaries/candidates/caesar-3-demo/installed/c3.exe` independently
matches **1,343,488 bytes**, SHA-256
`d7c73f21d3837b1fc465a6035f4fea6ab5a7eddf62907c72c4dd076a5193d236`,
preferred PE base **0x400000**. All addresses below are **original PE VAs**.
For loaded base L, runtime VA = L + (original VA − 0x400000); obtain WASM
offsets through that instance's guest translation, never by assuming a region
base. This task has no loaded image or tested WASM identity. The preceding
[ordinary observation](caesar3-ordinary-cancel-consumer-observation-20261202.md)
verified its own loaded excerpts at unchanged VAs; that is historical evidence.

Static source HEAD: `2e438d55b4ff5540b199d23f320788063059dcdd`, with relevant
working-tree changes retained in `relevant.diff`. `source-pins.json` pins all
21 read inputs and owner instructions. Principal observer SHA-256 values:

| Source | SHA-256 |
|---|---|
| `test/run.js` | `226c30912859e066232edc444307f68ecf93ff7c68d3c20d40f2a71f40e13504` |
| `src/13-exports.wat` | `21741135fe0f34ebb2e1f9f36a01cc6e80567fafeafd742d8b2493f4075b1e8f` |

`ranges.json` retains bounded original bytes and hashes; `excerpts.txt` contains
aligned linear decodes, excluding the reset body. `imports.json` independently
walks the PE import descriptors; `callsite-checks.json` verifies eight `FF 15`
IAT operands and ten aligned relative CALL/JMP destinations. Xref byte scans
are candidate discovery only, not instruction-boundary proof. No conclusions
depend on decoding data or a mid-instruction prefix.

## Ordinary pump and frame entry

The loop at **0x415a01–0x415a95** uses a stack MSG at `[ebp−0x20]`:

1. `0x415a01` sets ECX=1 and tests it: the apparent loop condition is constant
   true. `0x415a1a` calls `PeekMessageA(MSG,0,0,0,0)` through **0x86a764**;
   the last argument is zero (non-removing peek).
2. EAX≠0: `0x415a2e` calls `GetMessageA(MSG,0,0,0)` through **0x86a76c**.
   Only EAX=0 exits at `0x415a38 → 0x415a9a`; there is no separate −1 test.
   Otherwise `0x415a3e` calls `TranslateMessage` (**0x86a768**), then
   `0x415a48` calls `DispatchMessageA` (**0x86a760**), then jumps to `0x415a6f`.
3. EAX=0 from Peek: `0x415a50–0x415a60` requires DWORD **[0x57eae0]=0**
   and DWORD **[0x57eacc]≠0** to call `0x401c44` at `0x415a62`.
   Otherwise `0x415a69` calls `WaitMessage` (**0x86a75c**).
4. Both paths test byte **[0x5ec8b0]==1** at `0x415a6f–0x415a79`.
   If set, they post message **0x10** to HWND `[0x57eb0c]` and clear that byte;
   `0x415a95` returns to the loop. This is separate from GetMessage's zero exit.

Thus this is **one-message outer iteration, idle-frame processing**. Repeating
the positive-Peek branch effectively drains available messages before taking
the empty branch; it is not a loop that drains a queue and then unconditionally
samples once per iteration. No explicit frame call follows DispatchMessage.
This bounded map does not exclude nested/reentrant work inside callees.

The aligned frame chain is:

```text
415a62  e8 dd c1 fe ff  CALL 401c44
401c44  e9 64 3e 01 00  JMP  415aad       ; surface/exit guard wrapper
415b14  e8 bc c6 fe ff  CALL 4021d5
4021d5  e9 d6 7a 0a 00  JMP  4a9cb0       ; frame entry
4a9d1c  e8 86 85 f5 ff  CALL 4022a7
4022a7  e9 12 55 0a 00  JMP  4a77be       ; sampler
4a9d30  e8 de 78 f5 ff  CALL 401613
401613  e9 9f 93 0a 00  JMP  4aa9b7       ; consumer
```

At **0x415aad–0x415b1f**, optional objects `[0x580a10]` and `[0x580e08]`
are queried through vtable offset **0x60**. If the tested result is
**0x887601c2**, `0x401681 → 0x4a8674` is called; a zero result calls
`0x401ae6 → 0x4a8627` and returns zero before the frame. The first matching
surface test branches directly to that recovery path. Independently,
**[0x5ec8b0]==1** returns zero before `0x415b14`. These are additional
caller guards, not sampled-button decisions; their live values were not observed.

## Tick work is before, not around, the sampler

`0x4a9cb0` increments `[0x674018]`, calls imported **timeGetTime** at
`0x4a9cc3` (IAT **0x86a84c**) and stores EAX in `[0x52878c]`.
It calls `0x4020a9 → 0x40e364`, then
`0x4020db → 0x4acb3b`, saving the latter's return as the simulation-loop bound.

At **0x4acb3b–0x4acc1c**, another timeGetTime supplies signed 32-bit
`elapsed = now − [0x5287c8]`; negative elapsed is replaced by **10000**.
Signed division computes **q = trunc((100 − DWORD[0x57eb34])/10)**.
The routine returns zero for q≥10, nonzero byte `[0x57eb28]`, nonzero DWORD
`[0x868a68]`, or nonzero DWORD `[0x580ecc]`. For modes 0x12/0x23 it additionally
requires DWORD `[0x6c0270]==1`; other modes require
DWORD `[0x51c1a8 + 4*mode]==0`. Finally, elapsed must be **≥ q*20+2**.
Success updates `[0x5287c8]=now` and returns **10000**, not one.
These are machine predicates; no current speed, pause, or elapsed value is inferred.

At **0x4a9ced–0x4a9d1a**, signed index≥bound goes directly to **0x4a9d1c**.
Otherwise the loop increments `[0x57e3a0]`, calls `0x4020ae`, and sets its
bound to zero if byte `[0x580805]` (zero-extended before signed comparison)
is not >0; the index then increments. **A zero tick-work return still samples.**
After the sampler returns at **0x4a9d21**, helpers `0x401357(0)` and `0x401c8a`
run before the consumer call. No conditional branch separates these calls.
This proves call order, not immutable edge state across unexamined helpers.

## Guards before the common action block

The [right-button map](caesar3-right-button-consumer-static-20261202.md)
already explains the sampler and reset. Here only the preceding consumer
control flow is extended. `0x4aaa6c–0x4aaa77` requires byte **[0x580b7c]==1**
for the city branch; mode zero follows its own UI path and other modes branch
to `0x4aae3b`. The common return is **0x4acb37**.

| Earlier city path | Exact condition that skips 0x4aada1 |
|---|---|
| `0x4aaa87–0x4aaae5` | `[0x8689f4]==1` chooses UI table 0x5102d0, otherwise 0x510290. Either `0x4022d9 → 0x41aa9a` returning nonzero exits at 0x4aaab7/0x4aaae5. |
| `[0x8689f4]==1`, `0x4aab05–0x4aabdc` | `0x402121 → 0x408718` returning nonzero exits; if `[0x8689e8]≠0` and sampled down byte `[0x580b21]≠0`, it clears the former and exits at 0x4aab4a. UI helpers returning nonzero exit at 0x4aabad/0x4aabd7. Otherwise jump to 0x4aada1. |
| `[0x8689f4]≠1`, `[0x528800]==0`, `0x4aabee–0x4aace8` | The same 0x402121 return gate; then `[0x865ce4]≠0` plus sampled up byte `[0x57ebb0]≠0` calls 0x401690 and exits at 0x4aac1f. UI returns can exit at 0x4aac61/0x4aaca2/0x4aace3. |
| `[0x8689f4]≠1`, `[0x528800]==1`, `0x4aacfa–0x4aad9c` | `[0x865ce4]≠0` plus sampled up calls 0x401690 and exits at 0x4aad19. UI returns can exit at 0x4aad5a/0x4aad9c. Other values of [0x528800] go directly to 0x4aada1. |

The UI helper call targets and tests are established; their internal policy and
the meaning of these unnamed fields are not assigned here. At **0x4aada1**
another helper runs before left press/held/release priority, right held, then
right release and the `[0x5287d4]` gate. The reset body was not reanalysed.
A release may therefore be sampled yet never appear at this common block.

## Missing live fact and one read-only observation plan

The prior single gesture remains **down416519=1 / up416508=1 / reset408230=0**;
its eight action-block samples were no-held/no-edge, action10/gate0.
Those unordered counts and sparse entry samples establish neither cancellation
nor lost-edge causality. They cannot distinguish both stores between samplers
from an earlier frame/consumer guard, a missed observation window, or other
unobserved ordering. No fix follows from static possibility.

**For a separately authorized fresh ordinary route, use one finite cooperative
EIP-range observation window, with the established gesture unchanged.** Existing
flags support `--trace-eip-range=exe+0x415a01-exe+0x4acb37`,
`--trace-eip-detail`, `--trace-eip-from=B`, `--trace-from=B`, `--trace-to=E`.
Choose B/E before launch to bracket that one gesture, with ordinary finite
process/ACK/cleanup and output bounds. These symbols are a plan, not an executed
command or authorization to repeat the closed route. Verify actual loaded
instructions against the retained original bytes before interpreting addresses.
The single contiguous
range covers this pump, both message bodies,
sampler, consumer and common early return; it also emits unrelated blocks.

Use `--trace-eip-dump` for only the resolved runtime bytes
`580a06:2,57eda1:1,580b21:1,57ebb0:1,580b7c:1,8689f4:4,528800:4,865ce4:4,8689e8:4,5287d4:4,8689f8:4`
(shown as original VAs; resolve **every** dump address first). Registers include
EAX at helper return landings. Inspect ordered block entries at message bodies,
their shared **0x416a91** continuation after the store, sampler entry
**0x4a77be**, sampler-return landing **0x4a9d21**, consumer entry
**0x4aa9b7**, the guard branch/return landings, **0x4aada1**, and **0x4acb37**.
The continuation also handles other messages, so associate it with the preceding
body and thread rather than interpreting it alone. Retain the whole window;
analyse a filtered copy only after closure.

The production `log_eip` callbacks copy registers/memory synchronously into a
shared ordered log, labeling cooperative instances as `EIP Tn`. WAT emits at
block entry before execution; it is not an instruction/store trace. With complete
same-thread bracketing, post-store continuations between successive samplers
can support that ordering. A sampled up at 0x4a9d21 followed by a specific
guard exit before 0x4aada1 supports the earlier-guard alternative for that frame.
Cross-thread interleaving, reentrancy, helper effects and unreadable/missing
records must remain explicit; missing lines or zero counters prove no absence.

Keep **ordinary buffered mode**: main `--trace-eip-stream` prints immediately
while cooperative lines remain buffered, so mixing them loses shared output
order. Do not select `--trace-eip-entry`: that is a different four-record
argument observer, not this memory log. Delayed arm/disarm propagates to existing
and future cooperative instances; real Workers and child processes are outside
this plan. Dumps use current translation without the copied-entry observer's
per-byte safety/error schema. No per-hit output cap or sparse multi-address EIP
filter exists here; excessive output or incomplete closure leaves UNKNOWN.
Tracing disables chaining/uop execution and changes scheduling granularity, so
even a complete future log describes the **observed** run, not the previous one.

`--count`/value probes alone retain histograms, not temporal correlation.
Multi-address `--trace-at` forces batch-size 1 and observes after slices;
watch fan-out is also post-slice. They are not substitutes for this callback
ordering. Existing EIP-range logging supplies the required ordered primitive
for the bounded cooperative plan; **no new primitive is required for it**.
If sparse, capped observation without broad logging were required, the missing
primitive would be an explicitly ordered multi-block recorder with instance,
monotonic sequence, copied selected fields, arm window and overflow/error receipt.
That is a capability limit, not a proposed implementation or experiment.

`static.cjs` passed original identity, aligned branch/import checks and exact
production main/coop callback controls using authored register/memory stubs.
The controls verify synchronous copies and ordering, range-arm forwarding, tick
predicate boundaries, and histogram ambiguity; they are **not live behavior**.
An initial control stopped its decoder at a jump and failed alignment coverage;
explicit bounded linear decoding corrected the checker. No build/runtime test
was needed for this docs-only change. Evidence is below 10 MB; free /home was
above 6 GB. Box ID/state/expiry/create/delete/stop receipt are all **null**.
