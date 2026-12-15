# IT volume-column volume slides (6212, 2026-12-14)

Implemented the previously refused IT volume bytes65..104 through the existing
instrument/pattern decoder, sequencer, voice core and renderer. Production edits
are confined to volume-column functions in `lib/it-voice-effects.js` and their
application/preflight boundary in `lib/it-voice-state.js`. The decoder and
sequencer already preserve the exact bytes; neither needed an edit. No sample
decoder, mixer, player, WAT, GL or physical presenter change belongs to this task.
This is Windows98 guest audio compatibility using authored synthetic modules.

| Encoded volume | Command | Digit | Application |
|---|---|---|---|
|65..74|A, fine up|byte−65|Once at note/default initialization|
|75..84|B, fine down|byte−75|Once at note/default initialization|
|85..94|C, ordinary up|byte−85|Each later tick while active|
|95..104|D, ordinary down|byte−95|Each later tick while active|

All four share one **digit** memory per host channel, initially zero. A nonzero
digit replaces it; digit zero recalls it across all four families. It is separate
from the whole-byte D/K/L memory and from volume-column G/pitch memory. Empty
hosts remember a digit without creating a voice. Suppressed cells do neither.
An instrument/new note performs existing defaults and allocation first; a neutral
row cancels the slide but retains the digit. Reset clears it. Memory and live
slide descriptors are lazy, so absent slides add no default fields or RNG draws.
Inspection copies the descriptor; mutating an inspection cannot alter playback.

## Sources and interpretation

Sources and licenses were SHA256/length verified before production edits. Exact
recovery URLs, revisions and hashes are in
`scratch/runs/it-volume-column-slides-20261214T6212/references.json`.

- Jeffrey Lim's [ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT),
  57898B, SHA256 `ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289`,
  establishes byte ranges, host/slave separation and flags. Its volume-byte table
  does **not** by itself specify zero-digit memory or every simultaneous effect.
- BSD3 [it2play4ff2781](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_m_eff.c)
  supplies the primary handler evidence: unchanged `InitVolumeEffect`,
  `VolumeCommandC/D`, `CommandD2`, `InitCommandD7`, `InitCommandD/K/L`,
  `CommandD`, `InitCommandS/CommandS`, and
  [UpdateData](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c)
  were extracted unchanged and compiled. Minimal harness structs and unrelated
  callbacks are explicitly synthetic; allocation, pitch, envelopes, mixer and
  primary PCM are not compiled reference oracles.
- MIT [libxmp5c63c2f](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c)
  corroborates the exact mapping. Unchanged `xlat_volfx` and the four A–D case
  bodies from `effects.c` were compiled, with400 independent memory vectors.
  The enclosing `process_fx` routine was not compiled. Its secondary slide
  accumulators and later volume clipping are not a substitute for the primary's
  individually clamped writes or endpoint-disable flags.
