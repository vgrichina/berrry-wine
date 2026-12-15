# Unsigned RAW8/16 IT Cvt0 mono/stereo (6116, 2026-12-14)

The bounded decoder admits uncompressed IT conversion byte exactly0, for
8/16-bit mono and planar stereo. It centers offset binary once into the existing
private signed Int8Array/Int16Array planes. Signed RAW and compressed IT214/215
paths retain their representation and arithmetic. This is emulator audio
compatibility using synthetic modules, with no original games, Pocket Tanks,
listening, Wine, browser or Windows runs. No full-player or historical
proprietary BASS parity is claimed.

## Reference contract

Jeffrey Lim's [ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT)
sets Cvt bit0 independently of IMPS size/stereo/compression flags: clear means
unsigned, set means signed. Cvt0 also means Intel low/high words, plain PCM,
without delta, byte-delta or TX-Wave12 conversion. Length counts frames in each
plane; pointers and extents count bytes. Unsigned8 maps0/128/255 to-128/0/127;
unsigned16 maps0/32768/65535 to-32768/0/32767. Subtracting the midpoint is
identical to toggling the high bit then interpreting the result as signed.
There is a single zero; neither encoding introduces negative zero.

| Reference | Revision | SHA256 | License |
| --- | --- | --- | --- |
| ITTECH | primary text retrieved2026-12-14 | `ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289` | Jeffrey Lim documentation |
| [libxmp it_load.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c) | `5c63c2f7809dc6f17342df738a3dde5ca65221c9` | `fc46f030a2d1457db5afe0507a45462936e6931a4bb5ffafaa6bf921effff14a` | MIT |
| [libxmp sample.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/sample.c) | same | `0ce9f29c30d7c8c06c2a147a6b7c54896139de22acad9628e0ab9feaf7dd68a1` | MIT |

The IT loader sets unsigned conversion from Cvt bit0, independently of16/stereo
flags. sample.c's convert_signal adds0x80/0x8000 in unsigned wrapping storage,
an involution that implements the same offset-binary centering. Its stereo
converter reads ALL left frames then ALL right frames. ITTECH's historical
stereo-unsupported sentence does not specify stereo storage; the independent
loader/converter establishes that extension. Reference sources and license
bytes are retained with SHA/lengths. The run compiles unchanged convert_signal
and convert_stereo_interleaved functions, with only native types/IO/ABI glue,
and checks all256/all65536 values on both channels and asymmetric literals.
This executes converter fragments, not a complete reference loader/player.
Our strict structural, truncation, conversion and cap policy differs from
libxmp's forgiving short-read/loop repair and its additional supported formats.

## Implementation and metadata

No format is guessed from sample data. Present RAW admits Cvt0/1 only;
compressed data admits signed Cvt1/5 only. Delta, byte-delta, big-endian,
12-bit and compressed unsigned remain explicit failfast before PCM allocation.
16-bit words use explicit little-endian DataView reads at potentially odd file
and sliced-buffer offsets. Complete left then right planes center independently.
The original rawHeader, conversion, flags, frame count, bytesRead/endOffset and
empty blocks remain coherent. All PCM consumers continue to see signed values.

The mixer accepts original Cvt0 only with matching IMPS header flags/conversion,
length/data pointer, decoded frames, byte extent and empty raw block list, plus
the existing signed typed-plane, private-buffer, compression, size and loop
checks. Relabelling a signed header or supplying inconsistent hand-authored
metadata refuses. The mixer privately copies signed planes without biasing
again. No renderer, effects, voice state, sequencer or BASS production code is
edited. Absent sample semantics are unchanged.

Existing preallocation checks cover every sample's complete byte extent,
including later right planes, structures, all formats and aggregate bounds.
Raw aliases remain legal while output planes and mixer copies remain private.
Work charges actual copied bytes. The4Mi frame/sample,16Mi frame/module,
8Mi byte/sample and32Mi byte/module caps remain unchanged. Mono8 reaches its
aggregate frame cap at16Mi bytes; mono16/stereo reach32Mi bytes. Renderer peak
reservation still covers both decoder and mixer copies. No ceiling is raised.

## Verification and evidence

