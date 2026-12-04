# MDK2 finite archive progress continuation — 2026-12-04

Run: `20261204-mdk2-visible-archive-progress`.

**Archive loading finishes. The later stop is the original game's frame-time
guard: a reviewed fatal video-configuration modal at batch 335, with measured
guest frame time 476 ms, threshold 300 ms and failure counter 11. No current
menu or gameplay is reached.** This is a concrete later startup blocker, not
an archive deadlock or an established violated Windows API contract.

This investigates the unchanged original demo solely to determine which
Windows 98 emulator behavior it needs. Input and guest tracing serve emulator
compatibility. No guest code, archive, configuration, wait or memory is patched.
No production fix is proposed without a causal contract violation.

## Inventory and new observation

The [23:10 predecessor](mdk2-io-progress-2310-20261204.md) completed 160
batches, with post-video worker archive reads and descriptor lock releases,
no critical-section parking/stealing and no established production defect.
Its selected API log contains 30 ReadFile entries, nine main SleepEx entries,
22 worker SleepEx entries and twelve worker LeaveCriticalSection entries.
These are trace-entry counts, not whole-run totals: the selected main trace
window and worker logging differ. No archive offset/result ledger was retained.
Its final request/completion/record tuple is `0/0/0x5d1ac0`; request zero
does not mean completion. Published `47e3a8da6` supplies eight passing public
eager/held-provider lock/read cases, not original-game completion evidence.

Both retained gameplay snapshot META chunks have verified SHA-256 digests:

| Existing file | Batch | Required base module SHA-256 |
| --- | --- | --- |
| `scratch/perf-suite/mdk2/clean-named-20261202/acr/S.wasnap` | 4853 | `9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d` |
| `scratch/runs/20261202-mdk2-startup-control/gameplay-capsule/S2.wasnap` | 5556 | `c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644` |

Both use historical schema `f239f5bd148618c8`, main plus cooperative T1,
and the batch-clock/software-GPS fingerprint recorded in the inventory.
Neither matches the retained current module
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Whole historical containers were not reverified or restored; META identity
already excludes current restore. No admission override or historical host
adoption occurred. Frozen corpus recipes remain unchanged.

