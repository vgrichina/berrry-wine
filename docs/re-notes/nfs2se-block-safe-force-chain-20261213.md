# NFS II SE: block-safe force observation, 2026-12-13

Evidence: `scratch/runs/nfs2se-block-safe-force-chain-20261213T4684/`.
The run-local observer closes the interior-block coverage flaw in authored
controls. Its sole fresh original was cancelled by an actual SIGTERM before
neutral race qualification or observer arming. It issued zero Up pulses.
The original held producer/selected-car/force/velocity chain remains UNKNOWN.
No emulator code changed and no CPU or physics defect was established.

This is Windows 98 emulator compatibility work: original guest disassembly
and read-only state establish what the emulator implements. The adapter does
not write guest RAM/registers, invoke guest callbacks, capture host input or
target an external system. All predecessor artifacts remain immutable.

## Correct observation contract

The [anchored discovery](nfs2se-anchored-vehicle-discovery-20261213.md), published
as `e7f45a196`, retained 20 original records. It found actual car control,
alternate force, velocity stores and physics RET, but its scalar anchor
`45f926` is an interior instruction. Zero block-entry callbacks there are
legitimate. Its authored inserted JMP manufactured a target and did not
qualify the original layout; that original admission remains withdrawn.

Independent byte/disassembly audits now cover original `45f8a0`, callers,
parameter/scalar addressing, multiplication, conditional result stores,
returns and velocity writes. The scalar sequence is **integer fixed-point**,
not x87 arithmetic. The alternate block begins at real branch target
`45f903`; the scalar load at `45f926` stays inside it. Actual successors
`45f954`/`45fca3` retain the postmultiply result in EBP. The primary block
`46253b` has successors `46255e`/`4625b5` retaining EDI.

The observer samples operand memory before the block executes, checks the
same sampled locations and exact code bytes afterward, and independently
reads the actual result register at the successor. The PRE sample is not
labelled the actual consumed load value. Its parameter source address is a
PRE-read address; intermediate load registers are not independently sampled.
The arithmetic qualification is the matching PRE/post samples, unchanged
straight-line code and actual result, with explicit signed 32-bit wrapping,
rounding and truncation. It does not assert continuous memory stability
between observations.

Force completion additionally requires the actual saved callee return
address and post-RET ESP. Alternate velocity observations at `45e341` or
`45e59b` follow all three stores at `45e317`, `45e325`, `45e333`, and copy
their actual raw DWORD values. Physics completion requires its own real RET.
The conditional postmultiply store at `45f9b2` is statically audited but is
not separately claimed as dynamically observed. Raw exported FPU storage,
status and stack tags accompany the samples; no equivalence between finite
f64 values and x87 extended values is assumed.

## Authored production-browser qualification

The checked PE uses `checkLoadPeEntry(e.load_pe(n))`, public CreateThread and
genuine TIDs 1–16. Both warm and genuinely cold force functions preserve the
original alternate 81-byte block and preceding 22-byte branch context, or
the primary 35-byte block. Only pointer and branch-displacement relocations
are masked. There is no inserted transfer to the interior load. The cold
copy's guest call counter is zero before trusted input and positive afterward;
the warm copy has actually executed before observation, including late arm.
Normal production browser optimizer settings remain in effect.

All 43 final scopes pass their expected outcomes on published
`4a36ea1640cb502807bc885fddd3035984664069`, module
`88bd9b9b3071f45b089fdd9251f2313a85a00608331806a30f463026a310782d`,
adapter `a7c92a834b632d3068deba516d56213ba6d859bc0ee0cf3ff2f6ed93782254b3`:

| Controls | Cases | Result |
| --- | ---: | --- |
| All real consumer TIDs, warm/cold, alternate/primary, reversed and combined creator roles | 16 | GREEN |
| Negative power-of-two and zero parameters, both force paths | 4 | GREEN |
| Gear, independent filter gates, zero force, physics/queue gates and post-UP-only work | 10 | GREEN |
| Interior anchor, premature RET/store, fresh ordinal at the same premature point, wrong FF field, unrelated table, stale consumer | 6 | Expected RED |
| Record/pending/ordinal/trace/API limits, disarm and cancellation | 7 | GREEN |

