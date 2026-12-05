# Arcanum released surface allocation history, 2026-12-05

The original slot33 backing is freed successfully by its allocating instance,
then reused by ordinary allocations on that same instance. A live 480,000-byte
payload occupies its middle when the later matching surface request fails.
The earlier deletion therefore leaves no intact surface-sized extent at the
terminal request. This establishes this backing's actual ownership and reuse;
it does not establish an allocator defect or justify changing allocation policy.

Evidence: `scratch/runs/arcanum-released-surface-allocation-history-20261205T231744/`.
The authoritative range assertions are `validated-history.json`; full ordered
records are `allocation-history.jsonl.gz`, with compression hashes in
`compression.json`. `original-excerpt.json` binds the allocation to slot33,
API249257 and its pixel pointer, and the later failure to API275195.

## Exact history

The new original reproduces the retained API numbers and pixel pointer.
The raw compiler-input hashes match the retained terminal run exactly.
All rows below execute in actual WebAssembly instance 0. Instance 1 has no
private free blocks at the terminal request.

| Observer sequence | Actual event |
|---|---|
| 2 | 960,064-byte payload allocated at guest `0x026679bc`, WASM `0x022799bc`; aligned header extent `[0x026679b8,0x02752000)`, 960,072 bytes. |
| 735–736 | Final storage free at guest EIP `0x51945b` succeeds and exposes the exact whole extent on instance 0's ordinary free list. |
| 737–739 | Ordinary payloads 16,448, 11,520 and 32,768 bytes consume the high end. Their actual header extents are 16,456, 11,528 and 32,776 bytes. |
| 740–751 | Small 1,232/1,152/1,216-byte requests, releases and reuse further divide the remaining range. |
| 752 | A 480,000-byte request at guest EIP `0x575960` obtains guest `0x026cd644`, header extent `[0x026cd640,0x02742948)`, 480,008 bytes. |
| 753–818 | Repeated 1,200/1,152-byte temporary allocations and frees occur; the three larger high-end temporary allocations are also freed before the terminal request. |
| 819–822 | Instance 0 requests the same 960,064-byte surface payload. Its private lists contain 7,382 nodes, largest extent 416,904 bytes, with no size fit; instance 1 has zero nodes. The allocation returns zero at EIP `0x5193b6`. |
| 823–824 | Only after that refusal is the 480,000-byte occupant released. |

At failure, the eight free fragments within the old backing total 480,064
bytes. Together with the still-live 480,008-byte allocation they partition the
original 960,072 bytes exactly, without gaps or overlaps. Even ideal local
coalescing leaves two runs, 416,904 and 63,160 bytes, separated by the live
allocation. The live occupant was not freed between sequence752 and822.
There is no cross-instance ownership loss in this sequence.

The requesting instance's current low bump tail has 75,040 bytes and its
sparse tail 312,256 bytes. Both are individually smaller than the request.
Pressure compaction is called with budget262144 and returns -1; before/after
private-list observations are identical. Its exact validation/budget refusal
branch is not observed. This trace does **not** prove that successful complete
coalescing elsewhere could never yield another fit. Aggregate free bytes are
not used as evidence of a defect. No allocator or DirectDraw behavior is changed.

## Diagnostic and validation

`tools/heap-allocation-observer.cjs` is an opt-in compiler overlay, never part
of shipping source. It wraps the actual heap allocation, accepted free and
bounded pressure-compaction functions, leaving their bodies and decisions
unchanged. A distinct host closure binds every event to its actual instance.
Read-only getters expose private ordinary/large/bin heads and the arena table;
there is no bin flush, arena-hint update, guest write or forced allocator state.
The observer watches matching allocation extents and their later overlap,
records listed fits per instance and current bump tails, and fails closed on
invalid lists or finite observation limits. It supports cooperative instances
sharing one memory, not native guest Workers. Records are ordered synchronous
host callbacks, rather than inferred stdout timing.

The maintained focused fixture compares observed and baseline production
allocation results, entire 512MiB memory images, and private mutable globals
through read-only getters at seven checkpoints. It proves peer-instance free,
overlapping split, production coalescing, exact reuse, an actual refused
allocation and observation-limit refusal. This is observation validation,
not a repetition of the broad 136-reuse or 32,836-COM lifetime suites.
The locked full build passes. See `observer-release.log`, its native closure,
and `build.log`.

The ignored original preload compiles the instrumented module in memory and
registers both actual cooperative instances. `observed-module.json` records
its SHA256, size and raw input hashes; `preflight.json` records Git identity,
6,265 source pins, original recipe and all37 verified media hashes. Source
loads validate against that inventory and unknown sources fail closed.
No module or media copy is made. The selected original app and flags are in
`original1/actual-argv.json`. All guest observation is read-only Windows98
emulator compatibility engineering.

## Scope and closure

One original runs with Node24, fixed512MiB, original batch/clock/app flags,
two global slots, finite native supervision, signal audit and a disk floor
above1.5GB. It exits through actual guest ExitProcess(0) at batch15686;
both pipes reach EOF. Its final five-step request, sent from ACK15685, has no
ACK and remains UNKNOWN. There is no resend, stale quit or second original.
The observer nevertheless closes complete with824 ordered records.

Fixture authoring failures are retained: an unbalanced getter form, malformed
JS while adding global checks, and a local compiler policy refusal for direct
global exports, corrected to read-only getters. The first CLI fixture fails
before guest execution with ProcessDesktop ETIMEDOUT because service Workers
inherit the heavy preload. That scope is closed without retrying its pending
request. A separate corrected main-only preload fixture closes normally at
batch2 before the sole original. These are fixture failures, not an emulator
regression or additional original launches.

Predecessor uncommitted notes and foreign source edits are preserved. Only the
new diagnostic, focused test and this note are committed; the index append
stays uncommitted because its file contains predecessor work. No guest patch,
allocator fix, WARP, new snapshot, copied module/media, worker, remote box,
Wine reference, public deployment or performance claim is made. Box ID,
state, expiry and stop receipt are null. Final local process/slot closure and
publication receipts are recorded in final.txt and result.json, written last.