The materially new ordinary route permits 10,000 batches before a bounded
snapshot slide, at most 10,020 batches or 180 loop seconds. Native supervision
has separate 210-second runtime and 225-second cleanup deadlines, and a sampled
6 GB disk floor. It uses the original registered media, cooperative threads,
100,000-block slices and service clock at 5,000 blocks/second. No input is sent.
All 27 registered manifest files have matching registered lengths; original
executable SHA-256 remains
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`.

Existing filesystem tracing records archive path, handle, thread, position,
requested and returned byte counts, paired with host read/seek result tracing.
Native shared hit counters cover scan entry `0x4548f0`, scan return
`0x4534ae`, request helper `0x452140`, poll helper `0x4522d0` and worker
completion-store boundary `0x451f51`. Counters propagate to cooperative
instances. They disable optimized execution, so elapsed time is not a
performance result. Read totals may include rereads; a maximum file offset
is not a monotonic decompressor cursor. Worker helper return alone does not
prove resource contents valid. Periodic tuple dumps, actual canvas captures
and GL presentation counters supply separate observations.

## Observed progress and stop

Exactly one original boots, in `ordinary04/`, from 23:32:58 to 23:33:07 UTC.
Native exit is 0, signal null, `leaked:false`; this is bounded host shutdown,
not an ordinary game Quit. Its 10,000 batches contain 68,764 API calls.
The sampled disk minimum is 6,926,938,112 bytes. No performance number follows
from this diagnostic's wall time or frame-pacing output.

There are 449 filesystem read records, including 425 archive reads. After the
predecessor's 160-batch boundary alone, 327 archive reads consume another
635,392 bytes at batches 162–322, with paired host read results zero. This
proves progressing I/O in the earlier loading phase. The final base.zip read
is at offset 7,111,340, length 512, at batch 322. It overlaps the end of
`interplaylogo.tex`'s compressed interval 6,590,124–7,111,525 and some following
entry bytes; read-ahead is not mislabelled as another completed resource.
The four central directories were indexed read-only: 737/102/17/272 entries,
all method 10, with unchanged archives and no extracted media tree.

The native scan entry/return counters are both 1; request helper count is 21
and poll helper count is 1,206. At batch 160 the tuple is still
`0/0/0x5d1ac0`. By 1000 and at 5000/9999/final it is
`0/1/0x5df920`, independently showing publication. The attempted counter at
`0x451f51` reads zero because it was placed inside the block beginning at
the call-return landing `0x451f4e`; it is **not evidence of no completions**.
No run is repeated to correct that diagnostic placement. The active worker
finishes at its idle SleepEx wrapper, yield 0, no handle wait, no CS parks or
steals. Later unchanged state is a main-thread modal wait, not outstanding
archive work. GL records eleven presentations, ten draws and twenty triangles.

At batch 335 the log and personally inspected actual canvas show:

> Your video card appears to be configured incorrectly.
>
> The game will now shutdown.

The fatal MDK2 MessageBox is composited over the Interplay logo. The actual
canvas at 1000/5000/9999 is byte-identical; retain `canvas-1000.png` as the
representative startup/error capture. The selected final DX surface shows
only the logo and omits the modal: it is not menu/gameplay evidence.

## Exact original condition

The saved main stack has MessageBoxA continuation `0x452319`. The error helper
uses a 0x400-byte local buffer, making its caller return slot `0x074ffd84`;
that saved slot contains **`0x4022a0`**, exactly after the original error call
at `0x40229b`. This identifies the live caller, beyond merely matching text.

The bounded original-byte inspection shows:

- `0x402214`/`0x402232` call the frequency helper `0x4523f0`, whose IAT
  `0x48c03c` resolves to **QueryPerformanceFrequency**. The resulting duration
  is multiplied by original double 1000 at `0x48c1f8`, then stored as float
  `[0x4b6598]` at `0x402241`.
- After updating QPC through `0x452430` / IAT `0x48c050`, the game tests
  startup-mode `[0x4b63c0]` and compares duration with original float **300**
  at `0x48c210`. The `test ah,0x41` / `jnz` branch bypasses the failure for
  a duration at or below threshold or unordered; an ordered value above
  threshold increments `[0x4b6578]`.
- A counter greater than ten selects localized string ID `0x2bc`, calls
  `0x4522e0`, and after dismissal would call `0x451750(0)`. No dismissal or
  guest shutdown is claimed.

The fully hash-verified saved container holds duration **476.0 ms**, mode **3**,
counter **11**, QPF **1,000,000**, and the matching live stack. It captures
the actual fatal condition. This route explicitly selected service clock
5,000 blocks/second; the evidence does not establish that its counter-derived
slow-frame rejection is a Windows API defect, or that a clock change alone
would qualify a new menu/gameplay route. No GL-error or missing-export cause
is inferred from the warning text. The exact next prerequisite is an admitted
ordinary route whose original frame-time guard does not fail; do not extend
the already modal 10,000-batch wait or patch that guard.

## Checkpoint and qualification

`ordinary04/continuation.wasnap` is a new authentic batch-10000 **fatal-modal
startup checkpoint**, not a gameplay save. Its whole container, chunk hashes,
memory page framing and trailer verify offline: 6,139 populated 4 KiB pages,
two instances, nineteen host parts, schema `e3e00e329920801b`, base module
`1ed327e8…`. `snapshot-inspection.json` retains its complete fingerprint;
frame-stat/output flags are included and must match for any admitted restore.
No restore/A-C-R equivalence is claimed. No second original or stale endpoint
contact occurs after closeout.

No gameplay checkpoint, strict-10-second gameplay WARP or new perf-suite
measurement is earned. Frozen recipes' before/after hashes match; historical
gameplay and strict-window claims are not relabelled as current. The retained
module is the predecessor's exact tested artifact, paired with its retained
compiler facts; it is not claimed to have been compiled from later HEAD.
All recorded runtime source hashes match between this run's before/after
observations. This is not a continuous actual consumed-file observer.

## Evidence and limits

Evidence lives in `scratch/runs/20261204-mdk2-visible-archive-progress/`, with
the ordinary execution in its distinct nested capsule. Exact Git anchors,
relevant binary diff, source hashes and untracked runtime recovery patches are
retained; originals are referenced by path/hash, without source-tree or media
copies. Initial immediate and 120-second slot admissions expire with no game;
the subsequent single-slot queue and all-slot queue are cancelled before any
runtime to correct admission and apply the coordinator's detached-supervisor
guidance. The final detached all-slot admission joins both losing waiters
before launching the sole game. All launchers/watchers/waiters and the native
child are closed, and ownership and its one weighted slot are released.
Scratch inspection corrections (4 KiB memory pages and the HOST version
prefix), a parenthesis error and discarded mid-instruction exploratory listings
are disclosed in validation metadata; no original is rerun for them.

`result.json` is written last. No Boat box is created: box ID, state,
expiry and stop receipt are null. No final performance number is taken here.
The two predecessor cleanup files remain intact following the automatic
review rejection; deletion was not retried through any route.
