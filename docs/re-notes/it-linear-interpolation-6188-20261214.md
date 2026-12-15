# Opt-in IT PCM linear interpolation (6188)

This is a new JavaScript library mixer quality option for emulator audio
compatibility. It does not change the default nearest mode or the public BASS
flag contract. It makes no proprietary BASS, full-player, Windows, listening,
gameplay or performance equivalence claim.

## Source and math, recorded before implementation

Unchanged libxmp commit `5c63c2f7809dc6f17342df738a3dde5ca65221c9`,
[`src/mix_all.c`](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/mix_all.c)
defines LINEAR_8BIT/16BIT using the integer position and fractional part,
then applies gain. NEAREST_ROUND adds half a sample only for nearest; it
does not shift the stored cursor. Thus linear uses `i = floor(cursor)`,
`f = cursor - i`, `a + (b-a)*f`, divided by 128 or 32768. In reverse it
still reads spatial taps `i,i+1`; direction changes cursor advancement only.
The compiled integer kernel quantizes to signed16 precision; this library
retains its existing double arithmetic and final Float32 stores instead.

Independent literal example: samples `[0,64,-32,96]`, cursor `1+f`, fractions
`[0,.125,.25,.5,.75,.875]` yield signed sample units
`[64,52,40,16,-8,-20]`, normalized
`[.5,.40625,.3125,.125,-.0625,-.15625]`. No half-sample offset is added.
For asymmetric stereo, right samples `[96,-64,32,-128]` at the same cursor
yield `[-64,-52,-40,-16,8,20]/128`, independently of the left plane.

[`src/mixer.c` init_sample_wraparound](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/mixer.c)
uses loop start as the forward loop's first epilogue tap, and end-1 for
bidirectional loops. Linear will select these taps without modifying private
sample planes. A single-frame loop repeats its sole frame. Physical end
repeats the last sample as the existing guard. Active sustain takes precedence;
release selects the normal loop or physical end using the existing direction
and normalization policy. Prefix samples remain physical until reaching the
loop. Existing normalization, Q cursor reset, O offset, NNA, RNG and gain/ramp
arithmetic are outside this change.

Fresh source/header/license SHA-256 and lengths are recorded in
`scratch/runs/it-linear-interpolation-20261214T6188/references.json`.
The MIT notice is retained there as `LICENSE-mix_all.txt`.

## API

`createMixer(table, {interpolation: 'linear'})` and
`createRenderer(bytes, rate, {interpolation: 'linear'})` opt in. Omission or
`'nearest'` selects existing nearest sampling. Other values remain unsupported.
The mixer state reports the effective string. Renderer reset/reconstruction
retains the validated constructor option. Interpolation precedes volume, pan,
ramps, summation, master gain and clipping; it never interpolates mixed output.

Validation and publication receipts are retained in the task run.

## Boundary policy and source limits

The preserved double cursor determines the spatial pair in both directions;
reverse playback does not swap the two coefficients. For an active forward
normal or sustain loop the epilogue tap is loop start. For a bidirectional
loop it is end-1, repeating the upper endpoint consistently with this mixer's
existing `2*length-1` cursor policy. A one-frame loop therefore has equal taps.
At physical end the last frame supplies both taps; this also handles a loop
whose end equals sample length. A released sustain loop uses the existing
normal-loop selection and cursor normalization before taking either tap.
An offset at or beyond an applicable endpoint and Q retrigger retain the
existing cursor/direction/reset-generation behavior; interpolation adds no
second reset. Empty samples remain unplayable. Neither stereo tap can read
another plane. Signed8 and signed16 are normalized by 128 and 32768,
respectively, including their asymmetric positive rails.

The pinned libxmp `mix_all.c` is 23588 bytes,
SHA-256 `8f0a03008f35852029d586029ac308aefd8089c5bcb2cb67d193320e33a2ef10`;
`mixer.c` is 28292 bytes,
`72ff837d252050bb8cc93471ff955d17d109801c4d30e70d7a896f7bdd6553ad`.
The extracted MIT license is 1172 bytes,
`f474459bd5a6441b0a52dcbb869672c5b0fa6d9fd36bfae83540eea7b0d0138e`.
All required unchanged headers, the observational C driver, compiler command,
and input generators are retained with the run. The whole unchanged C kernel
was compiled; 786432 pair/fraction cases compared its integer result with an
independent weighted sum and the library's ALL Float32 values with a separate
floating-point expression. Integer quantization is explicitly different from
the library's Float32 output policy.