Run: `scratch/runs/it-unsigned-raw-20261214T6116/` (ignored). Tracked tests read
no run files. Literal tests cover every byte/word, midpoint/endpoints/zero,
asymmetric planes, odd words/slices, empty/absent samples, header/data/structure
failures, truncated right planes, private copies, aliases and work/byte caps.
Equivalent signed modules match complete normalized decoded schema/work,
bytewise Float32 output, all result fields/events/cursors/state and RNG. Only
original conversion/header/input-byte identity differs. Renderer checks cover
chunking, zero chunks, reset/stop/restart, repeat, normal/sustain/bidirectional
loops and release, physical ends, C5, envelopes, pan/surround, gains, random
volume/pan/sample vibrato, PPS, I/R and live NNA997-frame frontier reconstruction.
Literal mixer checks include antiphase, one-plane impulses, clipping and ramps.
Twelve meaningful mutants turn RED: admission,8/16 midpoint, XOR/sign, LE,
plane order, double bias, byte/work caps, plane alias and mixer metadata/cap.

Actual whole owned decoder+mixer production hunks were reverted to3fa53d3f5:
the SAME saved8/16 mono/stereo unsigned modules become UNSUPPORTED and semantic
rendering becomes RED. Finally restores exact source SHA and per-plane PCM SHA.
Broad actual3fa baseline comparison covers1080 full rendered results and120
complete decoded schemas/work for signed RAW8/16 mono/stereo, mixed tables and
compressed IT214/215 mono/stereo; complete state/events/all RNG and byte PCM
match. It omits I, added separately by6100 after that baseline; current I/R is
covered in unsigned/signed equivalence and live-frontier checks.

Checked PE public BASS exercises unsigned8/16 mono/stereo memory/file slices,
literal submitted PCM, finite C00 drain, private input retention, restart,
live NNA snapshot continuation and stop/free, ramp OFF/ON. Existing full public
signed RAW/compressed mono/stereo, S00/J/K/R/I, all IT suites, ramps, caller
checks and the flocked build are required at CLOSED peer pins before commit.
All256/all65536 values also pass literal normalized mixer output and signed
equivalence (263168 stereo output scalars across mono/stereo). An additional1296
C5/separation/surround/effects complete result/state/event comparisons pass.
Only three stale RAW Cvt0 negative arrays migrate0 to genuinely unsupported6;
compressedunsigned Cvt0 and signed-header relabelling controls remain intact.
Two existing signed RAW16/stereo corruption anchors now explicitly name
getInt16, preserving their signed byte-cursor/interleaved corruption after
unsigned getters were added earlier on the same line. All original mutants
still turn RED.

First authoring failures are retained: oversized player pull, a work mutant
anchored in the compressed helper instead of RAW, and a missing-pattern fixture
that first failed its earlier table-overlap guard; and the stale signed
byte-cursor mutation first hitting the new unsigned branch. The first closed
shared sweep stopped12/41 at peer5984's stale positional-setter corruption
anchor. The peer owns its companion anchor repairs; fresh shared gates must
use revised CLOSED pins. Failed scopes are never
reused. Historical6072/6092 SIGKILL causes remain UNKNOWN. Admission75 is a
preguest WAIT, not an execution attempt. All parked/rejected scopes, exact
cleanup paths, Caesar's unknown143 cause, PocketTanks and physical zzz1a/zzz2
remain untouched;23 Win98 oracles are unchanged. No remote box is created:
box ID/state/expiry/create/delete/stop receipt/watchdog are all null.

Final gates, exact pins/module provenance, local commit/publication outcome,
process closure and SHA-length manifest are recorded in result.json, written
last. No CI, performance, Windows or clean-module claim is inferred.

Final closed validation passes37 IT suites, four stream/worklet/mixer/LoadPE
caller checks and ramp DSP/renderer checks. The full public gate includes
signed RAW/compressed mono/stereo8/16 IT214/215 and S00/J/K/R/I/Y, with all
source/test pins immutable before/after. Sixteen unsigned memory/file public
cases compare EVERY submitted PCM16 byte against independent literals,
including physical end, ramp tails and the finite C00 zero remainder. Three
Node24 PATH flocked builds pass; the last uses the final five peer companion
anchor pins. Tested/final module SHA256 is
`03c8064e52a49fa96a939825ea9cbfafcf31c344cc96c06c1bf0639314babf8a`
(2842262 bytes), with shared WIP compiler facts/diff retained. The final current
Y-source3fa comparison again passes1080 full results and120 schema/work cases
with all relevant inputs immutable. Final peer effects/state/test pins are
`5f14926f`/`63ba69ed`/`f36535c2`; complete exact hashes are in the run.
