# SimCity retained startup: effects loaded, device not initialized

Offline analysis of original process28515's retained startup narrows the next
sound diagnostic to the guest initialization gate. Seventeen effect-handle
words change from zero to nonzero, while the device-initialized word remains
zero. This is new analysis of an existing failed original, not a fresh game run
or a repair of its historical trace refusal.

The executable analysis and findings are in
`scratch/runs/P1-simcity-retained-init-diagnosis-20261230/`.
Run the retained `analyze.cjs` with a fresh output directory as its optional
argument when reproducing; it writes findings exclusively and refuses overwrite.
This is Windows emulator sound compatibility analysis. It executes no guest,
contacts no endpoint, changes no source or guest state, and reads no music
payload.

## Observed evidence

The retained [targeted startup attempt](simcity-targeted-sound-trace-fix-20261229.md)
is original28515, distinct from original25951's earlier silent road/bulldoze
observations. Its authenticated RAW is783,072 bytes, SHA-256
`71f95220d54e2e68d1bb3a8d75ac096738e94f788778c30cbd34f4e5c1454f2b`.
The analysis verifies its retained findings receipt, then the RAW length and
digest before interpretation.

All3,843 selected numeric words retain their matching direct hexadecimal word,
paired UI text and ordered synchronous dispatcher context. The captured stream
has503,127 numeric/UI pairs, no overflow, malformed records, context-read
failure, unpaired word or partial final frame. Its frozen classifier's
`unknown selected record boundary` error and90 unknown selected words remain
unchanged. This analysis does not issue a replacement trace acceptance.

The two retained snapshots use the same auto-data segment identity and bounds:

| Scalar observation | Before startup | End of observed startup |
| --- | --- | --- |
| Device-initialized word | 0 | 0 |
| Multimedia-mode word | 0 | 0 |
| Music-file basename | Empty | Empty |
| Effect handles | All17 zero | All17 nonzero |
| Sound-effects setting | 1 | 1 |
| Music setting | 1 | 0 |
| Host audio context / voices | Absent / 0 | Absent / 0 |

The complete selected provenance contains no module5 SOUND or module7 MMSYSTEM
context words, and no dynamic-module ordinal131 or132 context words. Those
contexts are explicitly selected by the actual observer. Module13/ordinal130
has18 complete entry-plus-loader groups: each has its16-word entry followed by
the five-word loader diagnostic for module13, ordinal130, entry segment70,
offset284. Raw stack words and sequence positions are retained in the derived
findings. Entry records alone do not establish guest return values or identify
which individual load failed.

## Consequence for the next run

The [retained guest-code analysis](simcity-sound-path-cause-20261229.md) already
places device initialization after the initialization-input load and before
effects submission. These actual startup snapshots now show the device flag
remaining clear while effects handles are populated. On the next fresh admitted
original, sample the same words and the final initialization-input load's
result and branch before the road/bulldoze effects check. A generic browser
audio-resume change or a fabricated successful OpenSound return is not supported
by this evidence.

This conclusion is limited to the captured main-instance startup interval.
It does not prove that no sound call occurred later, establish the reason for
the clear device flag, or explain original25951's zero sampled output. No
audibility, continuous-silence, performance, normal Quit, retirement or current
module gameplay claim follows. Both earlier failed originals remain failed.
No production fix is established or published here.
