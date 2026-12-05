# Arcanum corrected reader: retention observed, first-refusal cause still unknown

Evidence: `scratch/runs/arcanum-corrected-reader-first-refusal-20261205T212730/`.
This task reads guest memory only to determine allocator behavior required by
the Windows 98 WebAssembly emulator. It made no production change.

The corrected `census.cjs` from
`arcanum-loading-allocation-cause-20261205T211528/` is retained byte-exact.
It uses the retained compiler-derived region spans and direct memory/PTE reads,
with no classifier, flushing getter, `get_free_list`, or allocator call during
observation. A passive supplement reads each actual cooperative instance via
`ctx.threadManager`, retains every private list/bin link, validates block
boundaries, and saves the full PTE table as lossless runs. All exported globals
are compared before/after each observation. The unchanged helper file includes
the other owners' resource-name/NC work; no foreign edits were staged.

Node 24.18.1 zstd compression with
`{params:{[zlib.constants.ZSTD_c_compressionLevel]:3}}` round-trips before any
original launch. The first tiny CLI fixture closed after an authored setup
error (`heap_alloc` is not exported); its guest exited zero with both EOFs.
A corrected fixture using exported `guest_alloc`/`guest_free` passes, followed
by a richer fixture covering committed sparse arenas, two empty retired carved
arenas, large-free records and a small bin. Its one actual instance has all
4,412 exported globals unchanged at depth zero, valid boundaries/links,
nonce-matched ACKs, at most five total steps per request, consumed balanced
key/left/right edges, ordinary quit, native zero and both EOFs. Fixture-only
allocator setup is explicitly mutating; original observation is passive.

Exactly one original run used the prior canonical module
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`
and retained compiler/name facts, with all 37 original media hashes verified
before and after. The canonical module is referenced at its retained path;
there is no source-tree or media copy. Both the command receipt and live
`/proc` argv verify `--memory-mb=512` and maintained `--dump-virtual-maps`.
The original registry's `bigMemory` flag reserved **two** global flock slots
(2 and 3), while actual linear memory remained 512 MiB. The admission budget
was 180 seconds, runtime 600 and overall including cleanup 780; /home stayed
above the current 1.5 GB floor.

The original has acknowledged passive censuses at batches 495 through 501.
Both `main` and cooperative `thread:921601` are at depth zero with all 4,412
globals each unchanged. At ACK 501:

- 68 maps cover 62,902,272 bytes, with no overlapping backing; 67 reservations
  and 117 arena records are retained.
- 57 empty retired carved sparse arenas retain 59,768,832 bytes (57 MiB).
  Each has high-water equal to its end, live charge zero, multiple valid
  headers, and no current sparse owner. Each entire extent is covered exactly
  once by validated private free links belonging to main. The peer has no
  private free links. These are actual retained original records.
- Every one of 15,357 mapped pages has a present PTE matching its map's backing.
  The full PTE table, reservations, map flags, arena bounds/high-water/live
  charge and private heads/links are retained. The untouched primary suffix is
  239,087,616 bytes (228 MiB), derived from this module's compiler facts.

**The raw-state request at ACK 502 exceeded the driver's 2,000,000-byte stdout
line limit and has completion UNKNOWN.** The controller exited one and sent
SIGTERM to its owned guest; the guest exited zero with both EOFs. There is no
ordinary-quit ACK in this original scope. No request was resent and no closed
endpoint was contacted. The complete matching response line is present in
saved stdout and was parsed offline only. Its state has 111 maps, 107,991,040
mapped bytes, 160 arenas and 100 empty retired carved arenas totaling 100 MiB;
26,365 mapped PTEs and all links validate, both instances remain at depth zero
with unchanged globals, and 193,998,848 backing bytes remain untouched. This
offline recovery **does not upgrade the transport UNKNOWN**.

No OOM/refusal line occurs in this run's saved stdout. The retained historical
first refusal remains between ACK 500 and 505: a 1 MiB sparse commit envelope
at EIP `0x00575370`, caller `0x0052419b`. That is not a measured guest payload
size. This run cannot supply the actual failed reservation/address, guest
payload, or VM commit rejection branch, nor a quiescent state at/after the
first observed refusal. Reason 3 in the prior evidence means commit/retry
failure; it does not distinguish backing placement, lease, capacity, wrapping,
recursive splitting or page publication failure.

The selected hypothesis now has a split decision: **empty retired carved arena
retention exists in the original**, but **retention causing its first refusal
is unproved**. Even the last offline state still has a large untouched suffix.
The release predicate intentionally excludes carved arenas because private
links may exist in other instances; these observations do not prove a minimal
emulator defect or authorize a release/coalescing change. There is no justified
production fix or regression here. The exact outstanding gap is first-refusal
raw state after the last captured boundary and its VM failure reason. A future
authorized diagnostic would need bounded census transport before execution;
this assignment's one-original allowance is exhausted.

No second original, replay, memory increase, Wine ground truth, worker or box
was used. Historical qualifications, UNKNOWN scopes and automatic-rejected
scopes remain unchanged. No menu, playability, save, WARP or perf qualification
is claimed. CPU is null for both engines. All owned controllers/guests and
watchers are closed, slots released, and box ID/state/expiry/create/delete/stop
receipt are null. `result.json` is written last. Validation is scratch-only
(`validate.cjs`), with no tracked test depending on retained runs. Publication
contains only this note and the append to `arcanum-demo.md`; no build claim is
made for this docs-only change.
