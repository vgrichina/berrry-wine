# Signed RAW16 byte-delta Cvt9: proven mono subset (6164, 2026-12-14)

The decoder admits exactly uncompressed signed16 little-endian **mono** Cvt9.
Stereo Cvt9 remains explicitly UNSUPPORTED. This is a deliberate source-proof
limit: the accepting primary loader selects a converter whose reader dispatch
requires mono. A generic stereo byte-delta converter does not establish an
accepting IT stereo route. No claimed stereo parity is fabricated.

This is emulator audio compatibility with authored synthetic modules and checked
PE imports. No original games, Pocket Tanks, listening, Wine, browser, Windows,
remote box, CI or performance run is used. There is no full-player or historical
proprietary BASS parity claim.

## Exact primary contract and disagreement

[Jeffrey Lim's ITTECH](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT)
identifies bit3 as PTM byte-delta conversion and bit0 as signedness. The fixed
[OpenMPT ITTools.h](https://github.com/OpenMPT/openmpt/blob/f0ebb34b6193e614f79bbc97e81440e715fafdaa/soundlib/ITTools.h)
assigns cvtPTM8to16 to0x08. Its
[ITTools.cpp](https://github.com/OpenMPT/openmpt/blob/f0ebb34b6193e614f79bbc97e81440e715fafdaa/soundlib/ITTools.cpp)
selects PTM8Dto16 for uncompressed16-bit samples with that bit. The
[SampleIO.cpp](https://github.com/OpenMPT/openmpt/blob/f0ebb34b6193e614f79bbc97e81440e715fafdaa/soundlib/SampleIO.cpp)
PTM8Dto16 branch explicitly requires mono16. There is no matching stereo
branch. Its ordinary stereoSplit integer-PCM branches do not accept this
encoding. Consequently the existing planar stereo contract is preserved,
but this task does not extend byte-delta admission to stereo.

[DecodeInt16Delta8](https://github.com/OpenMPT/openmpt/blob/f0ebb34b6193e614f79bbc97e81440e715fafdaa/src/openmpt/soundbase/SampleDecode.hpp)
starts its unsigned accumulator at0, adds the first byte, saves its low8 bits
as the output low byte, adds the second byte to the SAME accumulator, and
uses its low8 bits as the output high byte. It continues across words through
the entire sample. This is neither two independent low/high accumulators nor
a16-bit scalar delta. For byte deltas1,2,255,1,128,255,17,89 the signed words
are769,770,-32125,-4973. Low/high and high/next-low dependencies are observable.
Unsigned16 accumulator storage in the reference and an8-bit accumulator in
the implementation are equivalent modulo256 at each emitted byte; a mere
storage-width change is not claimed as a meaningful mutant. Saturating/clipping
that sum is meaningfully different and is tested RED.

Pinned [libxmp sample.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/sample.c)
corroborates the generic byte accumulator. Its8BDIFF branch uses twice the frame
count for16-bit input and resets per plane. However, the corresponding pinned
IT loader does not set8BDIFF. It is not an accepting Cvt9 IT loader and supplies
no proof of stereo admission here. Its endian processing also precedes byte
delta; no combined-endian conversion is inferred.

Complete primary files, licenses, revisions, URLs and SHA-length pins live in
ignored evidence `scratch/runs/it-raw-byte-delta-20261214T6164/references.json`.
The run compiles unchanged OpenMPT DecodeInt16Delta8 and libxmp convert_delta
fragments with only native type/ABI/IO glue. Their outputs agree with independent
literal prefix sums and the decoder for all65536 delta words, all65536 encoded
output words, alternating low/high deltas, nonzero runs, wraps and lengths past
0x4000 frames. This executes converters, not complete loaders or players.

| Source | SHA256 | License |
| --- | --- | --- |
| ITTECH | ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289 | Jeffrey Lim documentation |
| OpenMPT ITTools.h | 9d1bc8d891b6a5c7c93196c98f607097bc5db303abb9f5c428a7787d308cb1b5 | BSD3 |
| OpenMPT ITTools.cpp | dbc3e1430b1a713a1ff199c0930854e7253f4da20865c61023aea48efc3d719b | BSD3 |
| OpenMPT SampleIO.cpp | bcdf50616cc63cd5b8c57051dc3710c77ea3f9d6047fc617abccf15cd6fc2bfb | BSD3 |
| OpenMPT SampleDecode.hpp | 1804e14386ebf4540a9b78bbc683ffa361682c61feac8278171cc4f0f3e03c5a | BSD3 |
| libxmp sample.c | 0ce9f29c30d7c8c06c2a147a6b7c54896139de22acad9628e0ab9feaf7dd68a1 | MIT |
| libxmp it_load.c | fc46f030a2d1457db5afe0507a45462936e6931a4bb5ffafaa6bf921effff14a | MIT |

## Production change and preserved contracts

The new mono helper reads potentially unaligned bytes with DataView, integrates
once and assembles native signed Int16 output. Each call starts at0, so samples
and aliased input extents have independent accumulators. No RAW block boundary
is introduced. It runs only after every sample's formats, extents, structural
exclusions and frame/byte/work bounds pass. Work still charges actual bytes.

Mixer Cvt9 admission requires mono16, a private matching80-byte IMPS header,
original flags/conversion, length/data pointer, decoded frame count, exact byte
extent, compressed=false and an empty block list. The mixer copies already
signed PCM; it does not integrate. No renderer, effects, state, sequencer or
BASS production code is changed by6164.

Only exact stale RAW16monoCvt9 negative cases migrate in four owned companion
tests. RAW8 byte delta, stereo byte delta, unsigned byte delta, compressed
other-Cvt, scalar+byte-delta, endian+byte-delta and corruptions keep their
refusals. Existing RAW8/16 Cvt0/1/5, RAW16 Cvt2/3 and compressed Cvt1/5 retain
their code and representation. There is no broad bitmask acceptance. Per-sample
and aggregate limits stay unchanged, including actual32Mi decoded bytes.

## Verification

The tracked synthetic suite checks literals before hashes, full normalized
sample schema/work, all rendered result fields, byte PCM, events, cursors,
state and RNG against independently encoded equivalent signed PCM modules.
Coverage includes uneven/zero chunks, reset/stop/restart, repeat, normal/sustain/
bidirectional loops and release, physical endpoints, gains, pan/surround,
ramps, envelopes, sample vibrato, PPS/RV/NNA and live997-frame reconstruction.
Separate checks cover C5/separation/gain variations, clipping, I/R/Y/U/H/K,
version-independent headers, odd offsets/slices, empty samples, input/output
private copies, odd aliased sample pointers and preallocation refusal.

All65536 normalized mixer words produce131072 literal Float32 scalars.
Another56 literal scalars check gains/clipping/ramps. Twelve tracked semantic
mutants and an additional private-plane alias mutant turn RED. They cover
admission, saturation, low/high ordering and dependence, wrong word assembly,
scalar and double integration, artificial compressed-block reset, stereo and
compressed-mode confusion, byte cap and original-header validation.

The actual whole owned decoder+mixer production hunks were briefly reverted
to1932ac270. The SAME saved mono Cvt9 module becomes UNSUPPORTED and semantic
rendering becomes RED. The SAME saved stereo Cvt9 input remains UNSUPPORTED
before, during and after reversion. Finally restores exact source and PCM SHA.
Complete CLOSED7 own source/test/causalrestore pins were announced before peer
gates. All nine actual1932ac270 baseline dependencies are loaded independently;
1944 complete result/state/event/all-RNG/byte-PCM and216 decoded schema/work
comparisons match for signed/unsigned RAW8/16, scalar RAWdelta, RAW16 big-endian,
mixed tables and compressed IT214/215 mono/stereo.

Checked PE public BASS exercises the new mono format through memory/file slices,
caller input destruction before first play, EVERY submitted PCM16 byte against
independent literals, physical end/ramp tail/C00 zero remainder, drain, restart,
live NNA snapshot continuation and stop/free, ramps OFF/ON. The regression gate
also includes signed/unsigned RAW/rawdelta/endian/compressed mono/stereo,
S00/J/K/R/I/Y/U/S6 and TIDs1..16. Existing stereo formats remain tested.

First authoring failures are retained: two incorrect handwritten scalar values,
and two runs of a truncation check after a deliberate alias pointer relocation.
No production defect was found in those failures. The shared6156 peer warned
of stale mutation anchors after its initial CLOSED pins; superseded current-gate
outcomes are retained and final gates require its refreshed CLOSED test pins.
Historical UNKNOWN causes and parked originals remain parked, including all
rejected5348/5216/5248/4696/2928/SlaveZero scopes and exact cleanup paths,
/tmp/tls5624-board-read.txt, Caesar unknown143 and PocketTanks. No such path is
repaired, deleted or reused.23 Win98 oracles and physical zzz1a/zzz2 are unchanged.

Final combined gates, module provenance, first failures, actual native closes
and both EOFs, tracked PID absence, local commit/publication outcome and verified
SHA-length manifest are recorded in result.json, written last. No Workers are
created by this task's tests. Box ID/state/expiry/create/delete/stop receipt/
watchdog are all null. Source proof does not establish stereo Cvt9; that exact
subset remains unsupported.

The initial refreshed6156 CLOSED5 gates were later superseded when that peer
found a cross-row deferred flow-target issue. Their earlier public passes and
sweep outcomes are retained at their exact pins, without being represented as
final current behavior. Publication waits for the peer's new primary proof,
owned fix, whole-hunk causal restoration and refreshed complete CLOSED pins.

The superseded47-command sweep completed all43 IT suites and three audio
checks, then its final caller preload refused the peer's changed sequencer
pin. Its immutable=false receipt and actual closed process are retained;
this is a pin-guard failure, not a caller regression. Fresh final gates use
peer FINAL CLOSED5 after the deferred-target fix and final causal restoration.
Admission75 before guest start is recorded as WAIT, with no slots retained.
Two further meaningful mutants reject cross-sample carry and a second midpoint
offset. A supplementary comparison initially used duplicate channel0 cells;
its corrected distinct-channel producer is normative for combined S6/SE/flow
coverage. Both outputs are retained, without overstating the earlier coverage.

Stereo evidence has a specific limit: the original actual-reversion stereo flag
control had a mono-sized payload, so it proves early format refusal only. A
separate native scope first validates complete RAW8/16 stereo extents, then
sets exact Cvt9 and checks both actual1932ac and candidate refusal. No stereo
conversion, right-plane integration or stereo semantic causal parity is claimed.
