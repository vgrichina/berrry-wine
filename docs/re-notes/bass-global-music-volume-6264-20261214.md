# Global HMUSIC playback volume (6264, 2026-12-14)

This Windows 98 emulator compatibility task uses authored guest PE/IT fixtures.
Guest API and memory operations serve the emulated program. No security
research, real input collection, reference DLL or original game is involved.
The earlier 6260 finding and its sealed evidence remain separate and unchanged.

The freshly retrieved official [BASS 2.4 SDK](https://www.un4seen.com/files/bass24.zip)
has SHA-256 `3a03ec9a33d0f4f9d167660da51c8bb1432e8977496995455ab137277d69636e`;
its `c/bass.h` has SHA-256
`deb66f150ceada5370a13c9b96879105b9237f1bc5bf5f2f01b77eaecb524b78`.
The literal definitions are SAMPLE=4, STREAM=5, MUSIC=6.
[GVOL_MUSIC](https://www.un4seen.com/doc/bass/BASS_CONFIG_GVOL_MUSIC.html)
documents integer 0..10000 and channel volume multiplied by global/10000.
[SetConfig](https://www.un4seen.com/doc/bass/BASS_SetConfig.html) returns BOOL,
reports error20 for unknown options and is independent of initialization.
[The library author confirms](https://www.un4seen.com/forum/?topic=6296.0)
in reply13 that configuration survives Free.

These sources do not explicitly establish a numeric initial default or the
specific response to an out-of-range GVOL_MUSIC request. Emulator policy is
normal full gain10000 initially; unsigned DWORD requests outside0..10000 fail
atomically with BOOL0/BASS error20, consistent with the existing sample-global
bounded range policy. This is not a proprietary Windows oracle. Only MUSIC6
receives initialization-independent/persistent treatment here. SAMPLE4 and
STREAM5 retain their existing initialization, validation, storage and reset
behavior. Unknown options retain existing error8 before Init and error20 after
Init; successful MUSIC setters clear the calling thread's BASS error only.
Win32 last_error is independent. No GetConfig, GetVersion, export or version
claim is added.

The existing WAT config6 word at BASS_STATE+28 stores optional value+1;
zero encodes the implicit full10000 default, and setting10000 canonicalizes it
to zero. This permits explicit mute0 and preserves every default byte without
another marker/global/layout allocation. Init/Free preserve this word while
resetting other state as before. The host's existing plain shared-audio HMUSIC
state stores an optional integer `globalMusicVolume` only for nondefault values;
full10000 removes it. No HMUSIC record gains an absent attribute field.

Host control op11 updates all existing HMUSIC production voice gains immediately.
New and restarted voices receive the same product before PCM submission. The
product is channel binary32 volume times the integer global divided by10000,
computed once with JS number precision; no 16-bit intermediate or PCM rewrite.
Sample voices and independent downstream wave/master mixer gains remain separate.
Setting volume does not seek, advance the renderer, change IT sample/channel/
global volumes, effects, events or RNG. The existing raw submitted-PCM meter
policy is unchanged; this change makes no post-gain metering promise.

The authored regression exercises production GainNodes and source graph edges,
literal PCM and decoded consumer planes across PCM16/FLOAT/unsigned8, mono/
stereo, loop/ramp/NONINTER; existing/future/shared-owner voices; per-HMUSIC
composition and precision; pause/stop/restart/global pause/end drain; snapshot
and Free persistence; all22 sample formats and pending-SD/live-NNA state.
Public cases use checked synthetic PE entries and actual TIDs1..16, with
private memory and file inputs destroyed before playback.

Thirteen host and seven compiled WAT semantic mutations produced assertion
failures. Actual whole-owned-two-hunk reversion on the same saved checked PE
and IT reproduced the old storage-only literal gain failure, then restored
exact source/module SHA and the entire snapshot/record/PCM/gain result.

All58 pure commands passed across a retained48-command prefix and ten fresh
remaining commands. The first fixed300-second scope reached its deadline;
its SIGTERM/actual close/both EOF remain a failed scope, without a deadline
extension or repeated completed prefix. Initial signed-handle and generated
region-module harness errors are also retained. Thirteen host mutations were
rerun on pinned Node24; the seven WAT mutations used pinned Node24/compiler
inputs, with the remaining four using an immutable in-memory source closure.

All75 isolated public functions passed on the final retained module, including
the new TIDs1..16/format/snapshot functions and existing SC/SD/Q, 6156, 6176,
6212, 6220, 6232, 6244, 6256, NONINTER/FLOAT/8-bit/mono/volume/ramp cases.
The maintained prior volume fixture only disposes completed consumer buffers
between its public cases; its literal assertions remain unchanged. Separate
literal18-gain and real16-thread error/store checks passed. Mixer, worklet DSP,
routing, release/connect-failure mocks, host-stop mocks and load-PE caller checks
passed. No actual AudioWorklet delivery or browser behavior is inferred.
The unchanged actual dual-instance public suite also passed after two
admission75 waits for a free pair; those waits started no guest or native
scope, held no partial allocation and did not repeat the75 completed functions.

The historical comparison independently evaluates all nine modules from
`d15fc4ff9`: 3072 attribute-absent cases plus328 format/flow cases. Complete
production host comparisons cover192 lifecycle cases/3264 snapshots and96
pending-SD/live-NNA cases/1632 snapshots. State/schema/events/RNG and every PCM
byte are compared with zero test-side exclusions. The exact Node24 standard
build passed unchanged gates, reporting325.2MB compiler peak RSS; all160 actual
compiler inputs, compiler/build fingerprints and final module were verified
against pre-execution pins. No timing is reported as a performance result.

Execution receipts, primary inputs, compiler pins, dual-instance/admission and
publication outcomes and final limitations are retained under
`scratch/runs/bass-global-music-volume-20261214T6264/`. No CI, Windows, listening, browser,
performance, clean-module, full proprietary-player or exhaustive hostStop claim.
No box is created; all box lifecycle fields are null.
