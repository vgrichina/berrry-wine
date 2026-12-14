# IT past-note controls S70–S72 (6244, 2026-12-14)

Windows98 emulator compatibility using authored synthetic IT inputs. This task
adds only past-note cut, off and fade. S73–S7F remain refused. No original-game,
Windows, Wine, CI, performance, proprietary-player or full-player parity claim.
Evidence is retained in `scratch/runs/it-past-note-controls-20261214T6244/`.

## Primary contract pinned before admission

ITTECH defines host/slave channels, instrument NNA and envelopes; its incomplete
effects section does not settle these commands. The decisive source is BSD3
[it2play4ff2781 InitCommandS](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_m_eff.c).
Every S70/S71/S72 branch calls `InitNoCommand` BEFORE traversing all slave
channels whose host number equals `(current host | CHN_DISOWNED)`. This
includes the just-displaced foreground when that cell triggers an ordinary new
note with NNA continue/off/fade; it excludes the new foreground. Effect-only
rows leave their existing foreground untouched. Instrument/sample defaults and
explicit direct volume/pan belong to ordinary note handling, not to the past
voice scan. Past notes from other channels are excluded even when they share
an instrument, sample or key.

S70 marks NOTE_STOP, replacing flags without a ramp and ORing with a ramp.
S71 ORs NOTE_OFF; S72 ORs FADEOUT. Neither clears previous release/fade flags,
changes the NNA mode, resets envelope positions or writes host/default volume
or pan. A zero fadeout decrement stays zero: off/fade need not silence a voice.
[UpdateInstruments/UpdateEnvelope](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c)
release envelope sustain immediately under NOTE_OFF; a normally looping or
disabled volume envelope activates fade, while a nonlooping released envelope
continues towards its end. Fade alone does not release envelope sustain.

S71 does **not** call GetLoopInformation for past slaves. The primary's physical
mixers consume cached LoopMode/LoopBegin/LoopEnd. Sample sustain therefore
keeps its existing binding, unlike explicit keyoff and primary NNA OFF which
call GetLoopInformation. The existing emulator NNA/virtual-release policy is
retained: S71 releases all instrument envelopes without the explicit keyoff
sustain-start delay and without changing `sampleReleased`. This distinction is
covered with held envelope and sample sustain controls. A broad reinterpretation
of sample sustain would be a separate feature.