A supplemental boundary review after implementation used OpenMPT commit
`f0ebb34b6193e614f79bbc97e81440e715fafdaa`,
[`soundlib/ModSample.cpp`](https://github.com/OpenMPT/openmpt/blob/f0ebb34b6193e614f79bbc97e81440e715fafdaa/soundlib/ModSample.cpp),
17554 bytes, SHA-256
`f4bd3082bc4be0f8bbf34e9234062bc547a71925887a5a769fd2a1ef83b128ff`.
Its retained BSD license is 1621 bytes,
`2c999e99533c10a347916a72e075bacf10fcedeff793bd90d41d812b46161da2`.
`PrecomputeLoopsImpl` builds separate normal/sustain loop guards and copies
physical end and stereo channels independently. libxmp's wraparound helper
itself requires the normal-loop flag. These sources support the individual
tap/guard choices; this implementation composes them with the library's
already documented active-loop and double-cursor convention. OpenMPT's IT
ping-pong endpoint option and other players' encounter policies differ. This
feature does not revise numeric cached-row policy, packed-order behavior,
or claim complete agreement with either player's transport/mixer.

## Validation scope

The new tracked test contains separate literal ramp, impulse, saw and
asymmetric stereo cases at 0, .125, .25, .5, .75 and .875; exhaustive signed8
and signed16 values at eighth fractions; 22 maintained input formats with
ramps off/on; loop/reverse/release/end/offset/Q, rates and C5 tuning, clipping,
ramp tails, uneven chunks, repeat/reset and live NNA render-frontier rebuilds.
Assertions compare every Float32 PCM value before hashes. Fourteen semantic
mutants cover tap phase/index/direction, guards, loop wrap, sign/normalization,
stereo crossfeed, ordering relative to gain/clipping/ramp, ignored options,
constructor forwarding and option reconstruction. Existing unsupported SINC,
filter, corrupt-input and unknown-flag negatives remain negative.

The production JavaScript renderer is exercised with authored modules through
`tools/native-owned-command.cjs`. UMD VM coverage tests the browser export,
not an actual Worker. The current production BASS consumer does not expose
an interpolation option to a Worker; no Worker-linear contract is claimed.
BASS native-Wasm tests cover existing nearest/default and flags only. No new
public BASS or Win32 flags are introduced. A serialized mixer state includes
the effective option; rebuilding a renderer supplies that option explicitly.
There is no new snapshot API.

Fresh comparisons with reviewed `9a6a7e38ec05772886bbeae17270e387ba60e330`
load all nine historical IT dependencies independently. 2080 renderer cases
compare complete render results, events, work, every state field, all RNG
state and byte PCM for omitted/default/explicit nearest options. A further
192 actual private BASS player cases compare PCM16, complete input records,
inspection, live-frontier reconstruction, reset and dispose. No state fields
are excluded. Separate linear-versus-nearest checks cover 64 effect-flow/NNA
cases and 360 final peer-SD delayed-frontier cases, comparing all quality
independent state/events/RNG and exact reconstructed linear PCM/state.

Actual whole-own mixer/renderer hunk reversion used the same saved authored
module and saved linear option: the old implementation refused the option,
and its nearest PCM and the independent literal linear renderer check were
semantically RED. Restoring both exact source hashes restored every PCM byte.
This was a production-hunk test, not a RED caused only by adding a new test.

The native checked-PE public BASS run passed every maintained IT public suite
and music/ramp lifecycle suites using unchanged flags and nearest/default.
It covers checked loading, TIDs 1..16, private memory/file inputs, literal
PCM, C00 drain, restart, live NNA snapshots and stop/free. An initial run-only
Uxx caller incorrectly passed flag 1 for ramp ON; BASS correctly rejected it.
The corrected caller passes its established 0x200 flag. This is recorded as
a harness failure, not a production or legacy-BASS compatibility discovery.
Two existing raw-PCM denominator mutation anchors were qualified to target
the unchanged nearest expression after the new helper became the first
matching divisor; their original semantic corruption remains RED.

Receipts, exact pins, first failures, lifecycle checks and publication outcome
are in the run directory. The standard build's compiler RSS gate failed on
three build-and-retain wrapper attempts (437.4, 411.3 and 417.2 MiB versus 407 MiB), with identical Wasm bytes;
these failures are retained without changing the budget. The initial literal
`flock /tmp/wine-build.lock bash tools/build.sh` passed; the wrapper added a
Node parent solely to retain artifacts under the lock. The final literal
command outcome is recorded separately; this does not establish a causal
explanation of the RSS variance. No CI, performance, real Windows, listening,
original-game or clean-module qualification is implied. Prior UNKNOWN runs,
parked games, rejected continuations and their cleanup paths are untouched.

Final immutable pins passed all 46 maintained `test-it-*` commands, the new
linear test, producer mutation companions, pure caller/stop/ramp checks,
`check-load-pe-callers.js` and the literal standard flocked build. Its retained
Wasm is 2843433 bytes, SHA-256
`425bfcc65bdbeeded7a6402344edf4478d47fcd349e96002f97a576d6af5ef07`,
identical to the module used by the passing native public regression run.
All 160 compiler input hashes matched at retention. This shared-tree artifact
includes other owners' work; it is not a clean-module qualification.
