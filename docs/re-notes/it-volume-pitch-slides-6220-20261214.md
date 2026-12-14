# IT volume-column pitch slides (6220, 2026-12-14)

Windows98 guest emulator compatibility, authored synthetic IT inputs only.
Source policy was fixed before admission, with SHA256/lengths and raw recovery
URLs in `scratch/runs/it-volume-pitch-slides-20261214T6220/references.json`.

ITTECH defines bytes105..114 as pitch down and115..124 as pitch up. The
primary is BSD3 it2play4ff2781, `InitVolumeEffect`, `VolumeCommandE/F`,
`InitCommandE/F`, `CommandE/FChain`, `PitchSlideUp/Down/UpLinear`.
Those routines plus `CommandD2` are compiled unchanged in an isolated
host/slave harness. `UpdateData` is inspected for call order, not compiled.
Synthetic minimal structs and the volume-init wrapper replace surrounding
player plumbing; unused G/H callbacks are stubs. Allocation/envelopes/mixer/PCM
are not primary oracles.
Independent MIT libxmp5c63c2f `xlat_volfx` maps each nonzero digit to four
ordinary E/F units. BSD3 OpenMPTf0ebb34 `ProcessEffects` explicitly orders
volume-column memory before effect-column E/F memory, and separates G init;
its configurable fine-portamento interpretation is not substituted for primary
`VolumeCommandE/F`, which always uses the whole recalled byte as ordinary.

A digit1..9 writes digit*4 to E/F memory; zero recalls that whole byte, including
EEx/EFx/FEx/FFx previously stored by the effect column. The primary passes this
byte*4 to frequency slide functions. The existing engine represents this as
period +/- byte, one period unit = four primary slide units: in linear mode,
16 period units per semitone and ratio2^(byte/192); in Amiga mode its period
is one quarter of1712 at C5. Thus at note60/C5=8363 the period is2880 linear
or428 Amiga; digit1 down yields2884 or432 on tick1; up yields2876 or424.
A recalledF3 is an ordinary243-unit step on every later tick, never a fine3
step. A simultaneous effect-column E/F overwrites memory after volume init,
then fine/extra-fine affects tick0 only; ordinary effect E/F latches its byte.
Later volume pitch runs before the main command. Speed1 has no pitch step.
Old Effects does not alter E/F timing. Shared G memory follows the same byte
when CompatG is clear; CompatG preserves separate G memory.

This task routes through the historical pitch engine: mathematical periods,
quantized tuning, existing cents/Q12/frequency mapping, linear0..7680 clamp
and Amiga negative-period/mute policy. Primary integer-frequency rounding,
lookup tables and channel-stop overflow differ; no full-player parity claim.
Each new volume pitch write clamps linear periods before the main write.
No change is made to absent-effect state/schema/events/RNG/output.

Admission is intentionally bounded to ordinary row commands/transport, D/E/F,
H/U/J/K, M/N, Q, supported S, V/W. Simultaneous G/L remain atomic refusals:
primary target/ongoing flags and InitCommandG11's pre-volume captured rate
need a separate lifetime proof. R/I/Y/O/P/X and their S variants are also
outside this pitch admission. D/K two-nonzero non-F operands, including zero
recalls, reuse the6212 atomic refusal pending primary delta-history proof.
A/B/C/D volume slides keep their descriptor,
copy, memory and ordering contracts exactly. Volume vibrato and every other
previously unsupported volume byte remain unsupported. Special commands are
resolved before admission; delayed cells initialize memory only at dispatch.
SC observes the preceding pitch step, SE masks volume init, S6 extends later
steps. Only the current foreground changes; older NNA tails retain base pitch.

Validation and final limitations are recorded below when executions close.

The direct effect engine keeps its existing bounds: linear writes clamp per
write to0..7680; Amiga writes can underflow and set pitchMuted. The renderer
retains its finite sample-step and +/-19200-cent admission limits. Authored
speed255 extrema explicitly expect those existing INVALID refusals (step on
up, cents on down), rather than changing the mixer or claiming all extreme
pitch trajectories render. The transport preserves every speed1..255 value.

Source recovery: [ITTECH](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT),
[it2play effects](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_m_eff.c),
[it2play pitch/update](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c),
[libxmp mapping](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c),
[OpenMPT ordering](https://github.com/OpenMPT/openmpt/blob/f0ebb34b6193e614f79bbc97e81440e715fafdaa/soundlib/Snd_fx.cpp).
The complete libxmp translator was compiled unchanged for all20 mappings.
OpenMPT is pinned source-policy corroboration; its full ProcessEffects routine
was not compiled. All retained source license notices accompany the harnesses.

The tracked new test exercises230400 literal byte/note/tick/header vectors,
1474560 E/F combined byte/base-boundary/tick literals,652800 real transport
ticks, full-byte zero recall including fine bytes,64 independent hosts,
new-note/instrument/default/neutral handling, H/U/J/K/D, separate/shared G
memory, foreground versus older NNA tails, SD/SC/Q/S00/SE/S6, inspection
copies, deterministic reset/rebuild, UMD,22 decoded formats and ramps OFF/ON.
Varying-signal ALL-byte PCM literals calculate pitch/frequency/cursor before
hashes. Ten meaningful JS semantic mutants are RED;125440 ambiguous D/K
direct/recall preflights preserve all state. The same saved input
with both actual whole owned production changes reverted restores old
UNSUPPORTED plus semantic RED; exact source SHA and entire state/output/PCM
restore afterward. Historical baselines compare all nine dependencies from
350fb8761 with zero state/schema/event/RNG/PCM exclusions, including6212
volume slides, nearest/optional JS linear, ramp OFF/ON and all22 formats.

The checked-PE public fixture also tests new pitch through PCM16 and FLOAT,
actual TIDs1..16 and all eight preexisting flag combinations,22 formats,
destroyed memory/file inputs before play, literal complete output, C00 tails,
zero end, restart and stop/free. FLOAT expectations are computed directly from
the independent sample/pitch/gain formula, without deriving them from PCM16.
Pending SD plus live NNA production audio snapshot frontiers are compared in
full. These are emulated guest API fixtures, with no Windows/proprietary BASS
oracle or complete-player claim.
