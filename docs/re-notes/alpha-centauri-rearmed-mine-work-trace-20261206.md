# Alpha Centauri: rearmed mine-work trace, 2026-12-06

Evidence: `scratch/runs/alpha-centauri-rearmed-mine-work-trace-20261206T015909/`.
This investigation concerns emulator guest input and interpreter compatibility.
Binary inspection only explains the emulated game's behavior.

The explicit CLI watch restore fix d09806d7a was used on the actual blocked
S5756 continuation, with retained module SHA-256
613b8a3ed691958abcb7aecf253161b2f16402fbc3fc36e5993c380208f10cb6.
The original executable matched SHA-256
de395aadf1d46ad49dcde4db8215b2c0bd8f4ab758e6c98789d27c9e8103d6e4.
All 512 media identities and the S5756 snapshot hash matched the retained
resume recipe. Exact Node 24.18.1 executable hash and zstd were checked first
in each task-owned Node child. Runtime, MIDI, retained matching compiler facts
and all 153 current compiler inputs were pinned before runtime transport.

A harmless authored guest saved and restored three instances and 19 host
parts using the same module. Read-only assertions checked all 512 MiB,
every one of 4,411 mutable globals per instance, and every host-part digest
before explicit diagnostic rearming. The restored primary watch value was 5;
the two suspended instances had saved watch baselines 0. Rearming correctly
set all three baselines to the restored byte 5. Restore alone produced no
watch hit; actual authored guest increments produced 5→6 and subsequent
changes, with stack provenance. Numeric 39 down/up and balanced left mouse
100,100 were consumed and dispatched in 65 single-block batches. Snapshot,
PNG, immutable nonce, maximum five total step credits and ordinary quit passed.
Fixture-only trace sites exercised the same multiaddress trace shape, narrow
52-byte record and stack formatting; original target sites were not executed
by the fixture. The 256-record cap was not exhausted by this fixture.

ONE original strict S5756 restore passed the same complete assertions before
rearming; all three saved watch addresses were zero. After rearming, all three
instances watched byte 0x91e9f1, size 1, baseline 2. Thus the previous diagnostic
lifetime blocker was removed without changing restored guest memory.

The original trace used a process-wide 256-record limit, stack and the narrow
unit9 record, and added enclosing scheduler/owner/prototype/allowance sites
to the prior helper-return, allowance-return, dispatcher and work-mode sites.
The exact guest disassembly was rechecked before using these addresses.
Multiaddress tracing forces one-block batches. Advance requests were newly
bounded and never reused historical 60/80-batch turn waits.

Turn Complete received one balanced click. A screenshot showed the actual
unmoved-unit prompt. Its custom guest modal consumed mouse-up without a later
DispatchMessageA line: requiring that line as a readiness condition was invalid.
The waiting reader was deliberately retired only after its last request had a
matching immutable reply; the runtime remained healthy. Visible Yes was selected,
then visible OK was clicked once. No second end-turn command was issued.

The completed boundary has independent evidence: personally compared retained
`15-base-after.png` (growth 9 turns, production 8 turns) with this run's
`06-base-growth.png` (growth 8 turns, production 7 turns). Nutrient/mineral
storage also changed. The single ordinary confirmation therefore advanced the
base; a wholly uncompleted turn flow is not the explanation in this run.
After closing that base view, the actually recentered Formers at 630,293 opened
`08-fresh-formers-order.png`: Formers / Construct Mine / Turns to go 7, with
Never mind selected. No cancellation, activation, reissue or extra boundary.

**The first actual unit9 gate remains unresolved.** There were only 11 trace
records, not 256: one 0x560800 entry with faction argument 0, and ten 0x4cdc30
entries whose stack unit argument was 0, called from 0x51d8a6. No configured
unit9-processing/helper-return/allowance-return or mode1 site supplied a sample.
The fresh displayed query also supplied no 0x4c9880 trace entry. The configured
main-loop block observations therefore cannot establish absence of execution
in synchronous guest callbacks or other cooperative instances; the unit0 calls
and faction0 entry do not identify unit9's first gate. The precise missing
observation is a unit9-attributed owner/prototype decision or processing entry,
then its actual helper EAX and allowance EAX with live spent, followed by a
mode1/store record if reached. Endpoint equality is not used to invent these.

There were zero reported original work-byte changes. The final read-only
52-byte unit9 record still had (46,22), prototype1, owner1, order6, work2,
spent0; all three watch addresses/sizes/baselines remained armed at unit9+37.
These facts do not prove an unchanged-value store was absent. The limit was
not exhausted, and is not the blocker. This finite, single-boundary diagnostic
ended after the fresh order query; it does not justify another boundary,
a speculative instruction/API change, or a claim that the first gate was found.

The original advanced 5,750 single-block batches from S5756 to S11506, using
1,171 matched immutable-nonce requests with at most five total step credits.
Save fixture, restored fixture and original all quit ordinarily: guest/native
exit0, both output EOFs, no runtime signal or leak. The retired waiting reader's
last request583 had its matching reply before deliberate reader/shell termination;
no request was resent and no stale endpoint was contacted. Historical request128
remains untouched. Runtime load hashes and all media/module/snapshot identities
passed postflight. No source fix, build, new original checkpoint, module/media
copy, full memory dump, WARP, workers, benchmark box or network deployment.
Box ID/state/expiry/stop receipt are null. The harmless fixture snapshot and
its deterministic author remain in this ignored evidence directory.