- BSD3 [OpenMPTf0ebb34](https://github.com/OpenMPT/openmpt/blob/f0ebb34b6193e614f79bbc97e81440e715fafdaa/soundlib/Snd_fx.cpp)
  corroborates shared volume-column digit memory, separate effect memory and
  first-tick fine slides. Unchanged `VolumeSlide`, `FineVolumeUp/Down` were
  compiled with20800 literals in a minimal IT context. Its row processing has
  configurable memory/no-propagation behaviors; its saturating routine does not
  model primary endpoint-disable lifetime. Those configurations are explained,
  not copied into a second oracle.

The implementation is independently expressed from these contracts; literal
expected states and PCM precede hashes. Current emulator implementations are
not the expected-output oracle. No full-player parity is claimed.

## Ordering, lifetimes and admitted combinations

Fine slides run after note/default handling and before the main effect, including
D/K/L fine changes and immediate D0F/DF0. Ordinary volume effects run before the
main tick effect, on tick1 onward, including at the SC cut tick. Each write clamps
separately to0..64. Crossing an endpoint disables that ordinary volume effect for
the rest of the row; merely reaching it exactly does not. A simultaneous ordinary
D stops after its own crossing. K's always-update dispatch continues calling D.
Old Effects does not change A–D timing. Speed1 has fine initialization only.

S00 retains existing whole-byte S recall before admission. S6 extends later
updates. SE masks the volume field: fine init is not repeated and an exhausted
ordinary slide is not rearmed. SD0/1 dispatches at tick1, other SD at its nibble;
volume memory/init waits for dispatch. Fine applies then, ordinary begins on the
following tick. On repeated SD, an older ordinary effect steps the departing
foreground **before** dispatch/defaults/NNA capture. SC retires after that tick's
ordinary slide. Q arithmetic follows volume initialization/update. Independent
volume G memory, existing main G targets and older NNA tails remain intact.

Admission is deliberately bounded. Besides no command and existing transport,
qualified simultaneous commands are D, G, K, L, M/N, Q, supported S, V/W.
L requires a live foreground and no remembered pitch-portamento rate. L with
pitch continuation, ambiguous two-nonzero non-F D/K/L bytes (including recalled
bytes), and other effect families still refuse before allocation, defaults,
memories or RNG mutate. Existing DCT/filter/MIDI/G restrictions also remain.
Error status follows the existing terminal-error contract. The state-only stage
explicitly refuses these effect bytes without its effect engine.

Only foreground note volume and its host note-volume memory change. Channel
volume, song gain, instrument/sample gains, envelopes and departing NNA volume
remain separate. Existing nearest sampling, optional JS linear interpolation,
ramp implementation and full historical D-only behavior are preserved. This
bounded coexistence policy does not repair unrelated primary/emulator differences.

## Reproduction and evidence

`node test/test-it-volume-slides-6212.cjs` exercises all40 bytes ×65 base volumes
×12 ticks ×8 header modes (249600 literals), 1305600 real transport ticks over
speeds1..255, all zero-digit family recalls, D/K/L order/clamps, empty/suppressed
hosts, note/instrument defaults, G, SD/SC/Q/S00/SE/S6, NNA/RNG, chunk/reset/rebuild
frontiers, inspection copies, UMD,22 formats with all literal PCM and ramps
OFF/ON, and semantic mutants. Optional JS linear is covered by constant-signal
literal vectors, separately from the public nearest route.

Isolated compiled primary harnesses cover832000 tick vectors,320 memory chains,
5062200 D/K/L order/clamp vectors and17004000 S-family cycle ticks. These count
bounded synthetic handler cases, not full reference-player playback.

Ignored evidence lives only in
`scratch/runs/it-volume-column-slides-20261214T6212/`. The same saved IT input
with **both whole owned production changes actually reverted** restored old
UNSUPPORTED and semantic RED; exact source SHA plus entire output/state/all PCM
restored afterward. The final rerun includes the descriptor-copy fix. Entire nine-dependency Git baselines use the f788759d5 /
ed9a4986 history, comparing complete state/events/schema/RNG/PCM with no exclusions,
including private frontiers and production audio snapshots with pending SD/SC and
live NNA. Each revision passes 1088 renderer and 192 private-player cases, plus 88
format/ramp/interpolation cases (all22 formats, nearest/optional JS linear,
ramps OFF/ON), including full reconstruction/reset comparisons. The
ed9 host passes 64 lifecycle cases / 1088 whole checkpoints over all eight flags.
The f788 host passes 32 cases / 544 whole checkpoints over its four supported
LOOP/RAMP combinations. Its rejection of NONINTER (introduced later by 6204) is
retained as the first failed broader historical host audit; it is not an output
comparison exclusion. No fields are removed from any compared state or snapshot. Current checked-PE tests verify LoadPE and actual TIDs1..16, all eight
LOOP/RAMP/NONINTER combinations, private memory/file inputs destroyed before play,
all submitted literal PCM, old tails, C00 finite drain, loop/restart, snapshot and
stop/free. `result.json` records actual final passes, first failures, closure,
source/compiler/module pins and publication result; it is written last.

No original game, Wine, browser, Telegram, remote box, deployment, Windows oracle,
CI, performance, clean-module or proprietary-player equivalence claim is made.
The23 retained Windows oracle files are checked read-only against the sealed
6200 manifest. Any first fixture/provenance failure remains in its spent scope.

Final validation: 55 current IT/audio/caller gates, the public IT/audio/ramp/FLOAT
regressions, compiled handler harnesses and the exact standard build passed at
the final immutable code/test hashes. Standard build used the unchanged RSS
gates; compiler facts identify 160 matching inputs and the retained module.
The snapshot-copy RED, obsolete anchor, earlier literal/mutant fixture failures,
pin-drift runs and f788 NONINTER rejection remain in closed evidence scopes.
