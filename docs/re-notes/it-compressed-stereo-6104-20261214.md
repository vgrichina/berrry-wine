# Signed8/16 compressed stereo IT samples (6104, 2026-12-14)

Present signed stereo IT214/215 samples now pass the bounded decoder, existing
stereo PCM mixer, renderer and public BASS transport. Compression flags13/15
(plus existing loop bits) accept conversion exactly1 or5. Cvt1 selects single
delta, Cvt5 double delta, independently of created/compatible version fields;
existing compatible-version admission remains0x214..0x215. Unsigned, raw delta
and other conversions remain unsupported. This is emulator audio compatibility
using synthetic inputs: no original games, Pocket Tanks, listening, Wine,
browser or Windows run. No historical proprietary BASS/player parity is claimed.

## Reference contract

Jeffrey Lim's [ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT)
defines frame counts, flags, conversion bits, absolute pointers and version
fields. Its historical stereo-unsupported statement does not establish stereo
layout. The pinned independent loaders establish the implemented extension:

| Source | Revision | SHA256 | License |
| --- | --- | --- | --- |
| ITTECH | retained primary text | `ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289` | Jeffrey Lim documentation |
| [libxmp itsex.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/itsex.c) | `5c63c2f7809dc6f17342df738a3dde5ca65221c9` | `c47190372247b4ac725cb91580a98f7c67e2c647bddf799eb2df95c81392d182` | public domain |
| [libxmp it_load.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c) | same | `fc46f030a2d1457db5afe0507a45462936e6931a4bb5ffafaa6bf921effff14a` | MIT |
| [it2play loaders/it.c](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/loaders/it.c) | `4ff2781db8e782a47625f676ab5df62e39367278` | `ddbdb90d4a44e9d51c1bbc547589ebd5f1818402f5d504a6bfda0e88de592aa7` | BSD3 |

Pinned libxmp `unpack_it_sample` calls the same decompressor twice on the same
stream, each call requesting Length frames. Thus ALL left blocks precede ALL
right blocks. it2play's LoadCompressed8/16BitSample has the same two independent
plane loops, reads each entire PackedLen payload, and explicitly resets the
additional integrator for every block. Both sources select mode from Cvt bit2.
itsex initializes width9/17 and both wrapping accumulators at each0x8000/0x4000
frame block. Controls change width without producing PCM or resetting sums.
The little-endian length word owns final bit/byte padding, even for partial
blocks. The right plane begins after the last declared left payload, never at
an offset inferred from the decoded length.

The run retains complete reference headers/licenses and hashes. The independent
reference compiles unchanged public-domain itsex plus the unchanged MIT
`unpack_it_sample` function; only includes are replaced with bounded file IO,
types and main.766 comparisons require literal asymmetric L/R PCM before hashes
and exact stream consumption, covering both sizes/modes, all256 bytes/all65536
words, all distinct width transitions, nonzero integrators, partial/full and
padded multi-block resets. This executes the loader's unpack function, not a
complete native player. Reference code is not a production dependency.

## Implementation and bounds

The existing bounded mono decoders already return consumed endOffset internally.
The shared extent walker now also returns its consumed position. Before any
PCM allocation, stereo preflight walks both complete planes for every sample,
using the same protected structures and next-pointer boundaries as compressed
mono. Output then calls the existing mono decoder once per plane, starting
right at the actual returned left endOffset. Fresh calls and existing per-block
locals isolate width and first/second integrators across channels and blocks.

Stereo retains6096's `channels:2`, `pcmChannels:[left,right]`, no `pcm`, independent
private signed typed arrays and frame-domain Length/loop coordinates. blocks is
left block records followed by right block records, each with a channel0/1 tag;
firstFrame is per plane. bytesRead/endOffset include both complete compressed
planes and padding. Mono fields, block records, PCM and work are unchanged.
Stereo charges every decoded byte once,16 units per block header and every
consumed bit. Historical IT2148 mono accounting stays intact. The only mixer
edit removes its explicit compressed-stereo refusal. Pan, separation, surround,
nearest addressing, ramps and release tails remain the6096 implementation.
No renderer/effects/state/sequence/BASS production edit was needed.

Integer/range/format/aggregate work, frame and byte checks precede allocation;
right truncation cannot borrow across block lengths or protected structures.
Same input sample pointers may alias, while decoded output and mixer copies
remain private. Same-buffer PCM planes, shared inputs, corrupt widths, block
overruns and unsafe lengths refuse before a mixer is returned. Existing caps
remain4Mi frames/8Mi bytes per sample and16Mi frames/32Mi bytes aggregate,
callers may only lower them. Exact32Mi decoder plus mixer-copy cases pass at
both sizes and modes; lowered budgets and a fifth sample refuse. Existing
renderer memory reservation covers decoded plus mixer copies.

