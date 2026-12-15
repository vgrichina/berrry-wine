# IT volume-column vibrato (6232, 2026-12-14)

Windows98 emulator compatibility using authored synthetic modules. No original
game or proprietary player is used as an oracle. No full-player parity claim.

## Primary contract fixed before admission

ITTECH's volume table assigns bytes203..212 to vibrato. Its table alone does
not establish nibble meaning or memory. BSD3 it2play4ff2781 `InitVolumeEffect`
settles those: byte minus203 is DEPTH, never speed. Nonzero writes digit*4 to
shared `VibratoDepth`; zero preserves the effective H/U depth, including fine
U units. It does not update `VibratoSpeed`, EFG, G, DKL or volume-slide memory.
The volume initializer's depth write does NOT double under Old Effects. It
writes even without a slave. H/U share that actual effective depth; K leaves
it alone. `VolumeEffectTable[7]` is `CommandH`, with no separate volume LFO.

Before production admission, SHA256/length checks verified retained primary
sources and notices. Unchanged `InitVolumeEffect`, `InitVibrato`,
`InitCommandH/U`, `CommandH5/H`, and `PitchSlideUp/Down/UpLinear` were extracted
and compiled in an isolated minimal host/slave harness. Synthetic scaffolding
provides the normal-note wrapper and unused G callback. Allocation, mixer and
primary PCM are not oracles.12555520 memory/phase/frequency/order cases include
all10 bytes, prior effective depths0..120, rates0..15, three waves, boundary
phases, eight flag combinations, and H/U initialization order. Independent
Amiga frequency literal8363->8377 pins a real pitch routine call. Complete
libxmp `xlat_volfx` compiles unchanged for all10 byte/digit mappings. OpenMPT
`VOLCMD_VIBRATODEPTH` calls `Vibrato(chn, vol)`; its configurable row processor
is source corroboration, not a compiled full-player oracle.

