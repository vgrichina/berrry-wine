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

## Follow-up: initialization file open actually fails

A second retained-data analysis in
`scratch/runs/P1-simcity-retained-openfile-diagnosis-20261230/`
correlates the eighteenth load with its nested OpenFile failure. Its executable
assertions also pass on independent output reproduction. No original is rerun.

The first17 module13/ordinal130 entries return to SCW5:07a2, matching the
effect-loading call in the retained original disassembly. The eighteenth
returns to SCW5:0980, immediately after the initialization-input load at097b.
Its loader record identifies entry segment70, offset011c. The observed segment
layout agrees with the nested OpenFile return at that library's0166.

That OpenFile entry and return are contiguous in the numeric stream, have
matching module1/ordinal74 context and return EIP, and remove14 bytes, matching
the far return plus its Pascal frame. AX is0xffff. The filename far pointer
is identical in the outer initialization load and nested OpenFile entry. These
checks establish a particular failed OpenFile return; they do not infer guest
library return values from unrelated adjacent records.

The same original's browser log is authenticated against its complete retained
custody inventory. It records17 successful named effect TSF opens followed by
one failed `C:\SOUND\.TSF` open at line223. The original loader's disassembly
compares AX with0xffff at0166, follows its error path and explicitly zeroes AX
at0179. SimCity's0980–0987 instructions store/test the load result and skip
initialization on zero. This supplies a concrete static control-flow explanation
for this startup's clear device flag. The guest-library return and branch
were not separately sampled, so that last step remains an inference.

The new view uses the now-known loader-record width solely for offline diagnosis.
The frozen historical classifier, its90 unknown words, failed original, absent
effects actions and incomplete closure remain unchanged. The cause of the
different original25951's zero sampled output remains unknown. No production
source changed.

Before changing INI precedence, adding assets or claiming an emulator sound
defect, a real Windows reference with the same43 nonmusic files and ordinary
Music No / Sound Effects Yes settings is needed. In particular, determine
whether ordinary effects work without SCWMUSIC.TSF and whether the same
initialization failure occurs. This follows AGENTS.md's rule that reference
behavior must come from a real Windows VM rather than Wine. No music file is
requested, read or fetched by this analysis.
