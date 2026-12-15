# HMUSIC FLOAT output (6216, 2026-12-14)

This Windows 98 emulator API/audio change adds FLOAT to the existing bounded
HMUSIC implementation. It does not change interpolation policy or claim
proprietary BASS PCM equivalence. All fixtures are authored synthetic IT/PEs.

## Primary ABI evidence

The official [2.4 SDK](https://www.un4seen.com/files/bass24.zip) header declares
`BASS_SAMPLE_FLOAT=0x100`, `BASS_MUSIC_FLOAT=BASS_SAMPLE_FLOAT`,
`BASS_SAMPLE_8BITS=1`, LOOP=4, RAMP=0x200, and NONINTER=0x10000.
Its MusicLoad signature uses a QWORD offset and frequency argument, matching
the registered seven-word x86 import and its 32-byte stdcall cleanup.
The header SHA-256 is
`deb66f150ceada5370a13c9b96879105b9237f1bc5bf5f2f01b77eaecb524b78`.
The [6204 ABI investigation](bass-music-noninter-6204-20261214.md) independently
compares the official 1.8/2.3/2.4 headers: 1.8's FLOAT=0x10000 is a different
namespace and is not adopted. No BASS_GetVersion export is added or invented.
The downloaded header/archive and documentation bytes are pinned in the run.

The official [MusicLoad documentation](https://www.un4seen.com/doc/bass/BASS_MusicLoad.html)
specifies 32-bit floating samples, default 16-bit samples, and the LOOP,
RAMP and NONINTER combinations. Its
[floating-point channel contract](https://www.un4seen.com/doc/bass/float.html)
describes nominal range -1..+1 and preservation of overrange until final output.
It requires increased precision rather than conversion from quantized PCM16.
FLOAT does not imply DECODE, 3D, MONO, effects, seek or another resampler.
Those unsupported flags remain errors; documented DECODE/3D/speaker constraints
are not bypassed. 8BITS remains unsupported, including 8BITS|FLOAT (0x101):
no precedence between competing formats is invented. Every bit outside the
exact 0x10304 mask fails with error20 before temporary guest allocation or
host handle/voice publication. Existing NONINTER is nearest; the separate
optional JavaScript linear renderer setting remains separate.

## Format and transport

The mixer amplitude convention is unchanged. Normalized FLOAT is mixer PCM
multiplied by one half, the same amplitude as existing PCM16's
16384/32768 scale, without integer truncation or clipping. Output is
interleaved stereo IEEE-754 binary32 little endian: two channels, four bytes
per sample, eight bytes per frame. Windows x86 byte order is explicit at both
serialization and decoding; it does not depend on host typed-array endianness.
Signed zero and fractional samples below PCM16 precision survive.

FLOAT is recorded only as `float:true` on FLOAT records. PCM16 records acquire
no field. Reset, restart, replay reconstruction and snapshot retain the flag;
the renderer's DSP state and its default nearest interpolation do not depend
on it. Existing signed PCM16 serialization and clamp/truncate remain unchanged.

The exact host transport functions in lib/host-audio.js now use eight-byte
FLOAT frames for the bounded ahead queue and open stereo 32-bit voices.
The existing stream consumer reads Float32LE into Web Audio channel planes
once. It preserves overrange in those planes for the final device mix;
there is no early clip or second scale. Stream durations, byte positions,
snapshot voice formats and queue release already derive from channels and
bits, so need no separate changes. Peak measurement reads the same format
and bounds only the display meter. HMUSIC streams use this BufferSource
consumer, including snapshot reconstruction; the DirectSound ring worklet
is not on this path and is unchanged. Physical presenter and host-imports.js
are untouched.

## Validation

The new test uses independent literal IEEE words for negative, zero, signed
zero, positive, endpoints, overrange, sub-PCM16 precision, stereo and C00 tails.
An authored eight-voice stereo module checks every submitted byte and actual
consumer plane, retaining the existing IT right-pan 255/256 convention.
The literal FLOAT x LOOP x RAMP x NONINTER table exercises all eight FLOAT
combinations. Unsupported combinations fail atomically with no half handle
or output. Complete private state, events and RNG are checked across 22
Q/SD formats with ramp off/on, reconstruction, reset and dispose.

The public suite uses checked PE load entries and actual native WAT calls
for TIDs1..16, memory and file sources destroyed before play, all output
bytes, restart, thread errors, handle lifetime, global pause, C00 tail/zero
drain, stop/free, and pending SD/live NNA snapshots. A recording AudioContext
checks the actual production stream decoder, width and byte accounting.
Semantic mutants must fail for flags, width, byte order, scale, early
quantization/clip, absent schema fields, persistence and consumer mistakes.

Historical comparison independently evaluates all nine IT libraries from
local ed9a4986d13742e8ef15b5d442d59864900e3c1f: 512 FLOAT-absent cases plus
152 format/flow cases compare the entire state/schema/events/RNG and every
PCM byte with zero excluded fields. The causal check actually reverts all
three owned source hunks, runs the same saved PE+IT to old error20/no output,
and restores exact source hashes and literal FLOAT output. An additional host
comparison covers 32 cases and 544 checkpoints, including the entire production
audio snapshot in both headless and stream-consumer modes, with no excluded
fields. A public-output audit independently evaluates the old nine libraries
for every production pull: 1,168 pulls, 18,624,320 bytes and complete renderer
state/events/RNG match, including pending-SD/live-NNA snapshot continuations.
Fifteen JavaScript mutants and two compiled WAT mutants are semantic RED.

The final exact PATH24/flocked standard build passes with compiler RSS
297.1 MB and unchanged gates. Its retained 2,844,087-byte module has SHA-256
`1c74b3da3809e43911e3efbf6e0e8d76e8b848b72b9475dc81c97a083bac1e70`;
all 160 actual compiler input hashes match the separately retained facts.
All 50 current pure IT/FLOAT/NONINTER commands, full public IT/BASS/audio/ramp
regressions (including SC/SD/Q, 6156/6176 and volume slides), caller checks
and check-load-pe-callers pass. Final shared gates bind peer6212 descriptor-copy repair and exact obsolete
mutation-anchor companion at its final CLOSED hashes. Earlier interim
peer-test/producer drift, a stale mutation anchor, the first callback-census
rejection, a bounded pure-suite deadline, and the author CJS harness failure
are retained separately; the final executions use fresh scopes.

Final gates, first failures, compiler facts and actual process closure are
recorded in scratch/runs/bass-music-float-output-20261214T6216/result.json,
written last. Initial author fixture errors (C5 quantization and right-pan
255/256 expectations) remain retained. No original games, listening, Wine,
Windows oracle execution, CI, performance, deployment, full proprietary
player, clean module or full hostStop claims are made. No box is created;
box id/state/expiry/create/delete/stop receipt/watchdog are all null.
