# IT S73–S76 foreground NNA selection (6256, 2026-12-14)

Windows 98 emulator compatibility, using authored synthetic IT modules. No
original-game, Wine, Windows, CI, performance, listening or proprietary-player
oracle claim. Evidence belongs to
`scratch/runs/it-nna-selection-20261214T6256/`; tracked tests do not read it.

## Source contract

ITTECH supplies the host/slave model and instrument NNA enumeration. Its
incomplete effects section does not settle selection lifetime. The decisive
BSD3 [it2play InitCommandS at 4ff2781](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_m_eff.c)
calls InitNoCommand first, then checks HF_CHAN_ON and writes the current
slave's NNA to 0/1/2/3. It does not write an instrument or persistent host
override. Thus an effect-only cell changes the live foreground; a note cell
first displaces the previous foreground using its existing NNA and initializes
the new voice, then sets the new voice's action for its eventual displacement.
Past voices and other hosts retain their actions, release and fade states.

[AllocateChannel and InitPlayInstrument](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c)
read the departing slave's NNA before initializing the incoming slave from its
instrument. This resets selection on every actual instrument allocation,
including note-only allocation with the same instrument. Empty rows and
keyoff without an instrument do not reset it. Cut/dead foregrounds cannot be
modified by selection; S memory still changes. An empty-host selection does
not become a pending override, but S00 can later apply the remembered whole
byte to a live foreground. Instrument-only and special-note-plus-instrument
initializers remain outside the admitted subset; Old Effects can reinitialize
an instrument there, so they cannot be inferred from command labels.

Sample allocation uses its host slot and ignores NNA. Selection can change
the sample voice's descriptive NNA while it is live; its next sample note
still cuts that voice. The emulator's new sample incarnation starts with its
existing NNA=0 default. The primary may retain an irrelevant stale NNA byte
in its reused sample slot; no persistent sample-NNA allocation is implied.

MIT [libxmp effects.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/effects.c)
and [virtual.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/virtual.c)
corroborate selection on the currently mapped virtual voice, not an instrument
default. BSD3 [OpenMPT Snd_fx.cpp](https://github.com/OpenMPT/openmpt/blob/f0ebb34b6193e614f79bbc97e81440e715fafdaa/soundlib/Snd_fx.cpp)
corroborates foreground selection and distinguishes configurable NNA reset
behavior. Those compatibility switches are not substituted for the primary.
Full source/license SHA256 and length pins and recovery URLs are in
references.json, verified before admission. External sources are evidence,
never runtime dependencies.

The compiled harness includes complete unchanged primary music, effects and
tables translation units and upstream headers. Real PreInitCommand,
InitCommandS, InitNoCommand, allocation, instrument/envelope initialization,
UpdateData and UpdateInstruments execute on synthetic valid descriptors.
Physical drivers are linker-discarded, without allocation/envelope stubs.
This establishes state/order/counter behavior, not primary PCM or a full
player oracle. The first harness compile error is retained separately.

## Engine policy

The existing voice `nna` scalar owns selection. No channel field or default
schema is added. Selection happens after ordinary note/default/direct volume
and pan handling, before tick effects and envelopes. A new voice always starts
with its instrument default, then a same-cell selection can replace it. The
existing renderer synchronization and bounded release tail consume ordinary
foreground displacement. No mixer, renderer, BASS, hostAudio, WAT or GL change
is needed.

S00 recalls a whole byte in both sequencer and effect memory. S73–S76 replace
other admitted S memories and vice versa. S6 extends normal ticks; SE repeats
mask note/instrument/volume bits, so repeating the same scalar selection is
idempotent. No repeat descriptor is introduced. Numeric final-cell channel
order remains the 6176 contract, explicitly differing from it2play's immediate
packed encounter initialization. Independent SC/SD/Q channels retain their
existing lifecycle and pending counters.

S77–S7F, selection with DCT, instrument-only, special-note-plus-instrument,
unmapped notes and volume-column effects remain atomic UNSUPPORTED before
memory, default, allocation or RNG writes. Direct volume and pan are admitted.
Existing restrictions on all previously admitted commands remain intact.

NNA OFF retains the engine's established virtual-envelope release policy:
release all envelopes without explicit-keyoff delay or sampleReleased. The
primary NNA OFF calls GetLoopInformation and releases sample sustain. This is
an explicit existing policy difference, not a new sample-sustain feature.
Fade does not release envelope sustain. Off/fade with zero fadeout need not
silence a voice. Cut retains the existing physical bounded tail while the
musical incarnation ends immediately; no DSP or ramp redesign is introduced.

## Verification

`node test/test-it-nna-selection-6256.cjs` regenerates literal voice ownership,
displacement, reset, whole-byte memory, sustain, fade and sample-format PCM
expectations. Public checked-PE tests additionally exercise actual TIDs1–16,
PCM16/FLOAT/8BIT, mono/stereo, private inputs destroyed before playback,
restart, finite C00 and looping, tail/zero drain, pending SD/live NNA snapshots,
stop and free. Queries and deterministic rebuilds retain the existing copy and
snapshot contracts.

The unchanged compiled primary passes 26,232 state/order/allocation vectors and
384 independent SC/SD/Q coexistence vectors. The tracked test covers 8,192
lifecycle cases, all four choices across 22 sample encodings, both interpolation
policies and both ramp settings, plus 15 semantic mutants. Actual whole-owned
three-file reversion restores the old UNSUPPORTED result; an admission-only
diagnostic exposes the literal PCM failure, and exact source restoration
restores all state, events and output on the same saved IT input.

Historical comparisons use all nine actual files from 04ab729be9, without
state/schema/event/RNG/output exclusions: 1,088 renderer and 192 private-player
cases, 264 S70–S72 format cases, 2,240 volume-column cases and 528 public-output
format/private-player cases. These are authored compatibility vectors, not
proprietary-player PCM or Windows observations.

Final gates pass: 57 isolated IT/audio/caller processes, five additional format
processes, separate ramp DSP/renderer and host-stop mock checks, 49 isolated
public functions (including the actual dual-guest function), two BASS caller
overlays and the required Node 24 standard build with existing gates. The
selection public function checks 4,224 memory loads and 48 file loads; its
input storage is destroyed before playback. All 23 retained Windows oracle
files are unchanged and were only read for identity verification. An attempted
unweighted ramp main was refused before process/guest admission; its pure and
public functions were then covered separately under the correct scopes.

Final execution receipts, immutable source/Node/compiler/module pins,
meaningful semantic mutants, actual whole-owned-hunk reversion of the same
saved input, complete historical nine-file comparisons without exclusions,
focused/full relevant regressions, standard build, publication, resource and
closure facts are recorded in result.json, written last. No remote box is
created: box ID/state/expiry/create/delete/stop receipt are null.
