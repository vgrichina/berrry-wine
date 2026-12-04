# Selected committed guest-return events, v1

Implemented for bounded Windows 98 WebAssembly emulator compatibility and H3
pacing inspection. This primitive records **committed transfers** to selected
natural return targets. A budget stop after the transfer has **not executed the
target instruction**. The stream proves neither executed landings, EDI's later
increment, full visual steps, nor physical display completion. No original game
was run and no performance or H3 pacing success is claimed.

## Interface

Direct exports on the owning WASM instance:

```js
// Host assigns a nonzero incarnation token UNIQUE across instance replacement.
// Targets are original guest VAs, not emulator memory-region bases.
e.configure_committed_returns(incarnation, 0x474850, 0x4748f7, 1);
// Run using the existing budgets, settings and dispatch choices.
// Read synchronously while that instance is idle; do not interleave execution.
const status = Array.from({length: 7}, (_, k) => e.committed_return_status(k) >>> 0);
const records = Array.from({length: status[0]}, (_, i) =>
  Array.from({length: 20}, (_, k) => e.committed_return_field(i, k) >>> 0));
```

Arming changes no debug/tier guard, decoded block, compiler marker, yield or
budget. Default is disabled. Setting `on=0` starts a disabled epoch with zero
records. Each configuration increments the local unsigned epoch and clears the
window. Readout never consumes records. The eight-record window stops storing
when full, preserves its first eight events, and counts subsequent selected
transfers as loss. Configuration intentionally starts a new epoch; it is not a
lossless streaming drain. All counters saturate instead of wrapping. Exhausted
epoch/sequence space invalidates coverage; use a fresh incarnation.

Each record is twenty unsigned 32-bit words stored in instance-private i64 WASM
globals (640 bytes for records). There is no shared-memory ring, guest allocation,
new host import or host/guest callback. Even instances sharing one linear memory
have separate records. The host token plus local epoch plus sequence identifies
a record; the token is a caller obligation, not an automatically generated UUID.
A fresh replacement instance is disabled and empty. Reinitializing a thread or
loading another PE while armed invalidates the old window, even on a failed load.
The diagnostic window is not a snapshot persistence contract: after restore,
explicitly configure a fresh observation epoch/incarnation.

| Status word | Meaning |
| --- | --- |
| 0 | retained count, at most eight |
| 1 | selected transfer sequence, including lost records |
| 2 | lost records |
| 3 | sticky invalid bits, listed below |
| 4 | local epoch |
| 5 | host incarnation token |
| 6 | enabled, 0 or 1 |

Status is mandatory alongside **every** read. Earlier records cannot describe a
later overflow or unsupported path. Any nonzero invalid bits or loss invalidates
complete coverage for that epoch, including records that preceded the problem.
Unsupported paths have unknown missing-event counts; zero `lost` does not mean
complete coverage. Invalid reads (index outside retained count, field >=20)
return zero; an invalid status selector returns -1.

| Record word | Meaning |
| --- | --- |
| 0..3 | sequence, epoch, incarnation, existing guest thread ID |
| 4 | kind: 1 RET, 2 RET imm16, 3 folded POP/RET, 4 inline import return, 5 thunk-desk return |
| 5 | source **block entry** for x86 RET; source thunk VA for import return |
| 6..8 | committed target VA, ESP at the return-address slot, post-return ESP |
| 9..15 | post-transfer EAX, ECX, EDX, EBX, EBP, ESI (hero), EDI (ordinal) |
| 16..17 | `[postESP+0x14]` (H3 N), `[postESP+0x18]` (H3 D) |
| 18..19 | loss and invalid bits at record time; current status remains authoritative |

Source block entry is the architectural source identity already available in
these backends; it is **not the exact x86 RET instruction VA**. No exact RET PC is
invented. N/D are raw copied stack words, not inferred semantic values. Nested
returns remain ordered and retain their distinct stack/register identities; this
primitive does not pair invocations or substitute a next-start event for an end.

## Coverage and deliberate limits

| Invalid bit | Meaning |
| --- | --- |
| 1 | any uop program executed: uop return coverage unsupported in v1 |
| 2 | selected record's post-return stack fields outside resident direct window |
| 4 | record window overflow |
| 8 | zero incarnation token, epoch exhaustion, PE load or thread reinitialization while armed |
| 16 | sequence exhaustion |
| 32 | code16 execution unsupported |

Hooks run immediately after existing EIP/ESP return commits in `$th_ret`,
`$th_ret_imm`, `$th_pop_run_ret`, the inline indirect-import return, and the
run-loop thunk desk's actual unredirected return. Redirected/suspended API
handlers are not reported as completed returns. Folded POP/RET has already
published its popped registers. The block executor publishes locals before its
threaded terminator/fallback; the recorder therefore sees committed register
values, not stale register-bank values. Its existing region/tail terminator
routes use those same threaded returns.

**All uop execution is conservatively unsupported**: `$uop_run` sets bit 1
without changing execution. This covers folded/inlined CALL/RET seams, RETX,
EXITR and return chains without pretending a hook on `$th_ret` sees them. The
ordinary threaded fallback can still produce records; bit 1 invalidates the
whole epoch. No tier is disabled or forced to fall back. The authored hot uop
fixture actually enters compiled programs and verifies this invalidation while
preserving its architecture, tiers, chains and emitted program bytes.

Stack inspection does not call `g2w`, probe mappings, fault, invoke services or
sample a clock. It reads two already-resident direct-window words with checked
bounds; sparse stacks get bit 2 and unavailable N/D words zero. No monotonic
host timestamp or pacing metric is supplied by v1. A Worker consumer, timestamp
transport, endpoint pairing and original-game qualification remain separate
work outside this primitive.

## Validation

`node test/test-committed-return-events.cjs [module.wasm]`, under one existing
weighted emulator-slot lock, executes authored x86 against the entire production
closure. It needs no game binary, network, browser, native engine compilation or
remote box. The PE and import table are generated by `test/helpers/mini-pe.js`.

Seventeen groups cover CALL/RET, RET imm16, folded POP/RET, chain on/off,
selected-target budget stops and later resume without duplication, nested
returns, inline and thunk-desk timeGetTime returns, disabled/nonselected/JMP
controls, overflow after earlier reads, epoch reset, zero-token rejection,
instance replacement/shared memory isolation, PE/thread reuse invalidation,
and sparse-stack invalidation. The hot threaded/block/uop comparisons use
identical 80 slices of 50 blocks and compare architecture, flags, stack bytes,
halt/budget results, tier/chain histories and decoded/compiled stream hashes.
Fresh records after warmup check actual block-local EAX/EBX/EBP/ESI/EDI and ECX.
The branch fixture separately proves real chain hits. No timing is measured.

Evidence and the full locked build log:
`scratch/runs/20261204-h3-committed-return-events/`. The foreign H3 master note,
host.js, existing WAT WIP and callback census edits were preserved; a separate
hash-anchored feature review covers only the changed producers.