Sources: [ITTECH](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT),
[it2play effects](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_m_eff.c),
[it2play pitch/update](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c),
[libxmp](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c),
[OpenMPT](https://github.com/OpenMPT/openmpt/blob/f0ebb34b6193e614f79bbc97e81440e715fafdaa/soundlib/Snd_fx.cpp).
Recovery URLs, licenses, exact hashes and compiled-body hashes are retained in
`scratch/runs/it-volume-vibrato-20261214T6232/`.

## Retained engine policy and admission bounds

The existing H/U/K oscillator remains the numeric policy:64-phase truncated
mathematical sine/amplitude255, descending ramp, unipolar square, current-phase
lookup, truncated period offset, speed-zero modulation guard, old sign/tick0
phase rule. The primary uses256 phases, advance-before-lookup, old tick0 last
wave reuse, signed rounded slide units and integer/table frequency slides.
Primary volume-only new notes carry host phase. The existing emulator resets
phase when it observes a new voice identity; this new admission retains that
new-incarnation reset. A note-less row carries phase. Neutral rows restore
base pitch and pause the oscillator. No default phase or random generator is
changed. Random channel waveforms remain refused.

Depth is stored in existing H units: a nonzero volume digit writes digit in
modern mode, digit/2 in Old Effects, because the common old lookup doubles
those units. Zero NEVER rescales. H00/U00/K subsequently retain that effective
depth. No separate volume depth or speed memory is introduced.

Volume initialization follows notes/defaults. Later volume calls precede SC
retirement and SD dispatch. The final pitch stage consumes a copied descriptor
with the computed temporary offset; it does not advance again. Base/slid/target
periods stay distinct from audible modulation. Detached NNA tails retain their
base pitch, envelope and independent sample vibrato without channel modulation.
An SD cell initializes only at dispatch, using initialization timing even when
its dispatch ordinal is nonzero. S6 extends later calls. SE masks the volume
field: it does not reinitialize and does not call the volume LFO on repeat tick0;
that tick restores base pitch. Inspection copies the descriptor.

Qualified simultaneous commands are ordinary transport, D, M/N, Q, V/W, and
supported S6/SB/SC/SD/SE. Ambiguous two-nonzero non-F D bytes, including zero
recall of such a byte, refuse atomically. Simultaneous H/U/K remain refused:
primary initializers and later dispatch call the shared oscillator twice, which
requires a distinct composed arithmetic proof rather than an accidental second
step. Simultaneous E/F/G/L can capture the primary temporary frequency as a new
pitch base; J can replace it. These also remain atomic refusals. R/I/Y/O/P/X
and waveform-changing S variants are outside this admission. Sequential
H/U/K sharing is supported. Numeric packed-row final-channel ordering is
unchanged. All volume65..124 memory/order/copy/default behavior is preserved.

The voice-state edit only removes its obsolete effects-present203 barrier;
without the effects stage these bytes still refuse. Whole-row preflight precedes
allocation, defaults, memory and RNG mutation. Decoder, mixer, player, WAT and
GL are unchanged by this task.

## Validation

Run `node test/test-it-volume-vibrato-6232.cjs`. Tracked tests generate their
own inputs and never read retained runs. Final evidence and limitations are
recorded in result.json after all owned scopes close.

The literal matrices contain204800 H/U-to-volume depth/recall/tick/frequency
checks and249600 direct phase/rate/wave/flag checks, covering all64 phases.
Independent varying-signal PCM checks cover22 decoded formats and ramps OFF/ON.
Browser controls pass before ten assertion-reaching semantic mutants are
accepted as RED (the defaults mutant must restore the old UNSUPPORTED barrier).
New-note reset, no-note carry, zero recall, Old Effects normalization, double
advance, inspection copy, delayed/cut/repeated rows, all64 hosts, independent
sample-vibrato/envelope/RNG state and older NNA tails have explicit controls.

Actual whole owned production hunk reversion uses the SAME saved IT: the old
engine returns UNSUPPORTED and fails the literal semantic probe; restoring the
exact production SHA restores entire state/output/PCM, with no exclusions.
Historical comparison evaluates all nine real Git dependencies from3eaca49c4,
including1088 renderer/192 private-player cases,88 format/interpolation/ramp
cases,1920 volume65..124 cases,64 host-lifecycle cases/1088 whole snapshot
checkpoints and528 PCM16/FLOAT/8BIT output cases. These comparisons exclude no
state fields, schemas, events, RNG state or output bytes.

Initial author failures remain in evidence: a source extractor matched a C
prototype, a hand-calculated primary frequency literal was wrong, a speed255
pull exceeded the existing renderer cap, an authored old A-D+H combination was
correctly refused, and a cross-realm expected list needed a host Array. The
first mutant receipt before the browser control correction is superseded.
A peer final public run exposed guest-heap exhaustion in this test fixture: it
allocated a fresh guest input and thread instance per matrix cell. The fixture
now reuses one capacity-checked input buffer/path and sixteen actual TIDs; each
input is still destroyed before play. The failed peer scope is retained and
the complete public matrix is rerun against the corrected fixture.
Adding the new oscillator also required minimal old H/U/K semantic-anchor
migrations: each still corrupts its original H/U/K block and reaches RED.
Undefined125/127 volume bytes replace obsolete203/212 decoder negatives.
The render-stage poisoning case instead uses valid203 plus unqualified H48,
so it reaches row preflight before checking context and poisoned state.

The public fixture tests checked PE loading, actual TIDs1..16, eight existing
flag combinations, PCM16/FLOAT/8BIT, private memory/file inputs destroyed before
play, restart, finite C00 and zero-end drain, stop/free, and pending SD/live NNA
snapshot continuation. Public varying-signal output is compared with independent
literal PCM before output hashes. Snapshot continuation additionally compares
whole production audio state and all continued submitted bytes. Final build,
regressions, closure receipts, immutable peer pins and publication outcome are
recorded in result.json. No Windows, CI, performance, clean-module, proprietary
BASS, original-game, full-player or exhaustive hostStop qualification is claimed.