Independent literal result oracles use parameter +8192, -8192 or zero. With
filtered command 16 and scalar 4492, +8192 produces alternate 561 and primary
562; -8192 produces -561 on both paths; zero produces zero. The static layout
qualifier independently rejects an artificial JMP. The two premature-store
controls fail the actual RET-address assertion even when a new host ordinal
is assigned. A fake held-complete flag cannot supply a fresh cold force entry.

The controller also checks four-byte producer/ring/current/selected records,
actual returns and ESP, FF at offset 1, conversion to car `+2d4 = 248`, filter
`+2d7`, scalar/result, force RET, velocity stores and physics RET before UP.
The wrong-field control puts FF at offset 2 while throttle stays zero and is
rejected. Post-UP work and a separate active guest stage cannot qualify a
held update. These are authored controls, not original runtime observations.

The existing limits remain: shared retained records 256, pending frames 8,
trace guard 200,000, nonwrapping ordinals and finite API callback cap 4096.
Original admission also checks the aggregate trace count. Essential loss and
closed guards are terminal; there is no reset, overwrite or rearm. Dedicated
host SAB observation intervals only order the observations they enclose, not
unobserved instructions. The old shared HIT bank is unchanged and observer
guest RAM/register writes are zero. Every final authored scope has Stop memory
release, all keys up, queue zero, browser exit 0/both EOFs and no native leak.

The final Node 24 locked full build, check-load-pe-callers and four focused
input/queue/launch tests pass. The 160 compiler inputs and served Git blobs
are pinned; the server serves the retained tested module, independent of
later shared-tree edits. Development controls on the earlier published
module remain separate. The final admission audit verifies 9472 predecessor
artifact seals without modifying them.

## Sole original: terminal cancellation before observation

The fresh default `nfs2se_glide_demo` started at 03:58:33 UTC. All 73 original
asset pins and the manifest were checked before/after and actually served,
including EXE SHA-256
`7e357542a3f7a3a67f6fac06c299e6bdc23529f0b9a16d9e7639079e56c039d9`.
THRASH_DRIVER=1, threads, audio, Glide, clock, CPU capacity and optimizer
defaults were unchanged. No game asset, configuration, DLL or guest code was
substituted or patched.

The only captured view is the loading dialog, explicitly excluded from
post-GO gear-1/zero-MPH qualification. A later view command was never consumed.
There are no two accepted neutral views, observer arms, passive car identities,
held records, Up pulses or released samples. No historical TID or heap address
was substituted. The prospective configuration requires dynamic input-backed
car identity and real neutral force/velocity/physics completion before Up;
that gate was never reached.

At 03:59:12.273 the native supervisor recorded incoming SIGTERM; the actual
browser controller recorded SIGTERM at 03:59:12.282. The configured 260-second
primary deadline had not expired, and disk monitoring had no pressure trigger.
The external sender is unknown: Node's signal callback supplied no siginfo.
This is an actual primary cancellation, not an inference from an auxiliary
watcher. It was honored without retry, further input or stale-endpoint access.

Native exit status is 143, leaked=false. Chrome ended with SIGKILL and both
EOFs; server closure and temporary-directory removal are recorded. Stop memory
acknowledgment, final all-keys-up/queue state, HIT-bank comparison and individual
Worker/render/audio acknowledgments are UNKNOWN for this cancelled original.
The earlier live sample's empty input queue is not a closure acknowledgment.
All owned native process references are checked absent by the closure audit.

The byte-layout and authored observation fix is qualified. Actual original
producer FF → queue/current `53ac40` → selected command → car conversion →
scalar/result → force → velocity/physics completion remains UNKNOWN. No
absence-of-physics, broken-CPU, acceleration, timing or performance claim follows.
There is no second original, second pulse, snapshot, capture-recording, WARP,
performance run or production fix. No Boat box was created; its ID, state,
expiry and stop receipt are null. Publication and final closure receipts live
in the ignored run evidence.
