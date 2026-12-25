# Cave Story audio snapshot clock identity

The focused audio repair is published as
`c641ef0889e7bc7bcfc9551438033c9e8ef6af8d`: all 19 authored clock cases
and the normal locked full build pass. **Actual Cave Story restore remains
UNKNOWN.** The author's fresh published-source browser scope was cancelled
during Boot by the RAM/model guard, before a restore verification receipt.
No onward gameplay, Gunsmith, Polar Star, combat, advancing restored audio,
normal Quit, retirement census or actual client finish was reached. The
resource stop is terminal; no runtime retry followed. No whole P1 or
performance pass is claimed.

Evidence: `scratch/runs/P2-cave-snapshot-audio-clock-20261225/`.
This is Windows 98 emulator audio/state compatibility, using authored silent
PCM controls and authorized local game input/media. No real-user capture or
external music is involved.

The retained early e12 mismatch has 33 changes, of which 15 are audio
`graph.voices[].playStart` offsets. Historical offsets such as
`-81.88517006800001` became a near-zero phase or zero; other values differed
by nanoseconds. The former rebuild reset every voice's `playStart`, restored
it only for worklets, and replaced it for active BufferSources with an origin
derived from the audible ring phase. These scalar equality failures alone do
not establish an audible playback defect.

Restore now rebases every saved browser `playStart`, including inactive,
ended and paused voices. A derived weak render-clock anchor keeps the saved
ring phase independent of that historical scalar. Source start offset,
looping, frequency, cursor progression and later rate changes retain their
meaning. Stop and a new Play invalidate the derived render anchor.

A second weak anchor retains the exact saved relative instant while its
rebased live field is unchanged. Capture advances it with the context clock;
real writes invalidate it through exact value comparison. This avoids losing
an existing quantization tick through addition/subtraction at a new epoch.
It applies to `playStart`, queue end and notification clock/segment instants.
No field, voice, digest, schema check or refusal was removed; quantization
units are unchanged. `audio-part.js` needs no change. Both added coverage rows
describe derived reconstructions of the complete saved graph.

The new unit test exercises actual host-audio, audio-part, codec/registry,
router and worklet processor functions with small fake AudioContexts. It
checks complete audio digests across changed epochs and repeated restores;
inactive/ended/paused/playing voices; waveOut streams; context running intent;
nonworklet/worklet paths; looping and rates 0.5/1/1.5; actual cursor movement,
later frequency changes and notify event crossing; exact nanosecond scalars;
Stop/new Play; and meaningful changed-state and schema-version negatives.
On published root fix `25d9fe1a1199b8afeb59797f9e704e1ca803df0a`
with unchanged audio, 14 cases fail and 5 pass. With this fix, all 19 pass.
Four existing audio suites plus live-root and codec tests pass. Discovery
classifies the new `test-*.js` file as unit.

The first normal FULL stopped at the callback producer hash gate, joined1
with no leaks and both output streams fully closed. The required lifetime
review was added; a separate seven-lease/native-supervised FULL passed with
all focused suites, no resource trigger, normal joins and no tracked PID
remaining. The lifetime review anchor command performed one read-only full
source scan outside the serialization leases during review preparation;
this procedural miss is recorded rather than claiming all scans were leased.
No compile, game, module or media work occurred in that scan.

The immutable retained seed remains
`P1-cave-early-earned-checkpoint-20261225/attempt2/original/earned.wasnap`,
SHA-256 `96017daa0254dcdfa26f805cad592accc98cde25d339e9f76d87d0896fa95ec6`.
No old failed scope, snapshot metadata, original media, peer-owned codec,
registry or ThreadManager file was edited. Source recovery is Git plus the
run's owned patches and retained module/seed references. No source tree or
media copies, worker, benchmark box or deployment were created. External box
ID, state, expiry and stop receipt are null. Final publication and closure
receipts precede `result.json`, written last.

## Actual original qualification and closure

`actual/restore/` failed HTTP preflight before Chrome, client or guest creation.
The Node Git source reader intercepted the proposed candidate disk overlay,
and the exact HTTP pin check correctly rejected published bytes with 404.
This scope joined1 with no leaks; all seven descriptors closed. Its callers
and evidence remain intact. Rather than weaken the pin, the author published
the tested code with an explicitly unproved Cave outcome, then used a new
`actual-published/restore/` namespace with pure published Git sources. The
first publication helper also refused before any Git operation because the
native child lacked inherited lease descriptors; that receipt remains. A
separate native-supervisor → seven-flock publication succeeded with immediate
strict pull/push. No old endpoint was reused.

The fresh published scope passed all seven actual lease checks before source,
module, media or HTTP preparation. It pinned 7,834 source entries, 445 local
media/dependencies, 167 compiler inputs and 11 frontend inputs; all 146 HTTP
preflight responses passed. It reused the canonical e12 module and exact
retained container, without forcing any fingerprint. The actual writable TTY
client returned its fresh nonce, Node24.18.1 identity and no-Boot proof before
the single Boot request. Seventeen actual browser expressions parsed offline;
authored controls exercised the actual finish branch and rejected direct
`action:quit` submission.

During Boot, the outer resource guard observed RAM below 3 GB while more than
two models were present. Its 224 samples retained minimum available RAM
2,800,685,056 bytes and disk 10,769,461,248 bytes. The last resource JSON was
overwritten by later cleanup samples; the exact triggering sample is not
retained. The cancellation assertion identifies the RAM/model condition.
The inner guard separately has no resource trigger, which does not negate
the outer guard's stop. No completed `snapshot-launch.json` or production
restore-return receipt exists. Offline browser logs contain no host-digest
mismatch, but that absence is not verification success or evidence that
restore reached comparison. Final guest state is unknown.

The original scope permanently closed: outer/native/client exit1, no leaks,
Chrome actually joined after SIGTERM with both streams at EOF, and controller
stdout/stderr reached EOF/gzip finish/fsync. Seven lease descriptors closed,
temporary roots were removed and all 179 recorded owned PIDs were absent.
These are physical closure receipts, not ordinary guest Quit or a successful
client finish. The future guardian and global current registry were unchanged.
No further original allocation or endpoint request followed the resource stop.