[libxmp5c63c2f virtual.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/virtual.c)
scans background virtual channels by root owner. OFF uses NOTE_RELEASE rather
than NOTE_SAMPLE_RELEASE; CUT resets the voice, FADE uses NOTE_FADEOUT.
[OpenMPTf0ebb34 Snd_fx.cpp](https://github.com/OpenMPT/openmpt/blob/f0ebb34b6193e614f79bbc97e81440e715fafdaa/soundlib/Snd_fx.cpp)
corroborates first-tick background/master attribution. Its KeyOff, configurable
compatibility and fade/mixer arithmetic are not substituted for the primary or
existing engine policy. Licenses and SHA256/length/recovery URLs are retained
in references.json. No reference file is a runtime dependency.

The primary harness compiles the complete unchanged music, effects and tables
translation units against unchanged upstream headers. Real PreInitCommand,
InitCommandS, InitNoCommand, allocation/NNA, UpdateInstruments, UpdateEnvelope
and GetLoopInformation execute on synthetic valid descriptors. There are no
allocation/envelope stubs. Unused physical drivers are linker-discarded. This
is not a mixer/PCM or full-player oracle. Primary dead slots can receive flag
writes; emulator dead incarnations remain immutable and are never resurrected.

## Engine scope

The6176 final-cell numeric channel policy is preserved. It deliberately differs
from it2play's immediate packed encounter initialization; no duplicate packed
record can manufacture an extra incarnation here. Whole-row preflight precedes
memory/defaults/NNA/RNG mutation. S00 recalls exactly the remembered whole byte
in both transport and effects. S70–S72 replace S6/SC/SD/SE memory and vice versa.

The scan applies once after ordinary same-cell note/default/direct volume/pan
handling, before per-tick effects, envelopes and independent sample vibrato.
SE masks note/instrument/volume bits. Its primary repeat scan is idempotent for
the admitted subset: no new past incarnation can appear on that host during
a repeated row. No lazy persistent repeat descriptor or new default schema
field is needed. S6 extends ordinary envelope/fade ticks. SC/SD/Q on other
hosts retain their own lifecycle; later rows cancel pending host countdowns
normally. Combined volume-column effects65–124 and193–212, DCT-owned lifecycles,
instrument-only, special-note+instrument and unmapped S7 notes remain atomic
refusals until their additional initialization/duplicate ordering is qualified.
Existing volume-column behavior on all previously admitted commands is unchanged.

Channel, foreground and musical incarnation remain distinct. Only live,
disowned voices of this channel are touched. S70 ends a musical incarnation
once; existing renderer synchronization stops its DSP binding and preserves
the bounded eight-frame tail at8000Hz. Envelope/RNG processing for a stopped
core voice does not advance. This retains6200's explicit difference from the
primary ramp driver's final inaudible slave processing. There is no DSP/ramp,
mixer, renderer, BASS, hostAudio, WAT or GL redesign in this task.

## Verification

`node test/test-it-past-note-controls-6244.cjs` regenerates its inputs, literal
state and PCM without retained-run dependencies. Final results, first failures,
exact immutable pins, build/compiler facts, historical comparisons, meaningful
mutants, actual whole-owned-hunk reversion, native closure, publication outcome
and limitations are recorded in result.json after all owned scopes close.

The unchanged primary executes 855,180 traversal/order/lifecycle vectors,
including all64 hosts, all slave flag bytes, header/ramp/NNA combinations,
normal/disabled/sustained envelopes, zero fadeout, the real packed row reader,
SE/S6 repeats and whole-byte S00 replacement. The tracked fixture checks
24,576 literal ownership/lifecycle cases and14 meaningful semantic mutants,
with positive controls. It separately covers multiple old voices on another
channel, current/new foregrounds, retired and reused incarnations, direct
volume/pan, normal envelope loops, all three instrument envelope sustains, and
independent sample/channel vibrato.

The22-format matrix checks each past-note action with nearest and optionalJS
linear interpolation, ramps OFF/ON. Expected sample coordinates include the
existing C5=8000 tuning128=-98 quantization. The public matrix checks3,168
memory loads and two restarted plays per combination, plus private file inputs and
pendingSD/liveNNA snapshot continuation. C00 transport looping preserves NNA
voices; the independent literal includes those older generations. MONO uses
the separately Float32 mixed left/right values, averages them before output
quantization, and introduces no intermediate Float32 mono rounding.

Historical comparisons use all nine engine files at
`e0aeb543d652bc894bd10a01af6af447b2a76fa0`, with no state/schema/event/RNG/PCM
exclusions. Cases include all60 volume bytes65–124 and all10 bytes203–212,
all22 decoded formats, nearest/optionalJSlinear, ramps OFF/ON, all three public
output formats, private transport reconstruction and complete production audio
snapshots. Some reused evidence helpers retain older display labels; their
actual Git revision, source pins, executed vectors and full comparisons are
recorded explicitly.

The standard build uses the exact Node24 PATH/flock command and unchanged
budget/RSS gates. The retained module is tied to160 actual compiler input
facts checked before and after compilation; peerGL/audio WAT inputs are
bindings only. Runtime audio checks use that module and actual immutable JS
inputs without holding unexecuted GL source/test files.

Fixture-author failures (initial missing primary storage globals, obsolete
inspection access, default sample volume, fade ramp arithmetic, C5 coordinate
quantization, transport-loop NNA retention and mono precision) remain in the
run, alongside the expected old unsupported/semantic REDs and resource WAITs.
They are not hidden by hash updates or counted as production failures.

Actual whole-owned-hunk reversion restores all three production files from the
historical baseline, using the same retained authored IT input. The old engine
refuses admission. An admission-only diagnostic VM overlay then exposes its
missing past-note lifecycle as a literal PCM assertion failure; the overlay
adds no lifecycle action. Exact source SHA restoration recovers every compared
state field, event and PCM value. Other-channel, multiple-generation and dead
incarnation semantic controls live in the independent tracked fixture.

During final public regressions, fleet available RAM fell below the2500MiB
floor. The author stopped only the exact owned PID/start/process group, awaited
actual outer closure and bothEOF, retained the failure, and checked unchanged
source/module pins. The completed public prefix through6220 PCM is retained;
the four unfinished functions (6220 FLOAT,6224,6232,6236) pass in fresh isolated
process scopes. No deadline, stale endpoint, build budget, RSS gate or flag was
extended or changed. The actual dual-instance case and new6248 public/pure
interoperation also pass separately. Result metadata identifies this aggregate
coverage without calling the interrupted scope a pass.

A second fleet RAM dip stopped the author's pure-test group. The completed
CLI prefix is established by the parent advancing to each next child. The
last printed child (6220) was near the stop boundary, so its exit is marked
UNKNOWN and not counted from that scope. A fresh scope reruns that boundary
and only the remaining files, recording each actual child exit before the
next launch. Both resource stops and transient floor violations remain honest
gaps; neither interrupted outer scope is reported as passing.
