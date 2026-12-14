# HMUSIC mono output (6236, 2026-12-14)

This Windows 98 emulator compatibility change implements the documented mono
output selection for bounded HMUSIC playback. Inputs are authored IT/PE fixtures;
no original game or reference DLL is executed.

The official [BASS 2.4 SDK](https://www.un4seen.com/files/bass24.zip) header
SHA-256 is `deb66f150ceada5370a13c9b96879105b9237f1bc5bf5f2f01b77eaecb524b78`.
It defines SAMPLE_MONO=2 and MUSIC_MONO as its alias. Its MusicLoad declaration
has a QWORD offset, length, flags and frequency: seven x86 argument words,
matching the existing import and 32-byte stdcall cleanup. See the independent
[6204 ABI comparison](bass-music-noninter-6204-20261214.md),
[6216 FLOAT contract](bass-music-float-6216-20261214.md) and
[6224 unsigned8 contract](bass-music-8bit-6224-20261214.md).
The 1.8 bit namespace, GetVersion and interpolation defaults are unchanged.
Fresh official archive/header and documentation bytes were pinned before admission
in `scratch/runs/bass-music-mono-output-20261214T6236/references.json`.

[MusicLoad](https://www.un4seen.com/doc/bass/BASS_MusicLoad.html) specifies mono
playback. [ChannelGetData](https://www.un4seen.com/doc/bass/BASS_ChannelGetData.html)
specifies unsigned8, signed16 and floating samples. The
[FLOAT contract](https://www.un4seen.com/doc/bass/float.html) requires preserving
precision and overrange. These primary sources do not prescribe a numerical
stereo downmix, intermediate rounding or quantizer rounding. The explicit
emulator policy is the arithmetic mean of the mixed L/R values, before final
normalization, quantization and saturation. No per-side quantization/clipping
or intermediate Float32 store is introduced. This is not a Windows or
proprietary BASS rounding claim.

For mixed values L and R, let M=(L+R)/2. The existing mixer's twice-normalized
amplitude convention gives the following output contracts:

| Format | Mono bytes/frame | Mono conversion | Stereo bytes/frame |
| --- | ---: | --- | ---: |
| default PCM16 | 2 | clamp(trunc(M*16384), -32768, 32767), little endian | 4 |
| 8BITS=1 | 1 | 128+clamp(trunc(M*64), -128, 127) | 2 |
| FLOAT=0x100 | 4 | binary32 little endian of M/2, unclipped | 8 |

Normalization occurs once. The existing production consumer uses PCM16/32768,
(byte-128)/128 or Float32LE respectively; the meter bounds only its displayed
peak. The generic consumer and meter already use the channel count and need no
source change. Only HMUSIC admission and the two synchronous frame-width/voice-open
expressions change in WAT/host audio. A new anchored callback-review companion
covers those expressions; earlier reviews and physical presenter remain untouched.

| Flags combined with MONO | Result |
| --- | --- |
| neither 8BITS nor FLOAT; any LOOP/RAMP/NONINTER combination | PCM16 mono |
| 8BITS; any LOOP/RAMP/NONINTER combination | unsigned8 mono |
| FLOAT; any LOOP/RAMP/NONINTER combination | FLOAT mono |
| 8BITS and FLOAT; any LOOP/RAMP/NONINTER combination | error20, retained emulator policy |
| any unknown bit | error20, atomic refusal |

The exact allowed bit mask is 0x10307. The official docs do not specify
FLOAT+8BITS precedence, so the existing error20 policy stays explicit. No other
flag family is silently admitted. Nearest/default/NONINTER and the optional
JavaScript linear setting retain their separate behavior.

Only mono records acquire `mono:true`. Stereo records acquire no channel-count
or mono field. Reset, restart, pause, replay reconstruction, snapshots, end and
dispose preserve the requested format and channel count. Stereo serialization
branches remain unchanged. Historical comparisons use all nine IT libraries
from cd834d443 and compare entire records/schema/state/events/RNG/output and
entire production audio snapshots without exclusions.

The new test supplies independent asymmetric/cancellation/overrange/precision
literals, all256 unsigned quantization thresholds and their binary32 neighbors,
PCM16 boundaries and literal Float32 words. Q/SD fixtures cover all22 sample
formats with ramp off/on, partial chunks, reconstruction and zero drain.
Native public coverage uses checked PE load entries and actual TIDs1..16,
24 mono flag combinations, memory/file sources destroyed before play,
every submitted byte and actual production consumer plane, error reset,
handle lifetime, C00 tails, global pause, stop/free, and pending-SD/live-NNA
snapshots. Semantic mutants and actual whole-owned-source reversion use the
same saved synthetic PE/IT; details and first failures remain in the run.

Final gates, source/module/compiler pins, closure receipts, limitations and the
SHA-length manifest are recorded in the run's `result.json`, written last.
No CI, Windows oracle execution, performance, listening, clean-module,
full-player or proprietary-player parity is claimed. No box is created:
box id/state/expiry/create/delete/stop receipt/watchdog are all null.