## Validation and evidence

Run: `scratch/runs/it-compressed-stereo-20261214T6104/` (ignored). Tracked tests
read no run artifacts. The CC0 suite checks explicit asymmetric L/R literals,
all values, width forms, unused bits, odd offsets/slices, padded multi-block
endpoints, right-plane truncation, corrupt widths, block extent/bit overrun,
sample aliases and interior boundaries, private copies, shared/aliased PCM
refusal and exact work/byte caps. Fourteen meaningful mutants must turn RED:
admission, swapped/aliased planes, guessed consumed offset,8/16 padding and
block carries, wrong mode, caps,8/16 narrow sign, work and right preflight.

Whole owned decoder+mixer production hunks were actually reverted to5a79 on
the shared tree, making the SAME saved both-size/both-mode modules UNSUPPORTED
and the semantic suite RED. Restoration proves exact source SHA and per-plane
PCM hashes, then passes semantic rendering. Peer6100 is separately owned;
final gates require its CLOSED source/test/causalrestore pins.

Raw stereo versus compressed stereo semantic comparisons cover loop/sustain/
bidirectional/release/endpoints, O/SA offsets, differing C5 speeds, envelopes,
pan/surround, PPS/RV/sample vibrato, V/W/S00/J, NNA, repeat, uneven/zero chunks,
reset/stop/restart and seek via player frontier reconstruction. Live foreground
and background NNA voices must exist before matching997 continuation frames,
PCM and full state, ramp OFF/ON. Broad5a79 comparisons require full decoded
schema/work, complete result/events/state/all RNG and exact byte PCM for old
raw mono/raw stereo/compressed mono formats. Existing tests migrate only stale
compressed-stereo negatives/anchors: unsigned compressed stereo remains an
explicit unsupported control, and mono payloads missing a second plane now
correctly require TRUNCATED. All other conversion/corruption negatives remain.

Checked PE public BASS exercises both sizes/modes from memory/file slices,
literal submitted PCM, private input retention, finite C00 drain, restart,
live NNA snapshot continuation and stop/free, ramp OFF/ON. Final shared gates
include all IT suites plus6104/6100, caller checks, ramps and full public
raw/compressed mono/stereo, S00/J/K/R/I. Actual gate/build/publication outcomes,
source/module provenance, process closure and SHA-length manifest are recorded
in result.json, written last. No CI/performance/Windows/clean-module claim.

First authored fixture failures are retained: negative JavaScript remainder
and an alias test using a literal-header offset on an instrumented module.
Two immutable shared sweeps stopped at stale compressed-stereo refusals in
the high-offset and ordinary-offset suites, after9/39 and24/39 checks. Their
minimum unsigned-conversion migrations preserve refusal coverage; no decoder
defect was found. The first public sweep passed before that last test-only
migration; the final public sweep uses the complete revised immutable pins.
Historical6092/6072 SIGKILL causes remain UNKNOWN; those failed scopes are not
reused. Admission75 is a preguest WAIT, not an execution attempt. All parked,
frozen, rejected scopes and exact cleanup paths remain untouched, including
Caesar's unknown143 cause, Pocket Tanks and physical zzz1a/zzz2.23 Win98 oracles
remain unchanged. No remote box was created: box ID/state/expiry/create/delete/
stop receipt/watchdog are all null.

Final closed validation passed35 IT suites, four stream/worklet/mixer/LoadPE
caller checks, and ramp DSP/renderer checks. The final full checked PE public
gate passed raw/compressed mono/stereo8/16 IT214/215 and S00/J/K/R/I, with source
and test pins immutable before/after. Both Node24 PATH flocked builds passed;
tested/final module SHA256 is
`03c8064e52a49fa96a939825ea9cbfafcf31c344cc96c06c1bf0639314babf8a`
(2842262 bytes). Shared WIP compiler facts and patch are retained without a
clean-module claim.792 broad5a79 full result/state/events/all RNG/byte PCM and88
decoded schema/work comparisons are exact. Additional640 differing-C5/release/
effects comparisons and eight current I/R live-NNA997 frontier continuations
pass. Closed peer6100 effects `d515e88d`/state `b4344980`/test `3be787b1` and
the final migrated-offset pins remained unchanged. Local commit/publication
outcome and final closure/manifest receipts are in the run's result.json.
