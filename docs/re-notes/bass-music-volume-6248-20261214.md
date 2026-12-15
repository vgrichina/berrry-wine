# HMUSIC playback volume (6248, 2026-12-14)

This Windows 98 emulator compatibility task uses authored IT/PE fixtures.
It concerns emulated guest API/memory operations, with no reference DLL,
original game, real input collection or security research.

The official [BASS 2.4 SDK](https://www.un4seen.com/files/bass24.zip) header
SHA-256 is `deb66f150ceada5370a13c9b96879105b9237f1bc5bf5f2f01b77eaecb524b78`.
`BASSDEF` uses Windows `WINAPI`; ChannelSetAttribute takes DWORD handle,
DWORD attribute and float value. The registered API 3162 already has three
stdcall arguments. The value is the actual binary32 argument word, not an
integer numeric conversion. The existing x86 return/16-byte cleanup and
sixteen thread-local BASS error slots remain in use; Win32 last_error is separate.
No GetVersion or GetAttribute export is introduced.

[ChannelSetAttribute](https://www.un4seen.com/doc/bass/BASS_ChannelSetAttribute.html)
accepts HMUSIC and returns BOOL. Invalid handles use BASS_ERROR_HANDLE=5;
an unavailable attribute uses BASS_ERROR_ILLTYPE=19; invalid values use
BASS_ERROR_ILLPARAM=20. The existing emulator initialization convention uses
error8 before handle/value checks. A stale HMUSIC-shaped number must still
resolve to an existing owned record before an attribute/value can be accepted.

[BASS_ATTRIB_VOL](https://www.un4seen.com/doc/bass/BASS_ATTRIB_VOL.html) is
attribute2: zero is silent, one normal, and documented values above one amplify.
It acts on playback, leaving returned sample data unchanged. The
[default curve](https://www.un4seen.com/doc/bass/BASS_CONFIG_CURVE_VOL.html)
is linear. This implementation deliberately supports only finite normal
volume0..1. NaN, infinities, negatives and values above1 return error20,
without clamping or committing partial state. Above1 is valid in full BASS;
error20 here explicitly marks the emulator's bounded value subset, not a
claim that the official API forbids amplification. Logarithmic curves,
attribute slides/ramping and other attributes remain unsupported.
The official [NORAMP remarks](https://www.un4seen.com/doc/bass/BASS_ATTRIB_NORAMP.html)
say that full BASS always ramps volume changes after its playback buffer.
This bounded implementation uses the existing immediate production voice
parameter contract; it does not claim that proprietary smoothing behavior.
The IT music RAMP flag continues to affect the original musical PCM only.

The WAT handler dispatches genuine HMUSIC through the existing synchronous
host bridge, before sample-channel lookup. Host op9 decodes the float bits,
validates completely, then stores the optional transport volume and applies
it to the existing production voice. Op10 refuses other attributes after
record lookup. Sample-channel behavior is unchanged.

The production voice setter takes an exact linear number. A binary32 1/3
therefore remains `0.3333333432674408`; there is no 16-bit intermediate.
Gain changes reach the existing GainNode immediately. New/restarted voices
receive the saved gain before their first PCM submission. The private
transport's existing plain-record snapshot and reset behavior retain this
optional value without a player change. Records with no attribute call
acquire no new field, including across restart, reconstruction and snapshots.

IT sample/channel/global volumes already contribute to the existing PCM.
The channel output gain applies once after that PCM conversion; WAVE and
master mixer gains/mutes remain independent downstream nodes. BASS config4
is global sample-channel volume and must not also attenuate HMUSIC.
Existing config5/config6 storage is unchanged: implementing a new dynamic
GVOL_MUSIC/STREAM control is outside these owned hunks. No broader support
for those stored configuration values is claimed. The existing fallback
meter measures submitted raw PCM and bus gains; its channel-gain policy
is retained. No re-quantization, downmix, interpolation, sample/effect rewrite,
render-frontier advance or position/frame accounting is caused by setting volume.

The test checks actual production source-to-gain graph edges and AudioParam
values rather than accepting a new stored field as proof. It covers the
48 supported format/mono/loop/ramp/NONINTER combinations, literal PCM and
consumer planes, errors, precision, gain composition, pause/stop/restart,
global pause, snapshots and pending-SD/live-NNA replay. Public calls use
checked synthetic PE entries and actual TIDs1..16; memory and file inputs
are destroyed before playback. Whole-state and historical comparisons,
semantic mutations, whole-owned-hunk reversion, build/compiler pins and
native closure receipts are recorded under
`scratch/runs/bass-music-volume-20261214T6248/`, with result.json written last.

The causal check reverses the actual two production hunks, runs the same
saved checked PE and IT input to reproduce the old genuine-HMUSIC error5,
then restores the exact source SHA and byte-identical module and verifies
the literal PCM and production gain again. Fifteen host and five compiled
WAT semantic mutations detect incorrect handle/attribute/value/error,
precision, gain application and persistence behavior.

Attribute-absent comparisons independently load all nine IT modules from
`5465bc68f`: 3072 flag/transport cases plus 328 format/flow cases compare
entire records, schema, state, events, RNG and every PCM byte. Separate
production-host comparisons cover 192 cases/3264 complete snapshots and
96 pending-SD/live-NNA cases/1632 complete snapshots, with zero exclusions.
The test also changes gain while delayed notes and NNA voices are live,
and checks multiple HMUSIC/sample voice isolation and exact retirement.

The standard build passed with its existing gates and flags. Compiler
fingerprints, all 160 source inputs, Node and the tested module were pinned
before final execution. A concurrent-run RAM observation briefly fell to
2069MiB available despite passing admission checks. A later combined public
runner accumulated 1.4GB RSS and was stopped by its verified PID/start identity
when available RAM fell to 2379MiB. Its completed 37 IT functions and audio
prefix were verified after actual close/both EOF against the same input pins;
the sole unfinished mono function passed in a fresh isolated process. The run
retains both resource gaps rather than claiming the RAM floor held continuously.

All 56 current pure IT/audio commands passed, including the closed 6244
past-note controls and the new volume suite. Public regression coverage
includes the 37 current IT functions, ramp/audio, NONINTER, FLOAT, 8-bit and
mono suites. Existing BASS handler/PCM, terminal-stop mock and load-PE caller
checks passed; their compiler inputs were independently pinned before and
verified after execution. Actual dual-instance results and publication
status are recorded in the sealed run rather than inferred from these checks.

No listening, browser, original-game, Windows execution, CI, performance,
clean-module, full proprietary-player or exhaustive hostStop claim is made.
No box is created; box id/state/expiry/create/delete/stop receipt/watchdog
are all null. First failures and any incomplete gates remain explicit in the run.
