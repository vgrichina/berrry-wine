# Pocket Tanks v1.6 shareware

Local-only app ids `pocket_tanks` and `pocket_tanks_installer`. The pinned
original installer is
`test/binaries/candidates/pocket-tanks-installer/ptanks.exe`; an optional
prepared browser payload lives below that directory at `installed/` and remains
gitignored.

## Provenance and license boundary

- Official page: <https://classic.blitwise.com/pockettanks.html>.
- Official installer: <https://classic.blitwise.com/ptanks.exe>.
- Installer SHA-1: `1f10dd5830eecf117bc10daf7e85d29f364dbdc2`.
- Installer SHA-256:
  `a3d7da899ab2d3cdd33c6b10747478628175c5a5e0c215eb43a629e6cf98c982`.
- The publisher identifies this edition as shareware. That status makes it a
  valid local compatibility fixture under the candidate policy, but is not by
  itself an open-source license or an unconditional public redistribution
  grant. Keep both installer and installed assets out of public deployment
  until the package terms are reviewed for that specific use.

## Native installer path

`ptanks.exe` is a bootstrap rather than the final wizard. It writes a generated
Inno Setup child beneath `C:\windows\temp` and launches it with a package-specific
`/SL4` command line. `test/test-pocket-tanks-candidate.js` uses
`--capture-launch` to snapshot that child and its exact argument string from the
guest VFS, then starts the captured child with the original bootstrap mounted at
`C:\ptanks.exe`.

This is not host extraction. Both executable stages run in Wine-Assembly; the
host receives an installed VFS only after the guest installer reaches its
completion page. The test verifies that the resulting payload contains both
`pockettanks.exe` and `ptloader.exe`.

The Inno Install button must be delivered through the normal mouse input queue.
Calling its window procedure directly from control-channel `eval` starts the
first extraction operation but loses the yielded continuation. A queued click
at `(515,467)` keeps that continuation owned by the guest run loop and completes
the installation.

Set `PREPARE_POCKET_TANKS_DEBUG_WEB=1` while running the test to copy the
emulator-installed game to the ignored `installed/` directory and generate its
`.wine-assembly-browser.json` manifest.

## Frozen gameplay route

Run the end-to-end candidate gate with the CLI build already present:

```bash
node test/test-pocket-tanks-candidate.js
```

The game phase uses `--control-stdin --frozen`. It runs short explicit step
bursts and blocks on stdin with no emulator work between commands. The route is:

1. Poll screenshots until the Deluxe offer has finished loading, then click
   **Maybe Later**.
2. Click **Start** on the title screen.
3. Capture the mode menu and click **Target Practice**.
4. Poll for the red `PLAYER 1` HUD, which distinguishes the battlefield from
   the stopwatch loading frame.
5. Capture the battlefield, click **Fire**, and capture the changed frame.

The two final 800x600 frames must contain substantial game art and differ after
the shot. They are written to
`build/pocket-tanks-candidate/gameplay-a.png` and `gameplay-b.png`; the original
installer completion frame is retained beside them.

Pocket Tanks uses the legacy BASS API. Wine-Assembly now loads the installed
PCM WAVE effects through the VFS into typed BASS sample/channel handles and
plays them through the shared host voice mixer; pause, stop, channel limits and
freeing reach the same real voice lifecycle used by DirectSound and waveOut.
`test/test-bass-pcm.js` pins that path independently of the candidate package.

The two installed `.it` tracker songs and compressed stream formats remain an
explicit boundary: `BASS_MusicLoad` and `BASS_StreamCreateFile` return a real
BASS format error and no handle because the emulator has no tracker/stream
decoder. The gameplay gate therefore claims working sound effects, not music.

## Original IT music boundary, 2026-12-12

Run `pocket-tanks-bass-it-music-compatibility-fix-20261212T4120` closes with
**music unsupported**, not a compatibility fix. No decoder, dependency,
HMUSIC handle, music voice, or production source change was added. Neither
original song was decoded through the production path. Changing music PCM,
event progression, music loop/play/stop/free/reload, owner-thread playback,
effect coexistence, and candidate/reversion/corruption controls remain unproved.
The existing PCM tests are not evidence for those missing music behaviors.

### Recovery without running an installer

The installer and installed files were missing on this box. The official URL
above was downloaded into the missing installer path and both pinned hashes
matched. `innoextract` recognized Inno Setup data version 5.1.10 directly in
the original bootstrap. This command recovered only the two music assets into
the ignored run directory:

```sh
innoextract --extract --include app/pocket.it --include app/music/ingame.it \
  --output-dir scratch/runs/pocket-tanks-bass-it-music-compatibility-fix-20261212T4120/extracted \
  test/binaries/candidates/pocket-tanks-installer/ptanks.exe
```

No executable code was run or inspected, no license agreement was accepted, and no
installed payload, INI, registry, save, or browser manifest was copied back.
Do not use the existing installer test for this narrow format investigation:
it actively selects the license acceptance radio button and later fires a shot.
The task's permission excludes those actions.

| Original asset | Bytes | SHA-256 |
|---|---:|---|
| `app/pocket.it` | 181840 | `5e59cddc5190b2c13ba44172edf7aa1453c2d112c005f2df5531d0b26bf93672` |
| `app/music/ingame.it` | 278738 | `259d60d304a7b08e337ad179b17b112631908d0128f8a436d88b7682f1fefb24` |

### Required format behavior from the original data

`inspect-it.cjs` and `it-features.json` in the run retain a bounded data-only
header/instrument/sample-header/packed-pattern inspection. Every nonempty
pattern consumes its declared byte count exactly. This is a structural audit,
not validation of compressed sample bodies or an execution trace. The
interpretation follows Jeffrey Lim's primary
[ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT).
The IT214/IT215 distinction follows OpenMPT's primary
[ITSample::GetSampleFormat](https://raw.githubusercontent.com/OpenMPT/openmpt/master/soundlib/ITTools.cpp):
compressed samples with conversion byte 1 select IT214, not IT215 double delta.

Both files have `IMPM`, creator version `0x0216`, compatible version `0x0214`,
and flags `0x000d`: stereo, instrument mode and linear slides, with old effects
and compatible-G flags clear. Every populated sample is compressed, signed,
8-bit mono with conversion byte 1. Intro has 10 populated samples plus two
empty headers, 10 instruments, 26 patterns of 96 rows, speed 4/tempo 125.
Ingame has 11 populated samples/instruments, 31 patterns of 128 rows, speed
6/tempo 125. Their declared sample lengths total 237677 and 426469 frames.
There are forward sample loops in both and enabled ping-pong loops in ingame
samples 2, 4 and 9. No sample sustain loop or sample auto-vibrato is enabled.

Instrument note-to-sample maps have no note transpositions and map each
instrument to its corresponding sample. NNA cut and continue occur in both;
ingame instrument 4 additionally has NNA note-off and fadeout 18. Intro
instruments 7/8 have random pan amounts 16/13; ingame instrument 3 has 32.
All volume and pitch envelopes are disabled. Ingame instrument 4 has an
enabled pan envelope at file offset 2543, flags 7 (on, loop and sustain),
nodes `(tick,value) = (0,0), (43,15), (101,-16), (139,-1)`, and both loop
and sustain node ranges 0..3. Skipping envelopes would lose required behavior.

The pattern union referenced by the stored order prefix before the first FF
uses channels 0..11 in intro and 0..14 in ingame. It contains ordinary volume
column settings, note cuts, packed mask reuse, and these effect families:

- Intro: C pattern break (`C00`), D volume slide including remembered `D00`,
  E pitch slide down (`E00/E10`), G portamento including `G00`, and H vibrato
  including `H00` and nonzero speed/depth settings.
- Ingame: B order jump (`B03` in pattern 14, row 127, channel 0), D including
  fine down `DF2`, E, G and H with their remembered parameters.

The inventory also covers patterns outside that prefix: no additional effect
families occur. Prefix-union event counts are not dynamic playback counts.
In particular, ingame's B03 targets order 3, so a correct bounded decoder must
handle the backward jump and its repeat region. Treating every FF-terminated
order list as a simple PCM buffer loop from time zero does not establish that.

### Exact production boundary and public reproduction

`handle_BASS_MusicLoad` in `src/09a3-handlers-audio.wat` rejects before reading
the file, allocating music state, parsing a pattern or opening a voice. It
returns 0/error 41 when initialized (8 before initialization). `MusicFree`
rejects handles; the existing channel lookup accepts only the generated B2
sample-channel records. The shared host mixer has real PCM voice lifecycle
operations, but there is no tracker decoder/scheduler or HMUSIC lifecycle
connecting the original files to those operations. This is the precise
unsupported boundary; it is not evidence that these original songs are bad.

`public-boundary.cjs` in the run loads an authored PE32 with checked
`checkLoadPeEntry(e.load_pe(n))`, invokes imports through x86 CALL/IAT, and
uses real TIDs 1..16. Both originals and an authored 306-byte two-note IT file
return 0/error 41 with no host voice, preserved Win32 LastError and correct
stdcall cleanup: 48 music observations, 198 total public API calls. The
script deliberately exits 1 with music acceptance **RED**. Unsupported and
truncated inputs also receive no handle. There is no candidate GREEN result.

The authored sample-mode fixture specifies C5/C6, one tick per row at tempo
125 (20 ms per row), C5Speed 8000 (8000/16000 Hz), signed sample values
`[-128,-64,64,127]` and forward loop `[0,4)`. These are format-oracle inputs
and expectations, not measured emulator PCM. No positive timing, pitch,
sample-decompression, envelope, output-bound or truncation acceptance suite
was completed. Run-dependent tests stay in the ignored run, not tracked tests.

The maintained libopenmpt option was inspected, including its
[BSD license](https://lib.openmpt.org/libopenmpt/license/) and official
[Web build](https://lib.openmpt.org/libopenmpt/download/). Version 0.8.10's
distribution contains a 1253597-byte Wasm decoder plus 93911-byte JS loader;
the fallback JS-only decoder is 2605668 bytes. No dependency was integrated
or vendored, and no claim is made that integration is impossible. A complete
change still needs bounded decoding/loop semantics and the public BASS/host
voice ownership and Close/retirement proof required by this task.

Validation for this notes-only change: Node 24.18.1, locked full build PASS;
`test-bass-compat-handlers`, `test-bass-pcm`, `test-audio-worklet-release`,
`test-host-stop-terminal`, `test-pe-entry-return` and
`test-load-pe-callers-checked` PASS. The separate public music reproduction
remains RED. No browser/gameplay run, Windows BASS reference, performance or
audio-quality comparison was performed.

## IT214 sample decoding stage, 2026-12-12 (4132)

Implemented `lib/it-sample-decoder.js`, a reusable UMD library exporting
`ITSampleDecoder` in browsers and the same API through Node `require`. This is
sample-format data processing only. `BASS_MusicLoad` remains 0/error 41;
sequencing, instruments, envelopes, effect memory and BASS voice integration
remain unimplemented. This stage does not establish music playback.

- `decodeIT214(bytes, frames, options)` returns native `Int8Array` PCM, exact
  frame count, consumed end offset, and per-block payload extent/bit count.
  `offset`/`endOffset` bound the input slice. Blocks reset width to 9 and the
  single delta accumulator to zero every 32768 frames. Width changes consume
  bits without emitting frames. Signed arithmetic wraps at 8 bits. Declared
  block lengths own padding, including unused tail bytes; those bytes are
  skipped when locating the next block. Bits never spill across that boundary.
- `parseSampleHeader(bytes, offset)` retains all 80 IMPS bytes independently
  of the input, plus parsed flags, signed-format information, C5 speed,
  volume/pan, vibrato and both loop descriptors. Loop ends are exclusive frame
  coordinates. Disabled loop coordinates/direction bits survive unchanged.
- `loadITSampleTable(bytes, options)` bounds the main header, order/pointer
  tables, sample headers, instrument/pattern extents and optional message.
  Structural ranges cannot overlap; nonempty sample data cannot start within
  one or decode across the next structural/data pointer. Every sample's format
  and the aggregate allocation are checked before allocating PCM. Returns
  indexed empty headers as well as populated samples. Instrument/pattern
  contents are not interpreted by this loader.

Errors have stable `ITSampleError.code` values `INVALID`, `TRUNCATED`,
`UNSUPPORTED` and `LIMIT`. There is no partial result on failure. Populated
samples must be compressed signed 8-bit mono with conversion byte 1; 16-bit,
stereo, uncompressed/unsigned/other conversions and IT215 double delta error
explicitly. Consistent with OpenMPT's
[`ITSample::GetSampleFormat`](https://github.com/OpenMPT/openmpt/blob/master/soundlib/ITTools.cpp),
conversion bit 2 selects double delta: compatible version 0x215 with conversion
1 still describes IT214 compression, while conversion 5 is unsupported here.
The supported main-header compatible versions are 0x214..0x215.

Hard caps are 32 MiB input, 4 Mi frames per sample, 16 Mi total frames (one
byte/frame), 256 sample headers, 1024 pointers and 128 Mi work units. Callers
can lower caps through options named in exported `LIMITS`; raising them errors.
Work units charge inspected header/table bytes and every compressed bit read,
including control bits and block-length words; remaining structural scans have
fixed table-count bounds. Shared input is refused until privately copied.
No host decoder or production dependency is required, and this standalone
library has no playback or guest-memory side effects.

Authored tracked `test/test-it-sample-decoder.js` uses six literal compressed
vectors and literal expected PCM, plus a byte-layout-authored two-block reset
fixture. It covers all widths 1..9, all three control modes, signed steps and
wrapping, single versus double delta, tail/payload boundaries, exact counts,
truncations/selectors/invalid widths, loops/disabled direction bits/sustain and
vibrato metadata, empty headers, pointer extents, overflow and cumulative caps.
It runs the same suite against the browser export. Nine deliberately broken
implementations must fail that suite (absent decoder, zero PCM, double delta,
width change, delta reset, block count, frame count, payload end and ping-pong).
It reads no retained runs or copyrighted media.

Primary references are Jeffrey Lim's
[ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT),
OpenMPT's [compression implementation](https://github.com/OpenMPT/openmpt/blob/master/soundlib/ITCompression.cpp)
and libxmp's maintained
[`itsex.c` at 5c63c2f7809dc6f17342df738a3dde5ca65221c9](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/itsex.c).
The production JS is independently written; no OpenMPT code was ported.
Libxmp credits its public-domain IT sample decompressor to Olivier Lapicque,
with the buffered stream rewrite by Alice Rowan (2023–2024).

Run `pocket-tanks-it214-sample-decoder-implementation-20261212T4132` contains
`reference-check.cjs` and `original-sample-reference.json`. The JS check pins
that libxmp source SHA-256, compiles its unchanged algorithm into reference-only
Wasm with clang 18.1.3, and substitutes only includes plus bounded memory IO/ABI
shims. It verifies all literal vectors and the block-reset fixture against the
independent implementation; its IT215 switch also proves the nonzero vector
would differ under double delta. Toolchain arguments, source/transformation/
module hashes and the linker package are retained. The first attempt failed
because wasm-ld was missing; its logs are retained, and the final check uses an
extracted Ubuntu lld-18 package in this ignored run, with no system install.

The original assets are read in place from the prior 4120 run's `extracted/`
paths after checking the exact byte lengths and SHA-256 pins above. **All 21
populated sample outputs match libxmp byte for byte**, not merely by nonzero
content: intro has 10 samples/237677 frames; ingame 11/426469. Every compressed
stream ends exactly at the next sample pointer or EOF; two intro empty headers
are retained. Per-sample whole-output/reference hashes, bounded first/last
64-byte hashes, frame counts, block extents and loop metadata are retained.
Ingame's enabled ping-pong loops are samples 2, 4 and 9; samples 3, 8 and 11
also retain their direction flag with loop enable clear. Neither samples nor
loops are expanded, resampled, played or rewritten. No original media or full
derived PCM is added to Git or copied into this run.

Recovery: restore the three tracked files from this stage's commit, keep the
prior asset paths or recover just those two assets with the pinned recipe
above, then run `node <4132-run>/reference-check.cjs` from the checkout using
Node 24. The run-dependent verification is intentionally not a tracked test.

Validation: Node 24.18.1 with that version first on PATH; full build under
`flock /tmp/wine-build.lock` PASS, all 158 compiler inputs matched current Git
and the built module matched published SearchPath4124's module. Authored
fixtures/negative controls and original-reference checks PASS. The unchanged
`test-bass-compat-handlers`, `test-bass-pcm`, `test-audio-worklet-release`,
`test-host-stop-terminal`, `test-pe-entry-return` and
`test-load-pe-callers-checked` PASS; the PCM test explicitly retains music
handle 0/error 41. Protected checks used one emulator slot sequentially with
available-memory checks, and the finite native supervisor closed with exit 0,
`leaked:false`. No game, installer, Wine, Windows ABI oracle, remote bench box,
performance measurement, or deployment was used.

## Bounded order/pattern decoding stage, 2026-12-12 (4144)

`lib/it-pattern-decoder.js` adds a standalone production UMD reader (Node
`require`, browser `ITPatternDecoder`). It does not create music handles,
sequence ticks, execute effects, or open voices. `BASS_MusicLoad` still returns
handle 0/error 41 pending real sequencer, instruments, envelopes, effects and
voice integration. The sample decoder and audio/stop/LoadPE protections are
unchanged. This stage is game music data-format compatibility, with no guest
disassembly, memory patching, installer or EULA execution.

`decodePackedPattern(bytes, rowCount, options)` reads a packed byte range;
`offset` defaults to 0 and exclusive `endOffset` to the input length.
`loadITPatternTable(bytes, options)` reads the actual IMPM order list and every
pattern pointer, including patterns outside the first FF-terminated prefix.
Both return explicit row arrays containing channel-sorted event cells. Every
cell has zero-based `channel`, raw `note`, `instrument`, `volume`, `command`
and `parameter`, plus `noteKind`. Absent fields are **null**; note 0, volume 0,
instrument 0, command 0 and parameter 0 remain explicit values. Notes 0..119
are pitches, 255 is off, 254 is cut, and **every** 120..253 value is fade per
ITTECH, with its original byte retained. Volume/effect bytes remain encoded
IT values, not translated playback instructions. Parameters such as D00/G00,
C00 and B03 are preserved without executing effect memory or following jumps.
Multiple markers for the same row/channel update that cell in stream order.

Each pattern starts with separate 64-channel masks and last-field memories.
Both explicit fields and all four reuse bits are supported, including masks
with both literal and reuse bits; literals update memory before reuse. Reuse
before any literal for that field fails `UNSUPPORTED` rather than guessing an
initial raw note/volume. Mask-zero markers create no cell. Each row must have
its own zero terminator, and the final terminator must consume exactly the
declared packed length. A zero pattern pointer means 64 empty rows; a stored
empty pattern still needs its declared row terminators. Channel aliases use
`(marker - 1) & 63` as documented, and muted channel events are retained.

Orders retain `{index,value,kind,pattern}` for **all** stored slots. FE is
`skip`, FF is `end`, other values index a pattern. `endOrder` is the index of
the first FF, or null if absent. Entries after FF remain available at their
original indexes, and are validated too. No flattened song, invented repeat
region, automatic wrap or traversal is returned: a later sequencer must apply
Bxx/Cxx and playback loop policy to these indexed structures.

The supported compatible versions are 0x214..0x215 and IT's documented 32..200
rows. Extended row counts, MIDI/unknown header features, undefined volume bytes
125..127 and 213..255, commands above 31, and unsupported versions explicitly
fail. Instruments/samples use the documented 0..99 pattern field range and
are checked against the selected module table (instrument versus sample mode).
The loader checks full order/pointer tables, optional message, instrument/sample
header extents, pattern headers/payloads, structural overlap and nonempty
sample-data starts inside structures. It does not decode sample bodies or
instrument/envelope contents, and makes no completeness claim for those data.

Errors have stable `ITPatternError.code` values `INVALID`, `TRUNCATED`,
`UNSUPPORTED`, `LIMIT`, and never return partial results. Input must be a
private Uint8Array (slices respected; shared input refused). Exported `LIMITS`
can only be lowered: 32 MiB input, 256 orders, 254 patterns, 1024 pointers,
200 rows/pattern, 50800 total rows, 4 MiB total packed bytes, 262144 output
cells and 8 Mi work units. Pattern header plus payload must be below 64 KiB.
Table/row/payload work is reserved before row allocation; each new cell adds a
work unit. Table counts bound the structural scans separately. Packed bytes
bound marker processing even when the stream contains only no-op markers.

Tracked `test/test-it-pattern-decoder.js` uses authored literal bytes and
hand-reasoned expected rows, not generated round trips or original media.
It covers every mask/reuse field, persistent and channel-local masks/values,
row and pattern reset, channel 63, all 256 note bytes, all defined volume
bytes and 32 command bytes, raw zero effects, multiple markers, no-op masks,
empty patterns, skipped/end/tail orders, sample-index bounds, every truncated
prefix, overlapping pointers/messages/sample starts, invalid counts/versions,
sliced/shared input, allocation/work limits and the browser UMD export.
Eleven deliberately broken decoder implementations must fail the same suite.
No tracked test reads a retained run.

Independent reference evidence is in
`scratch/runs/pocket-tanks-it-pattern-decoder-implementation-20261212T4144/`.
`reference-check.cjs` pins libxmp commit
`5c63c2f7809dc6f17342df738a3dde5ca65221c9`, `it_load.c` SHA-256
`fc46f030a2d1457db5afe0507a45462936e6931a4bb5ffafaa6bf921effff14a`.
It extracts `load_it_pattern` **verbatim**, compiles it with clang 18 to bounded
reference-only Wasm, and supplies only memory IO/allocation/ABI stubs. The
volume and effect translation hooks are no-ops to expose original column and
command/parameter bytes; the actual mask/reuse/row/note unpacker is unchanged.
All 64 channels are enabled in the reference, with destination sentinels to
check absence as well as zero values. Notes are mapped to libxmp's semantic
pitch/off/cut/fade symbols for comparison; tracked tests separately check raw
fade-byte preservation. The authored literal fixture also matches this
reference cell by cell. No new runtime dependency is introduced. The first
compile failed on the shim's non-variadic logging macro; its log is retained,
and the corrected variadic no-op shim compiles without changing the unpacker.

Both original modules are read **in place** from 4120's extracted paths after
checking the exact lengths and SHA-256 pins above. All 57 stored patterns are
compared at **every row x 64 channels x 5 fields**, including empty cells:
intro 26 patterns/2496 rows/12880 cells with events; ingame 31 patterns/3968
rows/7244 cells with events. **413696 cells / 2068480 fields match, with zero
differing cells**. Every stored order slot also matches the independent raw
order-list reference (first FF indexes 20 and 16). Comparison is direct byte
comparison, not agreement between counts or hashes. Any disagreement emits
pattern/row/channel plus both five-field tuples; deliberate one-cell
corruptions in each original report exactly that row/channel. Per-pattern
comparison results/hashes are in `original-pattern-reference.json`. Full event
tables and media are not committed or duplicated into this run.

Recovery: restore this stage's tracked files from its commit, use the same
pinned original asset paths (or the 4120 extraction recipe), and run the
retained `reference-check.cjs` with Node 24, clang 18 and 4132's retained lld
package/extraction path. The source URL is the pinned libxmp
[`it_load.c`](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c);
format semantics follow Jeffrey Lim's
[ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT).
This proves bounded data decoding only, with no timing/performance, sound
quality, music playback or gameplay success claim.

Validation: Node 24.18.1 first on PATH; full build under
`flock /tmp/wine-build.lock` PASS; authored pattern fixtures/11 negative controls,
independent original/reference comparison, unchanged sample fixtures,
`tools/check-load-pe-callers.js`, `test-bass-compat-handlers`, `test-bass-pcm`,
`test-audio-worklet-release`, `test-host-stop-terminal`, `test-pe-entry-return`
and `test-load-pe-callers-checked` all PASS. The shared build's 158 compiler
input hashes match disk; five WAT inputs contain foreign WIP relative to HEAD,
recorded in `build-pins.json` and `shared-build.diff`, without edits or claims
that these changes belong to this task. Pattern tests/reference are independent
of that Wasm module. Protected tests used free emulator slot 2 sequentially;
the finite native supervisor ended with exit 0, `leaked:false`. No remote box,
performance run, capture, deployment, full music playback or new runtime
library dependency was used.

## Bounded module/instrument/envelope decoding stage, 2026-12-12 (4152)

`lib/it-instrument-decoder.js` adds a standalone production UMD reader (Node
`require`, browser `ITInstrumentDecoder`). This is original game music format
compatibility only. The sample and pattern readers remain separate and
unchanged. No sequencer, envelope evaluation, effect execution, voice creation
or playback is implemented here. **BASS_MusicLoad remains handle 0/error 41**
until real sequencer/instrument/envelope/effect/voice integration is complete.
No BASS, host audio, lifecycle or filesystem code is changed by this stage.

`loadITInstrumentTable(bytes, options)` returns the actual `mode` (`instrument`
or `sample`), all 192 main-header bytes, byte-string name, editor highlights,
counts, creator/compatible versions, raw flags/special/reserved values, stereo,
volume-zero optimization, slide/effect/G flags, global/mix volumes, initial
speed/tempo, pan separation, MIDI pitch-wheel depth metadata, and all 64 channel
defaults. Channel entries preserve raw pan, mute and surround separately from
pan/volume values. Muted channels are not removed. The optional message retains
its declared flag/length/offset and exact bytes, including data after NUL;
absent messages remain null and their unused offsets are not dereferenced.
This reader does not duplicate order or pattern decoding.

Each stored IMPI produces an indexed descriptor with its independent 554-byte
raw header, DOS/name byte strings, NNA/DCT/DCA, unscaled fadeout, signed
pitch-pan separation, pitch-pan center, global volume, default pan and its
**inverted** enable bit, random volume/pan amounts, tracker/associated-sample
metadata, reserved byte, initial filter cutoff/resonance enable/value/raw
fields, inactive MIDI metadata, and all 120 `{key,note,sample}` keyboard pairs.
Sample zero means no sample; no fallback is invented. Note remapping and
sample selection remain independent. A zero instrument pointer returns only
`{present:false,headerOffset:0,index}`. Sample mode is preserved even if unused
instrument headers are stored; a sample-mode module with no instrument table
returns an empty instrument list. No instruments are synthesized from samples.

Volume, pan and pitch envelopes retain raw 82-byte structures, flag bytes,
enabled/carry/filter bits, declared nodes, raw loop/sustain indices and their
enable bits. Nodes expose tick, signed value (pan/pitch) or unsigned value
(volume), and raw value byte. Filter bit 7 is defined only for the pitch
envelope; the carry bit follows the pinned libxmp modern-format definition.
Loop ends are inclusive node indexes, not tick or sample coordinates. Disabled
envelopes retain their declared nodes and disabled loop coordinates; an empty
disabled envelope has no invented node. Unused node slots, envelope reserved
bytes and instrument padding survive in raw copies. Names/messages are IT
**byte strings**, with one JS code unit per byte through the first NUL, plus
all original bytes. They are not assumed UTF-8 or assigned a guessed codepage.
Returned bytes, names and structures do not alias the input or another slot.

`parseInstrumentHeader(bytes, offset=0, options)` reads one modern 554-byte
IMPI; compatible version defaults to 0x214 and may be explicitly 0x214/0x215.
Its sample-index bound defaults to IT's 99 and can be supplied as `sampleCount`;
the module loader always supplies the actual table count. This API is a modern
header reader, not an old-instrument or standalone ITI sample-body loader.

Supported compatible versions are 0x214..0x215, including the originals'
creator 0x216/compatible 0x214. Old instruments, extended/unknown flags,
MIDI module features and nonzero MIDI instrument channel fail explicitly.
Inactive MIDI program/bank, instrument tracker/NoS and reserved bytes remain
raw metadata, without pretending to support MIDI playback or ITI allocations.
NNA 0..3, DCT 0..3, DCA 0..2, fadeout 0..128, PPS -32..32, PPC 0..119,
volume/pan/variation ranges and keyboard samples are checked. Keyboard notes
must be documented pitches 0..119: special **pattern** note bytes are explicitly
unsupported in keyboard maps. Envelope count is 0..25; values are 0..64 or
-32..32, ticks 0..9999 in nondecreasing order (equal ticks retained). Enabled
envelopes need nodes; enabled loops/sustains require ordered in-range indexes.
Disabled loop coordinates remain unconstrained metadata. Undefined envelope
flags fail even when off. No repair, clamp, scaling or guessed playback default
is applied. Errors are `ITInstrumentError` with `INVALID`, `TRUNCATED`,
`UNSUPPORTED` or `LIMIT`; no partial result is returned.

Hard, lowerable `LIMITS`: 32 MiB input, 256 orders, 99 instrument slots,
256 samples, 254 patterns, 1024 pointers, 8000 message bytes, 7425 declared
envelope nodes and 128 Ki work units. Table extents, message length, 554-byte
instrument/80-byte sample structures, pattern header/payload extents, signatures,
structural overlap and nonempty sample-data starts are checked before decoding
instrument descriptors. Zero pattern pointers remain empty-pattern metadata;
stored patterns require documented 32..200 rows and header+payload below 64 KiB.
Instrument-byte work is reserved before descriptor allocation; read header,
table, sample/pattern header and message bytes are charged. Structural scans
are separately bounded by the fixed pointer/sample ceilings. No sample bodies,
packed cells or arbitrary gap reads are performed. Input must be a private
Uint8Array (slices respected; SharedArrayBuffer rejected).

Tracked `test/test-it-instrument-decoder.js` uses authored literal layouts and
literal expected values, with no retained-run dependency or copyrighted media.
It checks every supported field, all action codes, transposed/empty/high sample
maps, rejection of special map notes, signed/unsigned nodes, 0/25-node bounds,
enabled/disabled/carry/filter flags, loop/sustain ranges, full byte strings and
NUL tails, sample mode with/without stored headers, missing instrument slots,
message states, channel mute/surround, every instrument prefix truncation,
module table/structure cuts, malformed pointers/counts/ranges/flags, overflow,
work/allocation caps, independent output copies and browser UMD behavior.
Thirteen deliberately corrupted decoder implementations must fail the same
suite. No tracked test reads `scratch/runs/`.

Independent evidence: `scratch/runs/pocket-tanks-it-instrument-envelope-decoder-implementation-20261212T4152/`.
`reference-check.cjs` uses pinned libxmp commit
`5c63c2f7809dc6f17342df738a3dde5ca65221c9`, retained 4144 `it_load.c`
SHA-256 `fc46f030a2d1457db5afe0507a45462936e6931a4bb5ffafaa6bf921effff14a`,
and `it.h` SHA-256
`424bf050b67e270fb52e3b776950f689cb6e650ffe18ae7f0254ce2af658894e`.
It compiles the original modern instrument/envelope functions and module
header read block into bounded reference-only Wasm with clang18 and the
retained 4132 lld recipe. Two observational assignments copy parsed local
IMPI/envelope structures before libxmp's playback normalization; byte parsing,
keyboard map and envelope logic remain unchanged. IO/memory/ABI helpers are
stubs and display-name cleanup is disabled to observe original byte strings.
Fields libxmp leaves unassigned (reserved/padding) are not claimed as semantic
reference comparisons; production raw copies are separately checked with
literal fixtures. No reference code or library is a runtime dependency.

The originals are read in place from the retained 4120 paths and length/SHA-256
pins above. **All 10113 compared original fields match**, including both
174-field module headers/channel defaults and every instrument's 465 fields:
actions, volumes/pan, filter/MIDI/tracker metadata, names, 120 note/sample
pairs, and all three envelope headers plus every 25-node slot. Declared nodes
are compared from production descriptors; unused slots from retained raw bytes.
This covers all 21 instruments/63 envelopes and 128 declared nodes, including
the disabled envelopes. Ingame instrument 4's enabled pan envelope retains
flags 7, loop/sustain 0..3 and `(0,0),(43,15),(101,-16),(139,-1)` exactly.
Five deliberate original-result corruptions (maps, channel mute bytes and the
active pan node) fail field comparison. Authored instrument/header vectors
also match the independent parser. Full original tables/media are not copied
into Git or this run; only comparison counts, hashes and recovery recipes are
retained. The first reference compile lacked the shim's NULL definition; its
failure log is retained, and the corrected shim compiled successfully.

Primary layout: Jeffrey Lim's
[ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT).
Independent modern parser/flag definitions:
[libxmp it_load.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c),
[it.h](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it.h).
Recovery: restore this stage's tracked files from its commit, retain/recover
only the two pinned original modules using 4120's recipe, and run the retained
reference-check script with Node24/clang18/4132 lld. No installer/game or new
EULA execution, media download, guest disassembly/dump/patch, Wine, Python,
worker, remote box, exact capture, WARP, performance run or deployment is used.

Validation: Node 24.22.1 first on PATH; full build under
`flock /tmp/wine-build.lock` PASS; instrument fixtures/13 corruption controls,
unchanged sample/pattern fixtures, independent originals/reference comparison,
`tools/check-load-pe-callers.js`, `test-bass-compat-handlers`, `test-bass-pcm`,
`test-audio-worklet-release`, `test-host-stop-terminal`, `test-pe-entry-return`
and `test-load-pe-callers-checked` all PASS. The initial validation scope passed
build and non-emulator checks, then ended exit 1/leaked false because all three
emulator locks were occupied; **no protected test started in that attempt**.
A separate bounded scope waited for free slot 2 and ran all six protected
checks sequentially, exit 0/leaked false. All 158 compiler-input hashes matched
disk; three WAT inputs had foreign WIP relative to HEAD, recorded with the
actual module/hash pins and binary diff. This is a shared-tree build, with no
claim of equivalence to a published compiler or ownership of foreign changes.
The standalone decoder/reference checks do not depend on that Wasm module.

## Bounded row/tick sequencing implementation, 2026-12-12 (4160)

`lib/it-sequencer.js` now implements production row/tick transport as a
standalone UMD module (`require` or browser `ITSequencer`). This is original
IT music-file compatibility, with no guest disassembly, dumps, patches or game
execution. **BASS_MusicLoad remains handle 0/error 41.** There is no PCM mixer,
voice-effect/envelope evaluator, BASS integration or full-music fix in this
change. Sample, pattern and instrument readers remain unchanged.

Call `createSequencer(decodedHeader, decodedPatternTable, options)` with the
existing instrument/header reader's result and pattern/order reader's result.
Instrument/sample numbers are validated against the decoded header's mode and
counts. Instrument descriptors remain a separate future voice-engine input;
the transport neither evaluates them nor retains caller-owned metadata.
`advance({maxTicks,maxOutputs,maxCommands})` returns `{events,commandsUsed,
yieldReason,state}`. Each event identifies zero-based order, pattern, row,
tick, rowCycle, rowStart, current speed/tempo, and exclusive integer
`startFrame/endFrame` boundaries plus `frames`. `sampleRate` defaults to 44100
and accepts integer 8000..192000. `rowCycle` distinguishes repeated SEx cycles;
`rowStart` identifies an actual initial row read, not every tick-zero cycle.

Initial row events retain channel, raw note/note-kind, instrument, volume,
effect command and parameter, including explicit zero and null absence.
Channel mute remains explicit. `disposition` describes the effect as
`transport` or `voice-pending`; it does not mean that any note or voice effect
was played. `applied` identifies suppression by the reference's row-delay
reader. `timingApplied` records its Axx preprocessing exception. Repeated
suppressed cycles emit tick events without retriggering initial command cells.
A future voice engine must evaluate voice effects, delayed notes, instrument
maps, envelopes, sample loops and PCM separately; none are silently advertised
as already rendered here.

Implemented timing controls use the pinned libxmp IT_210 flow rules:

- Axx changes speed immediately; A00 leaves it unchanged. Rightmost applicable
  speed/tempo/jump/break commands win. Axx is preprocessed even on row-delay
  suppressed reads, matching `check_delay` in the reference.
- T20..TFF sets BPM on tick zero. T01..T0F slides down and T10..T1F slides up
  on nonzero ticks, clipping after each channel to 32..255. T00 repeats that
  channel's previous slide; T10 explicitly remembers zero. A tempo set does
  not erase remembered slides. Active slides clear on the next normal row
  read and remain active through suppressed SEx cycles; tick zero of each
  cycle skips the slide.
- Bxx selects an order, including backward jumps. Cxx uses a binary row index,
  combines with B in either channel order, and otherwise advances one order.
  FE orders are skipped; a break beyond the destination's row count becomes
  row zero. Empty patterns consume their full declared rows and ticks.
- SB0 sets a per-channel loop target; SBx repeats x times, advances its target
  past the loop end on termination, and retains targets across order changes.
  A taken loop cancels earlier B/C; later C is blocked, but later B overrides
  the loop. Competing channels are processed in ascending channel order.
- The first SEx wins, including SE0. SEx repeats row cycles without replaying
  initial notes/commands; SE0 also suppresses higher-channel initial commands
  except preprocessed Axx. Loop/delay collisions and delay followed by B/C
  match the pinned player: a break takes effect after the current cycle but
  carries the outstanding row-delay counter into the destination pattern.

The default stops at FF or the order-list boundary; it never invents an
implicit whole-song restart. `loop:true` explicitly wraps to order zero,
preserving current transport settings and increasing `restarts`. Explicit
Bxx and SBx remain effective regardless of that option, so intentional loops
continue in bounded increments. Empty/all-marker order lists terminate even
with loop enabled. `reset()` restores initial defaults, counters and memories.
`getState()`, reset results, advance results and command arrays are independent
copies. Terminal discovery occurs when advancement next inspects the exhausted
row; an exactly exhausted output budget can therefore return running before
the following call discovers FF.

Sample scheduling matches libxmp's ordinary IT tick mixer: **floor(sampleRate
* 5 / (2 * BPM)) for every tick separately**, accumulated as safe integers.
There is no fractional carry across ticks. For BPM127 at 44100Hz every tick
has 868 frames; 96 ticks have 83328 frames. A continuous rational-clock
accumulator would differ and is deliberately not substituted. The accepted
rate range stays above libxmp's minimum tick buffer size even at BPM255.
Nominal tracker time and truncated audio duration differ at fractional rates;
they must not be conflated.

All caps are fixed ceilings and can only be lowered: 256 orders, 254 patterns,
50800 rows, 262144 cells at construction; 10 million total ticks per reset;
4096 ticks and 4096 event outputs per call; 262144 cell inspections per call.
A row read is atomic with respect to its command budget: insufficient budget
returns `command-budget` without partially reading that row. Zero budgets
perform no timed work. All order scans are bounded, including explicit wraps
through marker-only lists. Invalid metadata/limits fail `ITSequenceError`;
errors during transport require reset before further advancement. Error
contexts identify order/pattern/row/tick/channel/command/parameter when relevant.

Concrete unsupported timing boundaries are explicit, not discarded:
S00 is refused because the pinned loader resolves it using pattern-local
stored-row history while ITTECH does not define the playback-memory behavior
across jumps/orders. S6x is refused because Schism's maintained
[effect help](https://github.com/schismtracker/schismtracker/blob/master/helptext/pattern-editor)
defines extra ticks, whereas this pinned libxmp loader maps it to a whole-row
pattern delay. Neither original uses S00 or S6x. Undefined S0x, MIDI SFx, and
unknown command extensions 27..31 also fail when executed. Other ordinary
non-timing S commands and D..R/U..Z remain encoded voice commands, not evaluated
effects. The implemented flow mode is IT_210, not a claim to emulate arbitrary
third-party tracker quirks or all extended IT dialects.

`test/test-it-sequencer.js` contains authored literal causal scenarios for
speed/BPM changes, T slide memory, T00/T10/A00, clipping and channel priority,
B/C ordering, skipped/end orders, empty rows/patterns, SB counts/targets and
collisions, SEx cycles and suppression, delay/break destination persistence,
reset, bounded intentional loops, independent state copies, malformed inputs,
unsupported timing contexts, construction/call/lifetime caps, fractional tick
rounding, incremental chunk equivalence and browser UMD loading. Twelve
corrupted implementations must fail the same suite. Tracked tests contain no
original media/tables and do not read retained runs.

Independent evidence lives in
`scratch/runs/pocket-tanks-it-row-tick-sequencer-implementation-20261212T4160/`.
The reference is the **complete unmodified libxmp player/mixer**, compiled
natively from commit `5c63c2f7809dc6f17342df738a3dde5ca65221c9`, not extracted
metadata or an oracle generated by the new sequencer. `xmp-trace.c` calls
`xmp_play_frame` and `xmp_get_frame_info`; the reference executes voice/effect
mixing internally, but saves no PCM/audio. Its position/tick/speed/BPM/time
and actual output-buffer frame counts are compared directly in memory.
The production sequencer is still transport-only, so this is a playback
**trace alignment** proof, not PCM equality or audible playback acceptance.

Both originals are read in place from 4120's retained paths after exact
length/SHA-256 checks. Comparison covers the entire first traversal until the
first repeated order/row at tick zero:

| Original | Orders | Rows visited | Ticks compared | Audio frames at 44100Hz | Nominal elapsed ms | Next reference position |
|---|---:|---:|---:|---:|---:|---|
| pocket.it | 0..19 | 1920 | 7680 | 6773760 | 153600 | order0/pattern1/row0/tick0, FF restart |
| ingame.it | 0..15 | 2048 | 12288 | 10838016 | 245760 | order3/pattern7/row0/tick0, explicit B03 |

Every compared tick agrees on order/pattern/row/tick/speed/BPM and sample
count. These songs stay at BPM125: 20ms and 882 frames per tick exactly.
libxmp frame-info time describes the **end** of the tick, while production
`startFrame` describes its start. After that alignment, every first-traversal
absolute end time agrees too. The repeat frame is excluded from cumulative
first-traversal time comparison because libxmp resets/rebases its time there
(intro20ms, ingame46100ms). The default production policy ends intro at FF;
ingame follows B03 and exposes the same repeat position. Mutating an original
C00 to C01 and B03 to B00 causes independent position comparisons to fail at
ticks2688 and12288 respectively. No original table or media is stored in Git.

Twenty additional authored IT modules compare 80 actual reference playback
ticks each (1600 total), including tempo memory/slides, fractional rate44101,
loop/jump/break priority, loop+delay, first SE0 and delayed-break persistence.
Initial authored comparisons caught two real implementation errors: carrying
SEx across a break and preprocessing Axx after SE0. The failed finite scopes
are retained separately; the corrected complete suite passes. These are not
failed game/emulator runtimes or concealed retries of a stale endpoint.

Sources: Jeffrey Lim's primary
[ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT),
and pinned libxmp
[player.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/player.c),
[effects.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/effects.c),
[flow.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/flow.c),
[mixer.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/mixer.c)
and [it_load.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c).
The retained recovery script pins the source archive, builds only reference
code, and recompiles the tiny trace driver. The existing 4152 linker recovery
remains unchanged; this native reference uses GCC/CMake instead. No new runtime
dependency or source/installer execution in the emulator is introduced.

Validation: Node24.18.1 first on PATH; locked full build PASS, sequencer literal
fixtures/12 mutants RED, all three unchanged decoder suites, 1600 authored and
19968 original independent playback-trace ticks, LoadPE caller gate and six
protected BASS/PCM/STOP/lifecycle/LoadPE checks PASS. The initial validation
scope finished exit1/leakedfalse after two protected tests passed because all
three emulator slots were occupied; the remaining four tests had not started.
A separate finite scope waited for free slot1, ran those four, and finished
exit0/leakedfalse. No failed emulator test was retried. The tested Wasm is
`47a18c5313a9d3b0cdbb626c1e9aad67ccf111f94c5f121985e928d9c3835ce7`;
all158 compiler inputs match published `908d989d222ed65ee687c9ba1120c412b0c64aa7`
and disk. This includes the separately published Requiem silence fix; it is
not a change made by this sequencer task. Initial read-only Git pin probes hit
Node's default1MiB output limit for three large WAT files; recalculating those
pins with an explicit8MiB bound confirms zero foreign compiler inputs. Logs
and the actual compiler/source pins are retained. No BASS/audio/filesystem
source edits, Windows/Wine reference, emulator/game run, performance/capture,
remote box, worker or deployment was used by this task.

## Bounded voice/envelope state core, 2026-12-12 (4176)

`lib/it-voice-state.js` is a standalone UMD state core (Node `require`, browser
`ITVoiceState`). It consumes the production instrument/header and sample-table
descriptors plus tick events from `ITSequencer`. This is Win98 game music
format compatibility work; no guest disassembly, dumps or patches were used.
It does not mix PCM, advance a sample cursor, or connect to BASS/host audio.
**BASS_MusicLoad remains handle 0/error 41**. Original Pocket Tanks music is
not finished or represented as playing by this change.

`createVoiceState(header, sampleTable, options)` returns `advance(events,
request)`, `getState()` and `reset()`. `advance` consumes bounded tick inputs
and returns `consumed`, copied per-tick `outputs`, budget usage/yield reason
and a copied state. Resume using the unconsumed input suffix. Row commands
retain channel, note, instrument, volume, command, parameter, suppression,
mute and transport disposition; outputs additionally identify suppressed,
unmapped or state-applied commands and pending effects. Notes are not
retriggered on intermediate/delayed row ticks. Raw effects are carried for a
later effect/mixer stage, without claiming their volume/pitch/pan changes.
An error poisons the core until reset; partially mutated error state is not
an accepted output. Reset clears channel memory, voices, ids and tick/work
counters. Caller input, command output and state snapshots do not alias the
owned descriptors or mutable engine state.

Each fixed voice slot exposes a monotonically assigned lifetime id, original
channel owner, foreground/background status, instrument/sample ids, input and
mapped notes, mapped-note offset, and pitch base `{note,semitonesFromC5,
c5Speed}`. C5 tuning remains independent of keyboard transposition. Keyboard
sample zero explicitly ignores the unmapped note and preserves the previous
voice; it does not invent a sample. Instrument zero/null uses channel memory.
Sample mode uses the real sample id directly, with instrument id zero and no
fabricated instrument/envelope. Absent instruments, empty/absent samples,
zero-C5 samples and notes without instrument/sample memory fail explicitly.

Repeated pitched notes create new lifetimes, resetting fadeout and envelopes
except supported carry. Pattern 255 is key-off, 254 is immediate note-cut,
and 120..253 are note-fade. Fade leaves sustain held; key-off releases it.
Voice fields distinguish key release, envelope release, sample release,
pending sustain exit, fade activation, 16-bit fade level and end reason.
NNA 0/1/2/3 cut/continue/off/fade acts on the **previous voice's** policy;
background envelopes continue incrementally under their original channel.
Slot exhaustion fails with context instead of stealing/dropping a voice.
Reusing an ended slot disconnects its former channel pointer. Cut/end/fade
state is distinct from PCM end: sample position is null and
`sampleEndKnown=false`, so sample-mode release with zero fade can remain
modeled indefinitely until a future sample-cursor stage supplies its end.

Envelope positions start at -1 and advance before evaluation. Nodes are
interpolated with C truncation toward zero of the signed delta, including
adjacent/equal ticks, delayed first points and constant final values. Volume
uses 0..64, pan signed -32..32, pitch **cents**, scaling each pitch node by
50 before interpolation. Enabled sustain loops take precedence while held;
loop endpoints are inclusive, and release enables the normal loop. Key-off
exactly after the sustain end takes one final sustain wrap. A volume sustain
start without a normal volume loop delays envelope release for one tick;
its separate sample-release flag follows the pinned player's distinction.
NNA OFF is a virtual envelope action, not an explicit sample-release event.
Disabled envelopes retain their flags and counters but use neutral values.

Carry resumes from the previous envelope position on the same instrument;
noncarry, cut and instrument change reset it. The pinned player's startup
carry behavior is explicit: initial counters are zero, so a first carry note
evaluates position 1; a preceding cut resets to -1. Nonlooping volume-zero
ends at the final tick, and a nonzero final value starts fade strictly after
that tick. Released disabled/looping volume envelopes also fade. Fadeout is
`instrument.fadeout * 64`, subtracted after envelope evaluation on the same
tick, starting from 65536. A zero fade step does not invent an end.

Outputs include base volume, sample/instrument/channel volume factors,
muted/surround flags, base pan, per-envelope position/value/flags/end status,
`volumeQ16` (base volume times volume-envelope times fade, **before** other
volume factors/effects), `pan256` (base pan plus scaled pan envelope) and
`pitchEnvelopeCents`. These are state factors, not rendered/mixed audio or
final effect-adjusted voice parameters. Raw module flags and current enabled
original envelope flags are preserved. Sample default-pan enable bit,
instrument inverted enable bit, channel defaults and direct volume/pan
columns are honored independently.

Explicit remaining gaps: DCT execution (therefore DCA interactions), random
volume/pan swing, pitch-pan separation, filters/MIDI, instrument-only or
instrument+special-note combinations, and retriggering an ended volume carry
envelope with an explicit instrument. DCT zero preserves inactive DCA metadata.
G/L portamento, Qxx sample retrigger, volume-column portamento and S7x/SCx/SDx
lifecycle effects fail with order/pattern/row/tick/channel/note/instrument/
effect context before returning an incorrect state. Ordinary repeated-note
retrigger is supported; Qxx timing/volume policy is not. Other raw effects
remain explicitly pending for the effect stage. PCM sample lifetime/loops,
frequency stepping, effects, mixing and BASS integration remain separate work.
No BASS, host audio, lifecycle or filesystem source was edited.

Hard, lowerable caps are 256 voice slots, 10,000,000 total ticks, 4096 input
ticks per advance, 128 output snapshots, 262144 commands per advance, 7425
instrument-envelope nodes and 16 Mi work units. Descriptor copying is charged;
tick work reserves worst-case fixed slot/node scans before mutation. Zero
output/command/work budgets yield without consuming the tick. Every loop is
bounded by these caps, 64 channels, 120 map entries or 25 envelope nodes.
Version/flags/mode/table counts, ordered channel cells, note/sample maps,
node/value/tick ranges and loop indices are independently validated.

Tracked `test/test-it-voice-state.js` has authored literal expected vectors
for interpolation (including negative deltas and pitch scaling), node/end
boundaries, loops/sustain/release, carry/reset, fade timing and zero fade,
note maps/special notes, sample mode, all NNA policies, channel lifetime/slot
reuse, raw commands, aliases, lowerable budgets and malformed descriptor/node
bounds. Browser UMD runs the same suite. Twelve deliberately corrupted
production implementations must fail that same suite; the tests read no
retained runs or original media. Initial mutation checking correctly exposed
a missing pan-product assertion, which was added before final validation.

Independent evidence is
`scratch/runs/pocket-tanks-it-voice-envelope-core-implementation-20261212T4176/`.
The complete, unmodified native libxmp player/mixer is pinned to commit
`5c63c2f7809dc6f17342df738a3dde5ca65221c9` and the prior 4160 source-archive
SHA-256. `xmp-voice-trace.c` calls `xmp_play_frame`/`xmp_get_frame_info` and
observes public `xmp_channel_info` note/instrument/sample/volume/pan/pitchbend.
Public indexes are zero based, public note is the input key, pitchbend is
cents, and volume is 0..64. Reserved bytes are never compared. Envelope
counters, mapped pitch, sample-release flags, fade level and background
counters are explicitly **internal pinned-version observations**, not fields
claimed to exist in the public API. Authored samples use C5=8363 so internal
mapped pitch is directly comparable; original sample tuning remains separate
metadata. The native reference mixes internally but saves no PCM.

Twenty-three bounded authored modules compare 321 actual playback ticks and
4668 independent observations, including all NNA background states, volume/
pan/key-off/fade transitions, pitch interpolation, carry startup/reset,
loops/sustain and sample mode. The comparison scripts also preserve the
prior sequencer's 20 authored/1600 ticks and both originals' 19968 transport
ticks as regression checks. Initial reference failures are retained: the
recovery script needed nonrecursive tar selection and its docs build inputs;
the trace driver needed `mixer.h`; harness pitchbend/index/background-key
assumptions were corrected from source; the production startup carry rule was
corrected after an actual playback mismatch. These were finite native
reference/check scopes, not failed emulator/game runtimes or stale endpoints.

The exact retained `ingame.it` (SHA-256
`259d60d304a7b08e337ad179b17b112631908d0128f8a436d88b7682f1fefb24`)
is read in place. Actual sequencer channel 8 commands and decoded descriptors
compare with that channel's **real original playback**, ticks 0..1999;
1616 active observations (ticks 384..1999) cover instrument 4's flags-7 pan
nodes `(0,0),(43,15),(101,-16),(139,-1)`, loop/sustain 0..3, foreground pan,
base volume, mapping, envelope counters, fade and background counters/fade.
All 25744 compared fields agree. Selected observations retain the original
background crossing pan tick 139 and wrapping to zero. Public volume is
compared by projecting the core's independent factors through the reference's
integer/global/channel/instrument/sample scaling; this is not a production
mixer implementation. Mutating the active pan node fails at tick395; changing
the sample map fails at tick384. Other channels are not represented as modeled
by this projection, and background PCM lifetime/positions are not qualified.
Neither original table nor audio is added to Git. `pocket.it` retains its
4120 SHA-256 `5e59cddc5190b2c13ba44172edf7aa1453c2d112c005f2df5531d0b26bf93672`.

Ambiguous rules are pinned to libxmp
[`player.c`](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/player.c)
(`get_envelope`, `update_envelope_it`, `check_envelope_end/fade`,
`process_volume/frequency/pan`, `reset_channels`, `play_channel`),
[`read_event.c`](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/read_event.c)
(`sustain_check`, `reset_envelopes[_carry]`, `read_event_it`),
[`virtual.c`](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/virtual.c)
(`libxmp_virt_setpatch`/NNA ownership), and
[`it_load.c`](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c)
(modern fadeout, pan/pitch scaling and map translation). Primary layout and
pitch units also follow
[ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT).
Recovery uses the retained pinned source-archive recipe and native trace
driver, authored module builder and original paths/hashes. No Wine, new
media/installer/game/EULA execution, worker, remote box, capture, WARP,
performance measurement or public deployment was used.

Final expansion and validation: two further authored reference modules exposed
and fixed note-only volume memory (retain the channel note volume; an explicit
instrument or a preceding cut restores sample default). The causal reference
failure `64 != 16` is retained. Final totals supersede the earlier checkpoint:
**25 modules, 345 playback ticks, 5028 authored reference observations and 13
production corruption controls RED**. The unchanged original channel window
still passes all 25744 comparisons, including background envelope/fade states.

Node 24.18.1 first on PATH; `flock /tmp/wine-build.lock bash tools/build.sh`,
all five IT suites, both voice references, prior authored/original sequencer
references, LoadPE caller gate and six BASS/PCM/audio-release/STOP/PE-entry/
LoadPE checks PASS (17 validation steps). Final validation follows the volume
memory correction; the earlier passing checkpoint is retained separately.
All 158 actual compiler-input hashes match disk and published
`86f1acc49003cd1c79b9bb1c21103d8b3c030572`. The protected checks used Wasm
`6ec34b370be429d29a8466ce598515b9ec5694e42fd43dc1d8ac0122e6526c88`, unchanged
through those checks. That includes the separately published TempFile fix;
it is not a voice-core change. Build/source pins and exact publication/CI/
closure receipts are in the run directory, with `result.json` written last.

## Bounded sample cursor and stereo PCM core, 2026-12-12 (4196)

`lib/it-pcm-mixer.js` is production pure DSP, exported as browser `ITPCMMixer`
and Node `require`. It consumes the existing sample decoder's signed8 mono
PCM and descriptors. Supported authored voices produce real nonzero stereo
PCM. This is Win98 game music compatibility work; no guest disassembly,
dumps, patches, game/browser launch or new game media was used.
**BASS_MusicLoad remains handle 0/error 41.** This library is not wired to
BASS, host audio, scheduling or the voice-state core's sample-end lifecycle.

`createMixer(sampleTable, options)` privately copies PCM and loop metadata.
`sampleRate` is integer 8000..192000 (default 44100); `gain` is 0..16 (default
1); `clip` is `none` (default) or `hard`. Only `interpolation:'nearest'` is
supported. The returned API is:

- `startVoice({id,sample,note,pitchCents,volume,pan,released?,cursor?})` creates
  a lifetime with explicit positive safe-integer id and one-based sample id.
  `note` is IT's 0..119 mapped note (C5=60), `pitchCents` is -19200..19200,
  `volume` is normalized 0..1, and `pan` is 0..256, inclusive left/right.
  Cursor defaults to zero; an explicit finite cursor must be within the
  physical sample, including the end boundary. Direction starts forward.
- `updateVoice(id, {note?,pitchCents?,volume?,pan?,released?})` preserves the
  cursor. Release is irreversible until a new voice. It uses **sample**
  release, independently of envelope/NNA release. The sample, cursor and
  lifetime cannot be replaced through an update.
- `render(frames)` returns interleaved Float32 `pcm` in L,R order, actual frame
  count, absolute start/end frame, charged work and `ended` events. Each end
  event is `{id,reason:'sample-end',frame}`; frame is the exclusive boundary
  after the last contributed frame, or the current boundary for an initially
  exhausted cursor. Events are returned once. Render zero does not advance or
  consume events. Retained ended slots can be replaced by a new id.
- `stopVoice(id)` removes a voice and returns a stopped event. `stop()` returns
  events for active voices, clears slots and prevents start/update/render
  until `reset()`. Reset clears all voices and frame counters. Reusing an id
  still present in a slot requires `stopVoice` first. `getState` and
  `getSamples` expose private snapshots, never mutable engine aliases or PCM.

Sample step is `c5Speed * 2**((note-60+pitchCents/100)/12) / sampleRate`,
validated finite in 1/65536..32767. Cursor accumulation uses persistent double
precision, independent of render chunking. Nearest chooses
`floor(cursor+0.5)` in either direction. A rounded physical-end guard repeats
its final sample, matching libxmp nearest; an internal loop-end read can see
sample data immediately after that endpoint. There is no linear/spline
interpolation, antialias filter or browser renderer flag involved.

Sample loop ends are exclusive. The prefix before loop start plays once;
held sustain takes priority over normal looping. Forward wrapping uses
modulo; IT ping-pong uses period `2*(end-start)-1`, repeating the upper integer
sample and playing the lower integer sample once. Normalization is constant
work even for multiple wraps in one step. One-frame loops explicitly hold
that frame. Sample release changes to normal-loop/physical-end addressing,
preserving current cursor; reverse is canceled unless an enabled normal
ping-pong loop takes over. A new endpoint behind the cursor is resolved on
render, so sample-end notification cannot disappear inside an update.
Disabled loop enable/direction bits and unused uint32 coordinates survive
exactly and do not change addressing.

Signed amplitude is `Int8 / 128`: -128 is -1, zero is zero, 127 is 127/128.
Each voice contributes amplitude times volume times `(256-pan)/256` left
and `pan/256` right. Double precision sums precede global gain and optional
final clamp to [-1,1], followed by Float32 conversion. There is no unsigned
bias, DC injection, per-voice saturation, automatic voice-count division,
dither, ramp, anticlick tail or hidden master attenuation. Default unclipped
output can exceed unity and is bounded by 256 voices and gain16; callers
choose final output clipping explicitly.

The DSP parameters are resolved values, not raw tracker cells. Unknown fields,
including raw commands, pending effects, surround and supplied direction,
fail `UNSUPPORTED`; they are not silently ignored. A future adapter can use
`pitchBase.note`, `pitchEnvelopeCents`, `sampleReleased`, `pan256`, and
`volumeQ16/(64*65536)` multiplied by sample/instrument/channel/global volume
factors. It must first resolve or refuse pending effects, apply the selected
module mix-volume policy, synchronize ids/cuts and consume returned end events.
No adapter or end-event injection into 4176 is claimed here. In particular,
4176's `sampleEndKnown=false` and background lifetime remain unqualified by
this isolated core. Original channel8 scheduling/envelope projection is not
repeated as a claim of complete audio.

Hard lowerable `LIMITS`: 256 samples, 4 Mi frames/sample, 16 Mi aggregate copied
sample frames, 256 voices, 16384 frames/render, 8 Mi work/render and 1 billion
output frames/reset. Render charges `frames*(maxVoices+1)` before allocation
or mutation. Only a bounded output array plus at most one end event/voice is
allocated per render; there is no growing history or expanded loop buffer.
Aggregate sample sizes are validated before any PCM copy. Sparse/mismatched
sample tables, shared buffers, format/flag disagreements, invalid enabled
loops, empty/untuned voices, missing/nonfinite/out-of-range parameters,
unsafe ids/counts and step extremes fail explicitly. Invalid calls leave
state unchanged; no partial successful output is returned.

Tracked `test/test-it-pcm-mixer.js` uses literal signed waveforms and literal
expected frames for integer/half/double pitch and C5/rate scaling, normal ends,
forward/ping-pong endpoints, high-step multiple wraps, one-frame loops,
sustain release into normal/no loop, reverse preservation/cancellation,
negative amplitudes, silence, pan, gain/clipping/cancellation, parameter
updates, aliases, reset/stop, exact partition invariance and bounds. Node
and browser UMD run the same suite. Fourteen corrupted production cores must
fail it. Tests read no retained runs or original media.

Independent evidence is
`scratch/runs/pocket-tanks-it-pcm-mixer-core-implementation-20261212T4196/`.
The 4176 source recovery recipe pins complete libxmp commit
`5c63c2f7809dc6f17342df738a3dde5ca65221c9`, archive SHA-256
`121665775eaa2bce339f6544f0225410c749c47c59e72641405a1028591314a1`,
and source hashes. `xmp-pcm.c` runs its unmodified complete native player,
sets nearest interpolation and stereo separation100, and saves **authored**
module PCM plus explicitly internal version-specific cursor/direction/end
observations. Fifteen no-effect authored modules, four ticks each, compare
10020 stereo frames: **20040 PCM values plus 180 cursor/direction/end fields
all agree**. Expected reference s16 is exactly core Float32 times16384 for
these authored dyadic inputs: libxmp amp1's downmix shift11, voice volume1024
and mix-volume48 produce half our normalized full-scale output. Its right
channel setting is clamped to pan255; the comparison passes that same value
to the core. This is exact equality after the stated gain conversion, not
identical unscaled PCM or arbitrary-frequency bit-exact equivalence. Libxmp
uses Q16 segment resampling; the core retains double steps. Non-dyadic rates
can therefore round differently.

Three additional authored cases explicitly assert a difference: pinned
libxmp's high-step safety clamp leaves cursor at physical length+1 rather
than modulo-reducing many wraps, and its one-frame ping-pong case spends the
bounded tick on direction changes without rendering the expected held wave.
The core deliberately uses bounded modulo and a one-frame hold, proven with
literal vectors; these cases are **not** counted as matching reference audio.
Reference source semantics for ordinary loop/release/end/nearest behavior:
[`mixer.c`](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/mixer.c),
[`mix_all.c`](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/mix_all.c)
and [`sample.c`](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/sample.c).
A nonzero final sample also leaves a libxmp anticlick tail; this core's explicit
policy has no tail. Matching end cases end in authored zero, and a 168-frame
boundary case independently catches early end even when that last zero would
mask an audio difference. Ten production corruption controls independently
fail actual reference comparisons: cursor, loop, direction, rate, C5, output
mix, sign, nearest rounding, sustain release and end timing.

The retained original two modules are read in place only after 4120's hashes
match. All 21 populated samples render bounded nonzero signed PCM using their
actual C5/loop metadata, and a release phase stays finite. Only output hashes,
energy and bounded final states are retained, never original audio. This is
sample-core bounds coverage, not original music/effect/audio equivalence.
Remaining integration/effect gaps include G/L/Q and lifecycle FX, ordinary
D/E/H and other unresolved voice effects, DCT/DCA, swing, pitch-pan separation,
filters/MIDI, surround, the 4176 instrument-only/carry boundaries, scheduling,
end-event/NNA lifetime reconciliation and BASS/host stop/free/reload ownership.
No original full-music or audible-game claim is made.

Validation: Node24.18.1 first on PATH; locked full build, all six IT suites,
independent PCM playback/ten controls, original21 bounds, LoadPE caller gate
and six BASS/PCM/audio-release/STOP/PE-entry/LoadPE protections PASS (18 steps).
All158 actual compiler-input hashes match disk and published
`39cf6d01b0a491058af7dddb448cbb09eb1c71c6`; protected tests used Wasm
`b8ddeeed8990a898f3c435cade0b4ed6cd61045cd3154a4a1a684a5619c569f6`,
unchanged through those tests. This includes CreateDir4192's separately
published API fix, not a mixer change; this standalone JS core is tested
through its actual source and is not linked into Wasm. Initial literal
expectations for half-step/release positions were corrected by hand; initial
reference inspection had a driver format warning subsequently fixed with
`-Wall -Werror`. An early end mutant survived a zero-final-wave comparison,
so the independent 168-frame tick-boundary case was added and catches it.
The original bounds harness first used the wrong intro path, then used the
retained documented path. Failed/initial scopes and logs remain named in the
run; no failed emulator test or original game runtime was retried. Publication,
bounded CI status, source recovery, hashes and native closure receipts are
retained there, with `result.json` written last. No remote box, worker, Wine,
Python, WARP, performance claim, host-audio/filesystem change or deployment.

## 4212 — D/E/F/H voice effects implementation (2026-12-12)

Implemented `lib/it-voice-effects.js` (Node/browser UMD) and the bounded,
explicit `createVoiceState(header, samples, {effects: true})` integration in
`lib/it-voice-state.js`. Browser callers load `ITVoiceEffects` first. The
existing default raw-state API remains available for unresolved-command
inspection; the new mode consumes sequencer row/tick commands, updates real
foreground voice volume and pitch state before envelope scaling, and returns
copied effect state with `effectsPending=false`. This is Windows 98 emulator
music-format compatibility, with no guest disassembly, dumps or patches.
BASS_MusicLoad still returns handle0/error41. No BASS, host-audio or filesystem
implementation changed, and this is not full-music or audible-game acceptance.

D uses independent channel full-byte memory, normal following-tick slides,
tick-zero fine xF/Fy slides, D00 recall, DFF upward precedence, D0F/DF0 edge
behavior and volume0..64 clamps. E/F share their channel full-byte memory:
normal following-tick pitch down/up, tick-zero Fx fine and Ex extra-fine
(low-nibble/4) slides; EF0/EE0 are zero amounts, not nibble recall. G/L are
never routed through these slides. H recalls speed/depth independently by
nibble, preserves channel phase between H rows, resets phase on an ordinary
new note, removes modulation on an inactive row and resumes retained memory
on H00. New-effects H advances phase on tick zero and uses the new sign/depth;
old-effects H leaves tick-zero phase unchanged and doubles depth with the old
sign. S30/31/32 select deterministic sine/ramp/square; random and non-reset
waveforms refuse. The sine is generated mathematically, not copied from a song
or player table. Both linearSlides and oldEffects flag combinations are tested.

The previous foreground's NNA remains authoritative. Detached/background
voices keep their slid base period and volume, stop receiving foreground row
effects, clear row vibrato modulation, and continue envelope/fade processing.
Note-only allocation retains the slid channel volume; an explicit instrument
restores that sample's defaults. Mapped note, original C5 speed and pan are
preserved. Each voice exposes `effects.period`, `vibratoPeriod`, `frequencyHz`
and `pitchCents`, plus labeled reference diagnostic fields. Period diagnostics
use the pinned player's sample-tuning quantization to 1/128 semitone; actual
`frequencyHz` retains the exact raw sample C5 and applies the relative pitch
change and pitch envelope. Public reference pitchbend is signed integer cents;
public period is the clamped/truncated Q12 mixer representation. This is not a
claim that arbitrary players or PCM resamplers round identically.

The stage has 64 private channel memories, at most256 voice slots, at most
10 million ticks/reset and at most16777216 work/tick, all lowerable. Voice-state
work reservation includes the stage before mutation. There is no growing event
history, NaN propagation, wrapping arithmetic or public snapshot aliasing.
Linear periods clamp0..7680; non-linear period underflow is retained explicitly
with a pitch-muted indication and finite frequency diagnostics, rather than
silently wrapping. PCM/end-event retirement remains the separate pending4176
integration, so an effect state does not establish a live rendered sample.

Ordinary volume-column volume0..64 and pan128..192 are sufficient for both
originals; other volume-column operations explicitly fail `UNSUPPORTED`.
G/L portamento, Q retrigger, combined K/L, lifecycle S effects, other voice
commands, random/non-reset waves, DCT/DCA, swing, filters and MIDI remain
unsupported. Transport A/B/C/T, SB and SE continue through the existing
sequencer. An unsupported opcode cannot bypass refusal by claiming a transport
disposition. Existing instrument-only/carry boundaries, sample-end/lifetime
reconciliation, PCM adaptation, scheduling and BASS stop/free/reload ownership
remain pending. The 4196 nearest-only model and its three documented high-step
and one-frame reference differences remain unchanged.

Primary semantics: [ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT),
and unmodified libxmp commit `5c63c2f7809dc6f17342df738a3dde5ca65221c9`
([effects.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/effects.c),
[player.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/player.c),
[read_event.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/read_event.c),
[period.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/period.c),
[lfo.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/lfo.c),
[it_load.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c)).
The source-only recovery recipe and SHA-256 pins are retained in
`scratch/runs/pocket-tanks-it-slide-vibrato-effects-implementation-20261212T4212/`.
No third-party test media were extracted. The observational native driver runs
actual `xmp_play_frame` and `xmp_get_frame_info`; it labels public channel fields
separately from version-specific internal periods, LFO and background fields.
The reference library is complete and unmodified. Expected reference values
are its observations, not calculations from the new production code.

Tracked `test/test-it-voice-effects.js` authors literal modules and literal
expected states, in Node and browser UMD, without retained-run dependencies.
It covers normal/fine/extra-fine and zero-memory slides, independent channels,
new-note reset, instrument/C5 changes, NNA/background ownership, envelope
scaling, volume/pitch clamps, both flags, tick-zero ordering, aliases, limits,
refusals and reset. Fourteen memory/direction/wave/phase/ordering/clamp mutants
must be RED. The previous Git voice implementation is independently RED on
a literal D02 sequence: volume stays32 instead of32,30,28,26.

Actual native reference playback covers49 authored modules/57 channel cases,
1488 observed ticks and18432 assertions. Eleven production mutations fail
those independent comparisons. Full effect-state comparison covers1248 ticks;
240 post-retirement high-pitch ticks compare transport only: `pitchHigh-5` and
`pitchHigh-21` ticks2..63, `pitchHigh-13` and `pitchHigh-29` ticks6..63. These
exact contexts are listed in `authored-reference.json`. Libxmp already retired
the virtual sample there; the pending4176 lifetime wiring prevents claiming
post-retirement voice parity. Internal period tolerance is1e-7, public Q12
period tolerance is one unit, and compared volume, pan, pitchbend and LFO
fields are exact. No reference or original audio is stored.

Both original4120 files are read in place only after their exact hashes match:
`pocket.it` SHA-256 `5e59cddc5190b2c13ba44172edf7aa1453c2d112c005f2df5531d0b26bf93672`;
`ingame.it` SHA-256 `259d60d304a7b08e337ad179b17b112631908d0128f8a436d88b7682f1fefb24`.
Actual unmodified native playback starts at the beginning, while the production
voice model selects only these foreground channel/time windows. Tick ranges
are absolute, half-open, at20ms/tick; order/row/channel numbers are zero-based.

| Original / effect | Channel | Ticks | Order / rows | Assertions |
| --- | ---: | --- | --- | ---: |
| pocket / D | 0 | [0,48) | 0 / 0..11 | 384 |
| ingame / D | 5 | [8010,8028) | 10 / 55..57 | 144 |
| ingame / E | 4 | [7140,7176) | 9 / 38..43 | 288 |
| ingame / H | 12 | [4884,4920) | 6 / 46..51 | 324 |

All138 selected ticks/1140 assertions agree, with no skipped tick inside those
windows. Four additional production direction/wave/phase controls are RED
against those actual original observations. Each window starts at an explicit
ordinary note on an instrument without envelope carry; prior background
voices and other channels' voice states are excluded, while full transport is
retained. Inactive H speed/depth inherited before the ingame H window are
excluded until its fully specified H94 refresh; the starting note resets phase.
Pocket ch0 stops before G at tick48. Pocket ch9 E10 at2784 has prior G00 at2776,
and H94 at2836 has prior G00 at2808, so those original E/H contexts are excluded
rather than falsely qualified. Ingame H stops before GE0 at4920; E ends before
the next note at7176. Full-song background accumulation and unsupported
contexts are not accepted; no surrogate projection or copyrighted tables are
committed. `original-reference.json` records the exact selected/excluded scope.

Validation PASS with Node24.18.1: locked full build, the new effects suite,
all six prior IT suites, independent authored/original comparisons and causal
controls, independent19968 original transport ticks plus20 authored80-tick
transport cases, LoadPE caller gate and six BASS/PCM/audio-release/STOP/PE-entry/
LoadPE protections (21 recorded steps). Protected Wasm SHA-256 is
`e7e6e1412cf36642bdfd071ea8a8f6ff2a221b91cf1cff4605b0ad2f6d1a6df2`,
unchanged through those tests. All158 actual compiler-input hashes match
published `2f27b0e7ed651c7d8365c2634fcc366df1b898e8`. Two disk sources already
contained later DeleteFile4220 WIP after compilation; an initial overstrict
post-build disk-equality check failed before focused tests. Its log/receipt
are retained; the fresh focused scope validates the actual compiled inputs
against Git and does not claim that later WIP was compiled. This standalone
JS effects stage is tested through its actual source, not linked into Wasm.
Initial literal math/cross-realm assertions and reference-window assumptions
were corrected; failed scopes are retained with their actual status. No failed
original game runtime was retried. Publication, bounded CI status, source hashes
and finite native/process closure are retained with `result.json` written last.
No new media, installer/game/browser/EULA execution, subworker, Python, Wine,
remote box, performance/WARP/exact-capture claim or deployment.

## 4232 — G/L and volume-column tone portamento (2026-12-12)

Implemented production tone portamento in the existing
`createVoiceState(header, samples, {effects:true})` path. G sets a mapped target
period on the actual foreground voice, leaves its playing pitch/sample and
voice id intact, and slides on subsequent ticks without overshoot. Target,
current period, original C5 base, channel memories, envelope and NNA ownership
are distinct state. The default raw-state API still refuses G/L; it does not
silently become a player. This is Win98 emulator game-music format
compatibility, with no guest disassembly, dumps or patches.

G00 recalls channel G memory. With compatibleG clear, ordinary E/F and G share
memory; fine/extra-fine E/F update E/F memory but bypass G memory. With the flag
set, E/F and G memories are separate. A completed target stops no-note G from
reactivating it after an E/F slide; a new target note or L can reactivate it.
Both linear and non-linear periods retain the previous tuning/rounding policy.
L uses G speed/target plus D's independent full-byte memory, including D00,
normal/fine slides, edge nibbles, volume clamps and tick-zero ordering.
Volume-column bytes193..202 implement the documented ten G rates
`0,1,4,8,16,32,64,96,128,255`; zero recalls G memory. The primary effect runs
before the volume slot; simultaneous G rates add. D/E/F/H and their nibble,
waveform and oldEffects behavior remain covered by their prior tests.

A note with active G normally retargets the existing sample without allocating
a new voice or applying NNA. Compatible G keeps the playing instrument/sample;
an explicit instrument resets non-carry envelopes while preserving sample
sustain release. In incompatible mode, an explicit instrument/sample change
follows the reference's actual replacement/NNA behavior. A same-instrument
sample change cuts the old voice and applies the reference's C5 period fix
for NNA continue. A different instrument using the same sample changes channel
envelopes/gain while the virtual voice retains its original NNA ownership.
Instrument-only G, release ordering, carry, and direction selection before a
synthetic target replacement are covered explicitly. Background voices retain
their period/volume and receive no foreground G/L. Unsupported Q, K, lifecycle
S effects, DCT, swing, pitch-pan, filters, MIDI and other volume-column effects
still refuse explicitly, including an unsupported proposed G instrument.
The existing ended-envelope/instrument-only boundaries outside this G subset
remain pending. Fixed lowerable work/tick/voice caps include the extra channel
scan; snapshots do not alias target or memory state.

Independent semantics use primary
[ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT)
and complete unmodified libxmp commit
`5c63c2f7809dc6f17342df738a3dde5ca65221c9`:
[effects.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/effects.c),
[read_event.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/read_event.c),
[player.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/player.c),
and [it_load.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c).
The retained native driver calls `xmp_play_frame` and `xmp_get_frame_info`;
public channel period/pitchbend/volume/pan are labeled separately from
version-specific internal current/target periods, memory, envelope/release,
instrument/sample and background fields. No audio is saved. Source-only
recovery and archive/source pins are retained in the run.

`test/test-it-portamento.js` authors literal modules and expectations, with no
retained-run dependency. Actual independent playback covers **181 authored
modules, 3040 ticks and 60128 assertions**, without excluded ticks. This
includes all eight instrument-mode flag combinations, sample mode, rising,
falling, same/near targets, no voice/no note/G00, E/F/G memory matrices, sample
C5/note maps, instrument-only changes, no retrigger, NNA backgrounds, envelope
carry/release, L normal/fine/zero D memory and all ten volume rates. Fourteen
literal production mutants are RED; thirteen mutations independently fail
actual native-reference comparisons. The preceding production commit is RED
because it refuses G. A narrow coordinator-authorized update replaces only
obsolete G/L refusals in the prior effects test with literal supported-state
checks; its remaining refusals and all fourteen D/E/F/H mutants still pass.

Both original4120 modules are read in place only after matching the retained
SHA-256 pins (`pocket.it` 5e59cddc…93672; `ingame.it` 259d60d3…efb24).
Five bounded foreground windows compare **310 ticks / 3282 assertions**, with
zero skipped selected ticks: pocket ch0 [0,56), pocket ch9 [2744,2860), ingame
ch5 [8010,8028), ch4 [7140,7176), and ch12 [4884,4968). Ranges are absolute,
half-open,20ms/tick. This includes original G09/G00, GE0/G08/G00 sequences,
and previously excluded following E/H contexts, plus the prior D/E/H windows.
Target/current periods and refreshed G/E/F memories agree; five original
causal controls are RED. Prior backgrounds, other channels' voice states and
inactive pre-window memories before explicit refresh remain excluded, exactly
as recorded in `original-reference.json`. Full transport is retained. There
is no full-song, original PCM/audio or audible-game acceptance claim.

Evidence and finite process receipts:
`scratch/runs/pocket-tanks-it-portamento-implementation-20261212T4232/`.
Node24.22.1 locked full build and all21 focused steps pass: exact prior effects
suite, all six earlier IT suites, native authored/original comparisons and
controls,19968 original transport ticks plus20 authored80-tick cases, LoadPE
caller gate and six BASS/PCM/STOP/lifecycle/PE-entry protections. Actual158
compiler-input hashes match the published build-input head in `build-pins.json`;
standalone JS is tested from its actual files, not represented as Wasm code.
Initial comparison/harness failures and their corrected causes are retained;
no failed game runtime or endpoint was reused. Publication and bounded CI
observations are recorded separately; queued CI is not a verified pass.

**BASS_MusicLoad remains0/error41.** No PCM mixer, BASS, host-audio or filesystem
code changed. Pending4176 sample-end/NNA lifetime reconciliation, PCM/scheduling
adaptation, and4196 nearest-only behavior/three high-step and one-frame
reference differences remain unchanged. No new media, installer/game/browser/
EULA execution, Windows/Wine reference, subworker, Python, benchmark box,
performance/WARP/exact capture, deployment or full-music claim.

## 2026-12-12: bounded streaming renderer composition (4252)

`lib/it-renderer.js` now composes the actual instrument/pattern/sample decoders,
sequencer, effects-enabled voice state and PCM mixer. Node and browser UMD API:
`ITRenderer.createRenderer(Uint8Array, outputRate, options)` returns `render(n)`,
`getState()`, `reset()`, `stop()` and `dispose()`. `render` returns interleaved
stereo Float32 PCM, requested frames, music frames, absolute frame bounds,
tick/voice observations and end events. Partial requests retain the exact
sequencer tick remainder; zero-frame requests do not advance. An order end or
bounded repeat produces explicit terminal state and a silent requested suffix.
SB pattern loops and SE delays remain inside a traversal; backward B and FF
restart boundaries consume `repeat` (default0). No visited-row approximation.

Each player copies its input and owns all engines. Reset reconstructs them in
a new epoch; Stop releases decoded samples/engines but retains private module
bytes for reset; dispose also drops those bytes. Snapshots are copies. Stable
voice serial, slot, sample and core epoch identify a PCM incarnation. Physical
sample exhaustion retires only that incarnation before another tick command:
D/H/G cannot operate on its dead foreground, and its end cannot kill a later
voice reusing the slot. New notes retrigger, G/L/volume G preserve cursor and
identity, and NNA backgrounds keep their own cursors, envelopes and release
state until actual end/cut/fade. Integer IT mixed-volume zero now retires only
backgrounds, matching pinned `virtual.c:libxmp_virt_setvol`, including positive
raw volume reduced to zero by sample/instrument/channel/global factors.

Adapters preserve note maps, C5 tuning, effects pitch/vibrato and envelopes,
independent sample/instrument/channel/global volume factors, header mix gain
and pan separation. Surround is now a supported PCM parameter: centered left
and inverted centered right. Explicit volume-column pan and new-note default
sample/instrument pan clear surround. G retains its prior pan (the independent
reference rejected an attempted default-pan reset). Default gain is mixVolume/48;
user `gain` multiplies final Float32 values, without implicit clipping.

Options have hard ceilings and can only lower them: input32MiB, peak decoded
sample copies32MiB, voices256, frames/call16384, lifetime frames1e9, ticks1e7,
ticks/call256, work/call16777216, repeats100; output rate8000..192000 and gain0..16.
Budgets are checked before output/sample allocations and tick loops. Both
construction and runtime failures discard partial engines. Mandatory unsupported
events raise contextual errors; no original event is removed. The inherited
signed8 mono IT214/215 and nearest interpolation restrictions remain. Automatic
sample vibrato is explicitly refused at trigger. Portamento after a foreground
volume-envelope/fade zero is explicitly refused: the state core ends it whereas
libxmp retains a silent foreground cursor that G can revive. Foreground-only
retention is therefore a remaining lifecycle gap, not claimed parity.

Evidence: `scratch/runs/pocket-tanks-it-streaming-renderer-implementation-20261212T4252/`.
The recovered, unmodified pinned libxmp5c63 player is reference-only, with an
observational C driver; production has no native/library runtime dependency.
Thirty authored whole compressed modules compare9341 observations and30574
exact signed16 values against renderer PCM scaled by16384. Every reference
tick is split across two production render calls. Other authored cursor cases
allow at most1/16 sample (actual maximum below3e-12); selected dyadic samples,
gain/pan and unit-rate stepping give exact PCM. Tests cover real decode through
DSP: mid-tick/end-boundary, next note, old NNA tail/new slot, sustain/normal/
ping-pong release, maps, all supported D/E/F/G/H/L/volume G, envelopes, surround,
tempo/row loops, arbitrary partitions, caps, malformed/unsupported, Stop/reset/
dispose and stale identity/epoch. Twelve tracked renderer mutants, fifteen PCM
mutants and nine independent reference mutations are RED. The first chunk
control failed to detect a mutation with whole-tick requests; that failure is
retained and the partitioned reference check detects it. Other initial reference
assumption failures and corrections are also retained.

Both exact4120 originals were played by libxmp completely through their first
traversals plus the first repeat tick (7681 and12289 observations). Production
transport matches every tick/order/pattern/row/speed/tempo/frame count; the prior
19968-tick check passes separately. Actual renderer consumes **all channels and
events** until a mandatory random-pan feature: pocket instrument8/randomPan13,
tick1024, order2/pattern7/row64/tick0/channel7, frame903168; ingame
instrument3/randomPan32, tick0/order0/pattern4/row0/channel6. Thus only pocket's
first1024 ticks (20.48s,903168 frames) are rendered; ingame has zero supported
rendered ticks. No full-song renderer or original PCM parity claim is made.

The intro prefix has66166 voice observations, with no count/instrument/raw
volume/fade/envelope-position/base-period/pan/release/direction differences after
silent-NNA reconciliation. There are5650 cursor differences above1/16 sample:
raw C5 stepping versus libxmp's loader transposition/finetune quantization, then
`note_to_period_mix`. The first four differences reproduce exactly from the
independent mixer formula428*8363/rate/period (`cursor-cause.json`). For example,
first voice cursor116.398822560 versus116.310612490 after882 frames. This affects
nearest sample selection and prevents exact original PCM parity. The prior4196
three high-step/one-frame reference differences remain disclosed; none occurred
among4688 loop-voice observations in this prefix (maximum step/loop span0.007942).
Later original paths remain unrendered and unqualified.

Prefix PCM is finite/nonzero stereo: RMS0.221998/0.213151, mean-0.001354/-0.000682,
peak1.60517 with unclipped headroom;3585 silent frames, longest2646 (60ms).
The complete supported prefix in214 irregular chunks has the same SHA-256
`be926f3ef8e9f7ac1f9cc00824dfb1bd0e0f5b3bfba8785ce88918015ba25266`.
Only hashes, aggregate metrics and selected original diagnostics are retained,
not original audio or full event tables. No music/listening quality claim.

Node24 locked full build passes with158 actual compiler inputs, plus all23
focused steps: new renderer, every prior IT suite, prior pinned effects and181
portamento modules, authored/full original transport, reference mutations,
LoadPE caller gate and six BASS/PCM/Stop/lifecycle/entry guards. Standalone JS
is tested from actual files; it is not misrepresented as a Wasm compiler input.
Publication and bounded CI observations are separate; uncompleted CI remains
unverified. **BASS_MusicLoad remains0/error41**. No BASS/host-audio/filesystem
integration, game/browser/installer/EULA run, new media, Wine, subworker,
benchmark/WARP/perf/exact capture or deployment occurred.

## 2026-12-12: mandatory instrument random pan in streaming playback (4268)

The real voice and streaming renderer now implement instrument RP. Both exact,
unmodified 4120 originals advance past the previous tick1024/tick0 refusals and
render every channel through their first traversal and one bounded repeat tick.
BASS_MusicLoad remains **0/error41**; this is standalone music-format/DSP
compatibility, with no BASS, host-audio or filesystem integration or audible
game claim. No guest disassembly, dumps or patches were used.

Primary format reference is [Jeffrey Lim's ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT).
It identifies the RP field but calls its playback unimplemented, so it does not
establish a distribution. Playback semantics here come from the pinned libxmp
5c63c2f actual [read_event.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/read_event.c),
[player.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/player.c),
[effects.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/effects.c)
and [rng.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/rng.c).
For amount A in0..64, a nonzero amount samples
`floor((A+1)*uint32/2^32)-floor(A/2)`. The discrete range is
`-floor(A/2)..ceil(A/2)`, scaled by4 in the0..255 pan domain. RP13 therefore
offsets -24..+28; RP32 offsets -64..+64; RP64 offsets -128..+128.
Amount0 consumes no draw; malformed amounts are rejected rather than clipped.

The offset is separate from channel pan memory. Existing channel -> instrument
-> sample default precedence is preserved. The pan envelope evaluates from that
base, then swing is added, then the result clamps0..255. Renderer pan separation
and mono/surround adaptation follow that stage. Surround still consumes a draw
on a real trigger but uses centered opposite-sign stereo coefficients. Explicit
volume-column pan clears surround AND the active random offset, including on
the triggering row and the G target early-return path, without another draw.
The first independent comparison caught this FX_SETPAN detail; its failure and
the corrected comparison are retained. Pitch-pan, random volume, DCT/DCA,
filters, MIDI and other unsupported effects retain their existing refusals.

Each new sample incarnation samples once, including a G that actually replaces
a sample under the existing compatibility flags. Ordinary G/L/volume G targets,
same-sample instrument changes, compatible-G ignored instruments, their
instrument-only target paths, releases, empty ticks and observations do not
sample. Unmapped/suppressed notes and sample mode do not draw. Other
instrument-only combinations keep their existing explicit refusal. No new
retrigger or volume-swing policy was inferred.

`createVoiceState(..., {rngSeed, rngState})` and
`createRenderer(bytes, rate, {rngSeed, rngState})` accept uint32 integers.
Default seed is1; optional rngState supplies the initial raw generator state.
Reset restores that initial state and clears the draw counter. Seed/state0
follows the reference zero-to-one step rule. `getState().rng` on the voice core
(renderer `getState().voice.rng`) copies algorithm, seed, initialState, state
and draws. Observations never consume draws; players have no shared RNG or
Math.random dependency. The pinned generator's last operation is a left shift,
not the final XOR of conventional xorshift32; tests distinguish them.

NNA backgrounds keep their own sampled pan through release/fade and later
notes. There is a specifically measured reference limitation: pinned
read_event.c draws into the channel before copy_channel, so an old background
inherits the NEW draw. Production intentionally preserves the old incarnation's
draw as requested. The native observer confirms18 such observations in three
authored NNA cases and47679 in-game observations (first tick12/order0/pattern4/
row2/tick0/channel6: old -16 versus reference -14). This difference is disclosed,
not treated as exact background-pan or original-PCM parity. Foreground sampled
and final pans and every observed original RNG state match the seeded player.

Evidence: `scratch/runs/pocket-tanks-it-random-pan-implementation-20261212T4268/`.
The recovered static libxmp is unmodified. Its observational C driver calls the
actual libxmp_set_random after start and records RNG state, raw swing, base/final
pan, virtual lifetimes and small authored PCM. This is independently seeded
full playback, not merely a source-extracted formula.111 authored modules pass
9348 checks and120240 exact signed16 PCM values (Float32 scaled by16384).
Literal tests cover exact low/mid/high uint32 draws, amounts0/1/13/32/64,
sequence, zero seed, reset, two players, arbitrary chunks, pan/envelope/surround,
default precedence, all eight compatibility-flag combinations, G/L/volume G,
same/different-sample instruments, NNA/release, no instruments/sample mode,
invalid states/amounts and work/output/slot caps. Sixteen tracked mutations and
eight independent-reference mutations are RED, including ignore/range/scale/
clamp/order/draw timing/reset/seed propagation/shared-player state/explicit pan.

Original inputs retain the exact4120 SHA-256 values documented above. No
original audio or complete event tables are retained; hashes, aggregates and
selected diagnostic contexts are in original-reference.json.

| Original | First-traversal ticks | Produced stereo frames | Music seconds | RMS L/R | Peak | PCM SHA-256 prefix |
|---|---:|---:|---:|---|---:|---|
| pocket.it | 7680 | 6773760 | 153.6 | .290678/.284911 | 2.301583 | bb1262829c7b6350 |
| music/ingame.it | 12288 | 10838016 | 245.76 | .286638/.286777 | 1.645538 | 37978f663f3bcd50 |

All PCM is finite. Nonzero scalar values:13528698/21675332; stereo-different
frames:6761748/10837454. Silent frames:9377/29; longest silent spans2646/4.
Means L/R are -.004787/-.001574 and -.029321/-.019018; output remains unclipped.
Irregular partitions produce the same complete traversal hashes. Both
repeat:0 renderers explicitly end with zero music frames at the boundary;
repeat:1 produces another882 frames at intro order0/pattern1/row0/tick0 and
in-game order3/pattern7/row0/tick0, with continuing matching RNG state.
Every transport tick/order/pattern/row/speed/tempo/frame count matches, including
the repeat observation. Intro uses2531 draws; in-game2021 then2022 at repeat.
Observed instrument7 swing spans -8..8 and instrument8 -6..7 in the intro;
in-game instrument3 spans -16..16.391341 matched voice lifetime observations
check sampled-pan persistence; no background re-draw is hidden.

Full traversal rendering is established; exact original PCM parity is not.
Existing C5 loader/transposition/finetune quantization versus raw-C5 stepping
still differs at tick0 (intro channel0 cursor116.398822560 versus116.310612490).
There are62992/305957 cursor observations over1/16 sample, and42 in-game
direction differences, first tick368/order0/pattern4/row61/tick2/channel0/sample2.
The distinct silent-foreground gap first appears in-game at tick2960/order3/
pattern7/row109/tick2/frame2610720: channels8..10, sample4, voices732..734 retire
at fadeout-zero while the reference keeps silent foreground cursors.112 ticks
have count differences/336 unmatched silent reference observations. It does
not prevent these traversals; G after such an end remains explicitly unsupported
and its causal authored guard stays intact. No voice was clamped/retired to hide
these differences. Nearest-only and the three prior high-step/one-frame cases
remain; neither original traversal reaches those high-step/one-frame loop cases.

Node24 locked full build and26 focused steps pass: all prior IT suites/mutants,
181 prior portamento reference modules,30 prior renderer PCM modules/30574 exact
values, all19968 original transport ticks, authored transport, old/new reference
mutations, LoadPE caller gate and six BASS/PCM/Stop/lifecycle/entry guards.
The158 actual Wasm compiler inputs include two foreign CopyFile WIP files;
build-pins.json/compiler-diff.patch record that fact. Standalone DSP JS is
tested directly, and no false published-Wasm-input equivalence is claimed.
Publication and bounded CI are separately recorded; unfinished CI is unverified.
No media/installer/game/browser/EULA execution, Wine, subworker, temporary Boat
box, WARP/perf, deployment, force-center, module patch or reference-audio
substitution occurred. Box ID/state/expiry/create/delete/stop receipt are null.

## 2026-12-12: causal C5/effect-period cursor adapter fix (4284)

The renderer now passes the resolved `effects.mixPeriod` into the PCM mixer as
an explicit `itMixPeriod` parameter. Previously the effects engine already
computed the correct tuned period, including slides/vibrato/envelope pitch and
inherited G periods, but the renderer passed only mapped note and relative
cents. The mixer therefore reconstructed a rate from **raw C5**, bypassing the
quantized absolute period. `effects.frequencyHz` now reports the rate actually
played: `428*8363/mixPeriod`; the adapter step is
`428*8363/outputRate/mixPeriod`. No cursor accumulation, reset, loop endpoint,
reflection, release or NNA identity code changed. Original data is unmodified.

This selects a numeric compatibility policy, not a Windows reference oracle.
[ITTECH](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT) defines
C5Speed as bytes/second at C5 and gives the musical linear-slide ratios.
Pinned libxmp5c63's actual
[IT loader](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c),
[period conversions](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/period.c)
and [mixer](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/mixer.c)
provide the chosen signed truncation to1/128 semitone, cent128 bend and final
period/rate conversion. For example C5=49384 becomes49380.499381059642Hz;
13842 becomes13838.187252908752Hz;8363 stays8363Hz. The public standalone PCM
note/cents/raw-C5 contract stays unchanged. `itMixPeriod` is opt-in, persists
across parameter updates, and explicit `null` returns to raw-C5 calculation;
invalid values reject atomically. No hidden global rate quantization is added.

Both exact4120 originals and seed1 from4268 were re-rendered with every channel
through their complete first traversal, irregular chunk partitions and one
bounded repeat tick. Every transport and native seeded-reference stream hash
is unchanged; pairing and unmatched records are retained.

| Observation | Before | After |
|---|---:|---:|
| Intro cursor differences >1/16 sample,81252 paired observations |62992|0|
| In-game cursor differences >1/16 sample,310089 paired observations |305957|0|
| In-game direction differences |42|0|
| Intro/in-game step differences >1e-12 |76552/309539|0/0|
| Repeat tick paired cursor/direction observations |3+19|all agree|

Intro tick0/order0/pattern1/row0/tick0/channel0/sample1 previously ended at
116.398822560164 versus reference116.310612490357. It now ends at
116.310612490360, with exact matching step1.4107830073586811. The first known
in-game direction case, absolute tick368/order0/pattern4/row61/tick2/channel0/
sample2, is explicitly checked. Its raw-C5 step.31535147392290247 previously
advanced the cursor to15493.660000320464, already forward after crossing the
ping-pong lower endpoint15459. Correct period257.4938329863547 gives
step.3152103318823528 and cursor15470.275806169237, backward as the reference
15470.275806233523. The loop itself remains [15459,26352), unchanged.
Maximum full-traversal endpoint errors are1.04e-6/2.04e-6 samples, explained by
unchanged per-frame double additions versus native per-segment multiplication.
No final cursor rounding, threshold correction, clamping or record exclusion.

PCM remains finite, nonzero stereo and unclipped. First-traversal frame totals
remain6773760/10838016 (153.6/245.76s). Irregular partitions reproduce each whole
traversal's complete hash, and each bounded repeat produces882 frames.

| Original | RMS L/R after | Peak after | PCM SHA-256 after |
|---|---|---:|---|
| pocket.it |.290164/.284995|2.314204|519637db73d5e9a55aa46da238705bc36235f5eb3819100928eaf4cf3d17658b|
| music/ingame.it |.285411/.287219|1.537280|39c3e7ea9da415fa9d15305f33a8b05e490562bf00de708e3490271282412cb3|

Evidence: `scratch/runs/pocket-tanks-it-c5-cursor-fix-20261212T4284/`.
Fresh frozen baseline and exact in-memory source reversion reproduce both
full-original PCM hashes and all original mismatch counts, including the42
direction differences; the candidate removes them. Actual unmodified pinned
native playback checks160 authored modules,10566 period/frequency/step/cursor/
direction/transport assertions, all18 distinct original tunings at8000/8363/
44100 output rates,25 semitones, all8 combinations of linearSlides/oldEffects/
compatibleGxx, fine/extra-fine E/F, G/new-instrument/maps/H/pitch envelopes,
sustain/ping-pong release, NNA and integer/non-dyadic stepping.3456 signed16
onset PCM values match exactly under nearest interpolation and Float32*16384
scaling. New tracked literals include actual native rates, the116.310612 cursor,
short PCM, raw-C5 contract, reset/chunks/two players and7 causal mutants RED;
7 additional mutations fail independent native observations. Prior integer/
non-dyadic multiwrap PCM controls and every unrelated refusal remain intact.

Numeric limits stay explicit: native nearest reads use truncated signed Q16
steps inside each segment, while this mixer retains double per-frame nearest
reads. Controlled longer non-dyadic PCM probes count488 scalar sample-choice
differences despite agreeing rates/cursor endpoints; no new Q16 mode is added.
This does not explain the original raw-C5 cursor/direction error. The three
prior high-step/one-frame reference edges remain unchanged and absent in both
full originals. Silent foreground lifetime still differs at tick2960, with112
count differences and336 unmatched silent reference observations. NNA own-pan
versus reference copy ordering still differs at47679 in-game observations.
G after a silent foreground end remains explicitly unsupported. Consequently
there is no full original PCM, Win98, unseeded bit-identity or listening claim.

Node24 locked full build and27 focused steps pass, including every prior IT
suite,111 seeded pan references/120240 exact PCM values,181 portamento cases,
30 renderer references/30574 exact PCM values,19968 original transport ticks,
prior mutants, caller gate and all six BASS/PCM/STOP/lifecycle/PE-entry guards.
The build's158 actual compiler inputs include one foreign MoveFileEx WIP file;
`build-pins.json` and `compiler-diff.patch` identify it. Standalone JS is tested
from its actual source, not claimed to be a Wasm compiler input. Initial literal,
Q16 expectation and concurrent authored-input harness failures are retained and
explained; no original game runtime was executed or retried. Publication and
bounded CI observations are separate; an unfinished/inaccessible CI is unverified.

**BASS_MusicLoad remains0/error41.** No BASS/host-audio/filesystem integration,
new media, installer/game/browser/EULA execution, guest disassembly/dumps/
patches, Wine, subworker, temporary Boat box, WARP/perf/exact capture or public
deployment. Box ID/state/expiry/create/delete/stop receipt are null.

## 2026-12-12: silent foreground ownership and subsequent notes (4296)

Standalone playback now separates logical IT `NOTE_END` (`noteEnded`) from
physical voice retirement (`ended`). Fadeout zero and a final zero volume node
mark the logical end while foreground envelopes and the PCM cursor continue.
They still own their slot. Backgrounds retire at logical end or integer mixed
volume zero; physical sample exhaustion, cuts, replacement, Stop/reset/dispose
still retire normally. There is no keep-all or implicit stealing policy.

[ITTECH](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT) describes
fade calculation and foreground/background allocation. The precise ownership
and later-command policy is independently checked against unmodified pinned
libxmp5c63c2f7809dc6f17342df738a3dde5ca65221c9:
[player.c process_volume](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/player.c),
[read_event.c read_event_it/check_fadeout](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/read_event.c),
and [virtual.c setvol/setpatch](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/virtual.c).
`NOTE_END` disables tone targeting: a later keyed G/L/volume G starts a new
sample incarnation, rather than sliding the silent cursor. G without a key
keeps the existing owner. Instrument-only G can reset volume/fade without
restarting the sample; an ended envelope resets volume separately from pan
and pitch. Carry with remaining fade preserves volume position and fade;
otherwise volume resets. The first instrument-only command after a key and
subsequent commands differ (`noteSet`), including after revival. A real key
clears logical end before copying an NNA background, so a revived audible
background survives. Incompatible G sample replacement clears envelope/fade
release before that copy, while sample-sustain release remains separate.
Even a cut followed by an ended carry retrigger can retain fade while resetting
the envelope; this unintuitive pinned behavior has positive native coverage.
The earlier statement that G necessarily revives the old silent cursor was too
broad: keyed G after logical end actually retriggers.

Evidence: `scratch/runs/pocket-tanks-it-silent-foreground-20261212T4296/`.
Literal whole compressed modules isolate fade zero versus envelope zero,
foreground ownership versus all four NNA actions, physical exhaustion/cuts,
ordinary notes, G/L/volume G, instrument changes, carry/fade reset, first/later
instrument-only commands, bounded slots, prolonged silence and Stop/reset.
282 authored modules pass56384 state/transport/cursor assertions and112224
exact signed16 PCM values; seven tracked and seven native causal mutations are
RED. Exact baseline source makes268 of282 modules fail;14 preserved controls
still pass. The reference runs real pinned playback with nearest interpolation; production
has no libxmp dependency. Every reference tick is split across two production
render calls. Narrow old end/refusal assertions now have positive independent
coverage; prior effects/transport/G-L/mixer tests and their mutants remain.

Both exact unchanged4120 originals still render all channels through complete
first traversals plus a bounded repeat tick: intro7680 ticks/6773760 frames,
in-game12288 ticks/10838016 frames, then882 repeat frames each. All transport,
active counts, pairing, periods, fade, envelope counters, release, RNG and
foreground pan comparisons agree. There are391699 paired cursor/direction
observations including repeats; the former112 count differences and336 unmatched
silent observations are zero. Specifically in-game voices732..734/channels8..10/
sample4 stay foreground from tick2960/order3/pattern7/row109/tick2/frame2610720
through tick3071, then ordinary notes replace them at tick3072. Those336 silent
cursor observations are explicitly checked. Original full PCM and irregular
partition hashes remain exactly the4284 hashes, since retained voices are
silent. Exact source reversion restores the baseline lifetime mismatch and
full-original hashes; this is functional correctness, not a performance result.

C5/effect-period adaptation and double cursor precision remain unchanged, as do
seeded RNG and own-pan NNA behavior. The47679 in-game background-pan copy-order
differences remain disclosed. Native nearest Q16 segment reads versus double
nearest reads, the488 previous authored scalar choices, and the three previous
high-step/one-frame reference edges remain unchanged; no full-original PCM or
Windows/listening parity is claimed. Other unsupported effects/instrument-only
combinations still refuse explicitly. **BASS_MusicLoad remains0/error41**;
there is no BASS/host-audio/filesystem integration or audible-game claim.

Node24 locked full build, focused suites, pinned authored/reference comparisons,
LoadPE caller gate and six BASS/PCM/Stop/lifecycle/entry guards pass. Actual build
input pins disclose foreign volume-information WIP, rather than claiming the
published commit alone regenerated that Wasm. Publication and bounded CI are
recorded separately; queued/inaccessible CI remains unverified. No original
game or browser launch, new media, guest disassembly/dumps/patches, Wine,
Python, workers, exact capture, WARP/perf, deployment or Boat box was used.
Box ID/state/expiry/create/delete/stop receipt are all null.

Initial fixture/API assumptions and a mutation that the first literal selection
failed to detect are retained in the run; additional causal literals now make
all seven controls RED. The first reversion launcher exceeded the per-variable
environment limit before spawning the reference. The cross-context full-song
reversion then hit its180-second deadline after the intro and stopped cleanly.
A fresh isolated CommonJS process compiled the same SHA-verified Git baseline
sources and completed both traversals/repeats, reproducing the entire baseline
result exactly. No original runtime or stale endpoint was used by these checks.

## 2026-12-12: supported random-pan/NNA channel-copy order (4308)

The standalone streaming renderer now follows pinned libxmp's channel-copy
order. A genuine trigger assigns its new random-pan value to the channel and
the departing NNA foreground inherits that value, including zero, before the
new foreground's explicit pan clears its own swing. Older backgrounds retain
their existing values. Base pan, envelope, release, fade, sample cursor and
voice identity are not copied from the new foreground. This supersedes 4268's
root-requested keep-own-pan rule and its disclosed 47,679 in-game differences;
that rule was an assumption, not an automatic-review restriction.

The exact independent implementation is pinned
[read_event.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/read_event.c#L1182-L1328):
validate/map the trigger, call virtual setpatch, sample volume swing then pan
swing into the foreground channel, check allocation result, copy that channel
to the NNA background, then reset foreground instrument/envelopes/fade/sustain,
apply pan defaults and effects. The background keeps its old sample/base pan
and envelope state but receives the newly assigned raw swing. Existing tails
are not revisited. [virtual.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/virtual.c#L434-L540)
performs duplicate checks before virtual allocation and before these draws.
DCT execution remains explicitly unsupported here; DCT=0 repeated identical
keys/samples positively verify that equality alone neither cuts old tails nor
redraws them. DCA is not newly implemented or inferred. Q retrigger and other
unsupported lifecycle controls still refuse before allocation/drawing.

The primary source was also inspected directly, rather than treating ITTECH's
old "not implemented yet" RP description as a playback specification.
Jeffrey Lim's released
[IT_MUSIC.ASM](https://github.com/jthlim/impulse-tracker/blob/58c44e48dfdf479b186db17df0f2fa494b8c9aa9/IT_MUSIC.ASM)
(`AllocateChannel`, `InitPlayInstrument`, `ApplyRandomValues`, `Random`) and
[IT_M_EFF.INC](https://github.com/jthlim/impulse-tracker/blob/58c44e48dfdf479b186db17df0f2fa494b8c9aa9/IT_M_EFF.INC)
(`InitNoCommand`) use a different model: disown/apply NNA and duplicate handling,
allocate/initialize the new slave, mark pending randomization, then apply random
values to the current slave. `ApplyRandomValues` calls its two-word `Random`
routine for volume and pan even when the corresponding amount is zero; pan
uses signed multiplication/shift and writes the slave's pan directly. That
source does **not** establish libxmp's raw-RPV copy order, generator or draw
counts. The supported behavior tested here is explicitly the independently
seeded pinned-libxmp contract, not original-IT bit identity or a Windows oracle.
Primary source commit, file hashes, retained license and observations are in
`primary-source-provenance.json` and `source-order.json` in the run.

The actual code change is one conditional swing assignment in
`lib/it-voice-state.js`'s real trigger transition; renderer/effects/mixer policy
is unchanged. There are no song-specific rules or production native-library
dependencies. New RP is still sampled once per supported trigger, including a
G which really replaces the sample; ordinary G/L/volume-G targets and their
compatible/same-sample paths do not draw. Unmapped/suppressed notes do not draw;
RP0 assigns zero without drawing. Releases, sustain, carry, logical/physical
end, snapshots and chunking introduce no extra draws. Reset restores each
player's configured initial raw seed and count, rather than using time or a
shared generator. Original-song repeats continue the stream without reseeding.

Evidence: `scratch/runs/pocket-tanks-it-nna-pan-order-20261212T4308/`.
`test/test-it-nna-pan-order.js` authors 330 complete tiny modules covering all
eight compatibility-flag combinations, four NNA modes, identical-note
duplicates, mapped instruments, zero RP, explicit/default pan, sustain/release,
carry, silence, physical end, targets and repeated keys. Each is decoded and
rendered with partition/reset/UMD controls. The unmodified pinned static
reference, seeded through its real context after player start, passes 74,744
state/transport/RNG/cursor checks and 32,064 exact signed16 PCM values across
these modules. Baseline fails 252 modules and preserves 78 meaningful controls.
Exact SHA-checked Git-source reversion in isolated CommonJS processes restores
the same 252 failures and **all** baseline original counters, reference/PCM
hashes and repeat observations. Six tracked and six native negative controls
are RED: omit copy, copy after explicit pan, overwrite all backgrounds, copy
new base pan, draw twice, and omit zero copy. Initial literal/API test-authoring
assumption failures are retained and distinguished from these final controls.

Both unmodified originals retain their pinned 4120 input hashes. Complete
first traversals plus the first repeat compare all paired raw/final pans,
volume/fade/envelopes/release, period/step, cursor/direction, channel counts,
transport and RNG. There are 391,699 paired observations including repeat,
with zero differences in those comparisons. The baseline's first raw-pan
failure is reproduced at in-game tick12/order0/pattern4/row2/channel6, -16
versus -14; all 47,679 raw-pan and 23,716 resulting final-pan differences become
zero. The prior 112 count/336 silent-foreground mismatches remain zero.

| Original | Traversal ticks | Stereo frames | Draws before repeat | PCM SHA-256 |
|---|---:|---:|---:|---|
| pocket.it | 7680 | 6773760 | 2531 | `519637db73d5e9a55aa46da238705bc36235f5eb3819100928eaf4cf3d17658b` |
| music/ingame.it | 12288 | 10838016 | 2021 | `f1b3ee7e234703aaef6b7cfe828c6ffefe9127fcd25422ceba9310472f5a0a46` |

Irregular chunk partitions reproduce both complete PCM hashes exactly. Each
repeat:0 renderer ends with zero music frames; repeat:1 yields another 882
frames with matching pan/lifetime/cursor/RNG state. Intro PCM is unchanged;
in-game PCM changes with the corrected background pan. No original audio or
full event table is retained. Q16 sample reads, double cursors, numeric limits,
nearest-only mixing and the three prior high-step/one-frame reference edge
differences remain unchanged; neither original reaches those edge cases. No
full-original PCM/reference, listening, Windows or unseeded identity claim.

Node24 locked full build and 34 focused steps pass, including the 111 pan,
282 lifetime, 160 C5, 181 portamento and 30 renderer native modules; all prior
decoder/transport/effects tests and existing mutants; six BASS/PCM/Stop/entry
guards and `check-load-pe-callers`. The only prior tracked pan changes replace
the obsolete own-draw assertion and retarget its background mutation to the
actual copy. Prior independent pan comparisons now assert background RPV/final
pan positively instead of exempting it. Actual build input identities and
publication/CI observations are retained separately; incomplete CI remains
unverified. **BASS_MusicLoad stays 0/error41**; no BASS/host-audio/filesystem
integration or audible-game claim. No original game/browser launch, Wine,
Python, worker, capture/WARP/perf, deployment or Boat box was used. Box
ID/state/expiry/create/delete/stop receipt are all null.

## 2026-12-12: supported IT HMUSIC streaming bridge (4320)

The former unconditional MusicLoad refusal is replaced for the **existing IT
renderer subset**, with BASS flags 0 or LOOP (4). Both immutable original IT
files now load through public x86 BASS calls, own independent B3 music handles,
and produce changing signed stereo PCM16 through the existing host voice stream.
This supersedes earlier 0/error41 statements only for that supported boundary.
It does **not** make the original game's requested music mode supported.

MusicLoad gathers memory bytes and filenames through canonical guest access
(including real shared-heap cuts and non-affine pages), and files through the
existing guest VFS open/seek/read/close and lazy-read continuation. There is no
host-filesystem escape or reference-library dependency. Parsing/sample decoding
happens at load; rendering starts at play. Limits are 64 process-owned music
records, 32 MiB retained compressed inputs in total, 32 MiB per memory input,
and the inherited 16 MiB file-read cap. Per-renderer decode/work limits remain.
Invalid formats, malformed/truncated data and unsupported music flags fail
explicitly; flags report BASS error20, unsupported file content error41. A
late unsupported effect closes the entire partial stream and exposes error41
on the music API, rather than silently completing. Win32 LastError is preserved;
BASS errors remain per real thread, with shared process music ownership.

The new private player retains the module plus deterministic render frontier,
not full-song PCM. Pulls are at most 2,048 frames, with 4,096 frames queued ahead;
consumed chunks are retired (a partially consumed chunk can remain). Output uses
the established mixer amplitude convention times16384, truncating/clamping only
at the signed16 output boundary. Pause freezes stream consumption and rendering;
resume continues, restart/Stop reset transport and the deterministic RNG. B03
is processed by the sequencer, never replaced with a from-zero loop. MusicFree,
BASS_Free and instance stop close owned voices, dispose renderer state and clear
owned input references; stale handles fail. No new timers or guest callbacks
are introduced. Snapshots save plain inputs/frontiers and the existing queued
audio graph, then lazily reconstruct renderer state by replaying/discarding
bounded chunks. Reconstruction cost grows with elapsed frames, but PCM storage
does not. Snapshot capture is read-only, including before any music exists;
no refusal was added. The renderer's finite repeat ceiling is100; reaching a
looping renderer ceiling fails explicitly with resource error1, not a fake
restart or silent completion.

Public compiled-x86 authored fixtures check checked LoadPE entry, literal
nonzero PCM/envelope/hard pan, file ranges, real TIDs1..16, shared/non-affine
input authority, process isolation, end/drain, all transport operations, random
pan restart seed/state, unsupported late effects and flags, exact-once instance
voice closure, input release and stale-source callbacks. Fake AudioContext
checks exercise real buffer decode/scheduling/drain, suspended bounded queues,
and live-graph snapshot continuation. The nine affected lifecycle handlers
reverted **verbatim** to Git608b45acb fail the same first owned-HMUSIC assertion;
linking scaffolding/new IsActive remains in that test module. Six meaningful
fault controls fail for zero PCM, resume reset, unfrozen pause, retained input,
ignored global pause and duplicate handles. The preexisting IT/native-reference
controls and six BASS/PCM/Stop/release/LoadPE protections remain; only the
obsolete unconditional music refusal assertion is narrowed to malformed input,
with supported positive coverage in the new test.

Both original tracks pass a whole traversal and repeat through public BASS
file load/play. Chunk PCM is compared against a separate standalone renderer;
selected complete transport/voice/cursor/RNG states also agree. This is a bridge
oracle, **not an independent native PCM oracle**. Intro submits6,777,856 frames
in3,842 chunks with375 cursor/state comparisons; in-game submits10,842,112 in6,146
chunks with1,276 comparisons. Maximum queued PCM is16,384 bytes. Intro repeats at
order0; in-game repeats at **order3 row0 tick0**, honoring B03. Stop and free pass
for both. Prior pinned-libxmp pan/lifetime/cursor evidence remains applicable
to the unchanged renderer; Q16 sample reads, double cursors, nearest-only/no-ramp
mixing, numeric limits and three loop-edge differences remain disclosed policy.
There is no full-original PCM/reference, Windows or audible-quality parity claim.

**One default-browser original menu run failed the music acceptance check.**
The immutable official installer was data-extracted to a temporary served VFS
manifest/asset overlay; the registered app/default renderer, worker and memory
settings were retained. A normal “Maybe Later” click dismissed the promotion
and reached the initial Pocket Tanks menu, without Start or gameplay. Sample
AudioContext sources scheduled/drained, but **zero music stream writes** were
observed. Static inspection solely to learn the guest's emulator API needs
identifies its MusicLoad call at0x48d7a6 via0x4a7388/IAT0x4cc000: file mode,
offset0, length0, flags **0x204**, frequency0. The official
[BASS MusicLoad documentation](https://www.un4seen.com/doc/bass/BASS_MusicLoad.html)
defines RAMP as normal ramping; bit0x200 is not implemented by this no-ramp
renderer. Public calls using0x204 with each original independently confirm
0/error20, preserved LastError and no owned handle/voice/PCM. Dropping that flag
would falsely claim support, so it remains rejected. Original-game music is
therefore **NOT functional**, despite supported-mode IT streaming being real.
No original retry was made. Browser exit0, both output EOFs, normal emulator
stop with memoryReleased=true, empty voices, server/profile cleanup and native
leaked=false are retained; the music assertion itself remains RED. No audible
quality claim is made from these observations.

Evidence/recovery scripts, exact source patches, input/module identities,
control failures, build and focused logs are in ignored
`scratch/runs/pocket-tanks-bass-it-streaming-integration-20261212T4320/`.
Original installed files were not changed; generated state stayed in temporary
VFS memory. No Wine, Python, workers, capture/WARP/perf or public deployment.
Boat box ID/state/expiry/create/delete/stop receipt are all null. Publication
and bounded CI observations are recorded separately; queued CI is unverified.

## 2026-12-12: actual LOOP+RAMP menu music (4344)

The original menu's concrete `BASS_MusicLoad(...,0x204,...)` blocker is fixed.
The supported mask is now LOOP (4) plus normal RAMP (0x200), with either bit
optional. Sensitive RAMPS (0x400), interpolation and other unimplemented flags
still fail with error20; the WAT mask and private player both enforce this.
This supersedes the 4320 unsupported0x204 result, whose single browser failure
remains valid historical evidence.

The mixer implements **compatible smoothing**, not just flag acceptance:
`N = round(sampleRate/1000)` output frames (8..192) linearly interpolate each
voice's left/right gain from its current value to its new target. Starts ramp
from zero. Volume, pan, surround and resolved volume-envelope changes retarget
from the gain actually reached, without restarting an unchanged target every
tick. Note cuts, NNA retirement and physical sample ends discharge the last
stereo contribution to zero over N frames. A fixed stereo Float64 ring sums
retired tails independently of voice-slot reuse. No retired-voice list grows;
per-voice state and at most384 tail numbers suffice. Tails continue across
render chunks and ordinary loop/repeat boundaries. Finite song end drains one
N-frame tail without advancing the sequencer; explicit transport Stop/restart,
free and instance shutdown discard DSP history with their existing queue
lifecycle. Pause freezes it. No tempo, cursor stepping, RNG seed/draw, sample
interpolation, decoder or effect processing changed. No-ramp PCM arithmetic
and its literal/reference/fault-control tests remain exact.

The official [BASS MusicLoad documentation](https://www.un4seen.com/doc/bass/BASS_MusicLoad.html)
describes volume/pan smoothing but specifies no duration. The original shipped
DLL reports2.4.2 (1999–2008); the official downloaded BASS2.4-family header
confirms RAMP0x200, RAMPS0x400 and LOOP4 plus the matching QWORD-offset ABI.
That available header is the later2025 revision, **not an exact archived2008
header**. Pinned libxmp5c63's actual
[mixer](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/mixer.c)
and [gain kernels](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/mix_all.c)
provide independent signal references: an observational C driver calls the
unmodified compiled stereo linear kernel on authored constant signed8 PCM,
with explicit eight-frame gains/deltas, and its nearest kernel as an unramped
control. Normalized vectors equal our literal start and pan/volume vectors.
This isolates gain smoothing from interpolation. Libxmp itself uses a
fraction of tick length and quadratic anticlick tails; our fixed1ms linear
policy intentionally differs. Exact proprietary BASS timing, original Windows
PCM and audible quality remain unknown. No Wine or Windows-parity inference
is involved; an exact parity claim would need the owner's real Windows VM.

The new authored test covers literal start/change/retarget/cut/end signals,
overlapping old/new voices, chunk partitions, NNA0..3, finite end, reset,
frontier reconstruction inside gain ramps and pending tails, and unchanged
event/voice/RNG transport. Checked public compiled x86 covers0x204 memory/file
loads, real TIDs1..16, shared adjacent allocations and non-affine memory and
filename boundaries, positive submitted PCM, pause/restart/free and failclosed
higher flags. Live AudioContext-graph fixtures additionally verify decoded
ramp PCM, bounded suspended queues, snapshot continuation, stale source callbacks
and exact-once instance closure. Snapshots retain the ramp boolean with the
existing serialized input/frontier/queued graph; deterministic bounded-chunk
reconstruction recreates gain history and pending tails. No snapshot schema,
refusal, host callback or host-audio changes were needed.

Baseline public loads of both immutable original tracks in memory/file mode
return0/error20 and no record/PCM. Exact source reversion repeats that failure.
Candidate public0x204 loads/play complete full traversals and repeat for both;
LOOP-only controls do likewise, in both memory and file modes. Paired standalone
renderer comparisons check PCM and selected cursor/voice/RNG frontiers (a bridge
oracle, **not independent original native PCM**). Queue maximum remains16,384B;
intro repeats at order0 and in-game B03 at order3. Ramp/no-ramp PCM hashes differ
for each track, while memory/file hashes agree. Seven causal fault controls
reject ignored flags, instant gains, missing start ramp, missing release tails,
wrong pan, cleared chunk history and lost reconstruction history. Existing IT
and reference suites, prior bridge tests, snapshot guards and LoadPE caller gate
pass. Harness mistakes encountered during construction are retained separately
and are not counted as causal baseline failures.

**One fresh original default-browser run passed at the actual initial menu.**
After a directly viewed ordinary “Maybe Later” click, the unmodified game's
actual host load used flags516/frequency44100 and returned B3 handle3003121665;
its play returned1. The owned music record was running with loop/ramp true,
error0 and frame51712. Its stream submitted206,848B in96 changing nonzero chunks
(96 distinct hashes), scheduled96 music AudioContext sources and observed88
music source ends. Separate sample effects accounted for the other four source
starts/ends. This proves actual music-stream activity and drainage, not merely
sample effects or a fake handle. The menu screenshot shows Start/Quit; neither
was activated. Normal emulator Stop released memory, left zero voices and no
runtime errors; browser/native exit0, both browser pipe EOFs, profile/server
closure and native leaked=false are recorded. Separate nested render retirement
ACK detail was not captured. No match, gameplay, retry, full-native PCM capture,
audible-quality or performance claim follows.

Evidence is ignored `scratch/runs/pocket-tanks-bass-it-ramping-fix-20261212T4344/`.
Original input hashes are unchanged; generated manifest/state stayed in the
owned served overlay/VFS. Source recovery is Git plus narrow owned patches;
reference sources and extracted browser media have reproducible recovery recipes.
No workers, Python, Wine, capture/WARP/perf or public deployment. Boat box
ID/state/expiry/create/delete/stop receipt are all null. Publication identity and
bounded CI observations are recorded separately; queued CI is unverified.

## 2026-12-12: menu-to-arena first-aim attempt stopped during loading (4360)

**The actual menu-to-arena music transition and first aiming response remain
unproved.** The one authorized fresh default-browser invocation was closed by
an erroneous run-only controller readiness predicate before the original
finished initializing. Its first sample, after a 500ms controller wait, showed
`running=false`, a live main-worker endpoint, 512MiB memory, no stopped flag,
and status `Loading data files 40/141`. Requiring `running=true` immediately
misclassified this asset-loading state as a lost primary lease. This is a
harness error, not evidence of an emulator API, BASS, renderer or input bug.
No input command, promotion dismissal, Start, mode/player selection, weapon
selection, aim, shot or CPU turn occurred. There is no screenshot: the controller
failed before the first requested view. No second original was launched.

Read-only checks matched every original payload pin from 4344 and both exact
4120 music hashes. The unchanged official installer was data-extracted into
this run's served overlay; no installer/EULA was executed and no original,
registered candidate, configuration or saved game was modified. Generated
manifest and browser profile were run-only. Registered audio/render/thread,
memory, clock and CPU settings were retained. All 158 compiler input hashes
matched the previously tested ramp build; the server recorded the actual
`wine-assembly.wasm` response as
`6c42311675ec65be3271647fa7dff9df836a9e2cf77ae2be94903687ae11dafb`.
There are 187 server response pins, not proof of complete application consumption;
loading was interrupted. Active GPU/context/software-fallback identity was not
collected and remains unknown. No quality, FPS or performance claim follows.

Before launch, authored checks passed balanced short-click/release-on-error,
capture/closed-endpoint checks, and forwarding-observer return/argument/PCM
identity and music attribution. They missed the startup readiness error.
After closure, an offline state-contract check reproduces the exact executed
predicate's RED rejection of the retained loading sample. A candidate guard
waits for first readiness, then closes terminally on actual stopped state,
cancellation, deadline, controller failure or lost running/memory/endpoint;
all checks are GREEN, and exact predicate reversion is RED again. This is only
an offline harness diagnostic. No production source, tracked test, BASS flags,
audio backend or game behavior was changed, and it does not authorize or prove
a retry. The prior 34 IT suites, ramp/no-ramp PCM controls and three snapshot
guards were not modified or rerun for this notes-only outcome.

Normal emulator Stop reported `memoryReleased=true`, no pinned memory and zero
voices. Separate guest/render retirement acknowledgments were not captured.
Browser exit0 and both pipe EOFs, controller/native exit1 from the owned
assertion, native `leaked=false`, no incoming signal/deadline/disk cancellation,
and profile/server cleanup are retained. Collector-consumption completeness and
nested retirement details remain unknown; no closed endpoint was reused.
The 4320 failed menu and 4344 successful actual menu music evidence stand;
neither this run nor their standalone traversal/repeat comparisons establish
the game's menu-HMUSIC free/new in-game play or an aiming response.

Evidence: ignored
`scratch/runs/pocket-tanks-browser-first-aim-music-transition-20261212T4360/`.
Source recovery is published Git plus the recorded narrow diff; original media
has the retained installer/extraction recipe and hashes. No workers, Python,
Wine, capture/WARP/perf, deployment or Boat box. Box ID/state/expiry/create/
delete/stop receipt are all null. This notes-only publication has no new CI
qualification; queued prior CI remains unverified.

## 2026-12-12: corrected readiness, separate console-adapter failure (4368)

**The menu-to-arena music transition and first aiming response remain unproved.**
One newly authorized original default-browser invocation was made after offline
verification of a run-only readiness correction. It closed during initialization,
before any game input, because this worker introduced a separate overly broad
console-error adapter. No emulator core defect or core fix was established, and
no second original was launched in this scope.

The executed loop imports `controller.cjs:readiness`, with explicit `wait`,
`loading`, `init`, `running`, `failed` and `closed` states. Before first readiness,
pending loading and initialization can retain `running=false`; input admission
requires running, memory, the original endpoint identity, exactly one host and
completed shell launch. Failure, cancellation, stopped/closed endpoints, deadline,
runtime trap and post-readiness identity loss are terminal. The existing 840s
controller bound is capped by an absolute launch deadline, with the existing
900s native bound and finite cleanup. No budget or global watchdog was changed.

Prelaunch checks exercise the exact imported readiness/input/capture helper and
the production `lib/launch-progress.js:createLaunchController`. Authored slow
loading through initialization to running succeeds; fail/cancel/dismiss, error,
closure, deadline and lost identity remain terminal. The retained 4360 loading
sample stays non-ready without failing, while the exact former predicate and
its reversion reject it. A separately supervised authored Chrome page verifies
zero events while loading, trusted balanced down/up after readiness, release
on cancellation, real capture and closed-page refusal. The actual forwarding
observer passes argument/return/PCM identity and separate music attribution
checks. Production launch-progress (29 cases) and LoadPE caller checks pass.
The additional existing on-disk shell launch-failure fixture fails overlay
detach and exact-once exit assertions against unchanged published shell source.
That fixture itself is untracked, so this is not a tracked-test regression
claim. Its failure is retained, not waived or repaired here. The passing
prelaunch checks missed the new console-to-failure adapter.

That adapter sets `failed=true` for **every** `console.error`. The first retained
console entry is `Failed to load resource: the server responded with a status
of 404 (Not Found)`, before the shell's startup log. Two more generic 404 entries
occur later. At the first readiness sample the original is still pending,
phase `downloading`, status `Loading PE...`, `running=false`, with 512MiB memory,
one host, endpoint1, no runtime error/trap and no inputs. The external failure
flag makes the corrected helper terminal. A post-close offline VM test extracts
the **exact executed callback** from `browser.cjs` and feeds the actual retained
message: it produces the same failure. Diagnostic removal of that adapter
leaves this sample loading/non-ready; exact callback reversion fails again.
This is causal harness evidence, not a validated replacement error policy or
an original retry. Failed-request URLs were not retained, so their required
versus optional asset origin and any subsequent loader outcome remain unknown.
There were no recorded JavaScript page exceptions. No error was ignored to
continue the game, no readiness was forced, and no closed endpoint was reused.

All immutable original payload pins and the exact 4120 music hashes are unchanged.
Data extraction into the owned served overlay executed no installer or terms
acceptance; configurations, saves, manifest and browser profile were fresh and
run-only. Registered audio/render/thread, clock, CPU and memory settings were
retained. Before launch, HTTP body checks match 362 files and all158 canonical
compiler inputs. The original server hashes actual response bytes, retaining
137 successful response pins and its unique module:
`f959b398f85cdaa01fe5ce84bb5bf5b288838846bcb98c40608b5c8d5714ccc5`.
The shared module includes CompressedSize4356's separately owned source, later
published as `7e59bcf30`; it differs from 4344's historical menu module.
Response pins do not prove complete application consumption. No actual game
GPU/software-fallback identity was captured before closure; it remains unknown.

There was no promotion dismissal, Start, mode/player/weapon choice, arena, aim,
shot or CPU turn. No menu music, in-game stream ownership transition, music PCM
drain or gameplay screenshot was observed. Normal emulator Stop reports
`memoryReleased=true`, no pinned memory and zero voices. Browser exit0 and both
pipe EOFs, controller/native exit1 from the owned assertion, native
`leaked=false`, no incoming signal/deadline/disk termination and profile/server
closure are retained. Separate nested guest/render retirement acknowledgments
and complete collector consumption remain unknown. No quality, Windows-parity,
FPS or performance claim follows. The prior 34 IT suites, ramp/no-ramp PCM and
three snapshot guards are unchanged and were not rerun for this notes-only
outcome; no new CI qualification is claimed.

Evidence and reproducible recovery recipes are in ignored
`scratch/runs/pocket-tanks-browser-corrected-readiness-first-aim-20261212T4368/`.
No workers, Python, Wine, capture/WARP/perf, deployment or Boat box were used.
Box ID/state/expiry/create/delete/stop receipt are all null.

## 2026-12-12: corrected console adapter, local arena and first aim (4380)

**One fresh original default-browser run reached a two-human local arena,
changed the angle from 60° to 61° once, and stopped before firing.** This closes
the narrow menu-to-arena music-transition and first-aim gap left by 4360/4368.
Neither historical failure was a game/API defect. No production emulator source
or tracked test was changed in this task.

The run-only driver retains 4344's browser launch/capture/lifecycle base, through
4368's command-loop and per-HMUSIC observation additions. The executed driver
imports one tested adapter and readiness helper. A pending valid initialization
can have `running=false`; input waits for the completed shell launch, one host,
memory and the original live endpoint. Console errors are collected with their
locations; a generic network 404 does not set launch failure. Production failed
launch state and the explicit `[launchApp] failed:` fallback, page/Worker
exceptions, page crash, stopped/closed identity, deadline, cancellation and
collector-write errors remain terminal. No global catchall or readiness override
was introduced. Installing the collector twice is rejected.

Before the original launch, offline integration checks exercised that exact
imported adapter and guard: benign prelaunch404 → Loading PE → running succeeds;
genuine PE/production failure, Worker/page exception, trap, crash, closure,
deadline, SIGTERM cancellation and collector failure cannot advance to readiness.
Historical 4360/4368 rejection controls remain RED. A separately supervised
Chrome authored page proved zero input while loading, trusted balanced click,
release after an authored cancellation, capture/closed-page refusal, and actual
Worker exception delivery through the single Puppeteer `pageerror` listener.
The forwarding music observer preserves arguments, return values, PCM identity
and records. Production launch-progress's29 cases, LoadPE caller gate and HTTP
body/source checks pass. These are run-owned checks, not newly published tests.

The original route used visible **Maybe Later**, **Start**, **2 PLAYER**, and
both default player setup **Continue** buttons. The shipped readme explicitly
identifies this mode as two humans. Mandatory weapon selection picked Dirtball,
then used the visible **Random** button; the same readme documents that button
as completing weapon selection for both players. It does not enable CPU play.
No options, terms, imported save or guest state were changed. Two neutral arena
views retain Player1's turn, `1st Volley`, both tanks and terrain. Terrain/tank
pixels are identical; the blinking turn marker/HUD has204 changing pixels.
One60ms balanced click on the visible Angle left-arrow at browser(377,617)
changes the HUD60°→61° and19 barrel-region pixels. The released/persistent
angle crop is identical, and the renderer reports buttons0 and no held keys.
The actual guest input trace contains eight mouse downs and eight ups for the
whole route. The document-level forwarding input collector sees downs only
because the renderer captures releases earlier; it is not claimed complete.
No Fire, keyboard input, shot, CPU turn, second aim or later match progress
occurred. Stop followed the two bounded released-aim captures.

Actual menu music loaded181840 bytes with flags516/rate44100 into
HMUSIC3003121665. At the transition, its Stop and Free each return1; the owned
voice closes once and the Free observation has zero music records. Only then
does the original load278738 bytes of the pinned `music/ingame.it`, again with
flags516/rate44100, into new HMUSIC3003121666 and Play returns1. The arena has
only that running loop/ramp record, error0. At the final pre-Stop sample it has
submitted1,959,936 bytes in944 writes, with256 distinct retained chunk hashes,
1,858,200 nonzero PCM bytes,944 music-source starts and942 music-source ends.
The menu write count stays5796 across the neutral and aim samples. Music
attribution joins the HMUSIC record's voice to the actual stream and source;
these are distinct from sample-effect sources. This proves real game Stop/free/
new-play and changing in-game music drainage, without double music in the
observed transition. It does not establish audible quality or proprietary timing.

All141 original payload pins and the exact4120 music hashes are unchanged.
The official pinned installer was data-extracted into the owned served overlay;
no installer or terms acceptance ran. Manifest, configuration, saves and profile
were fresh run-only state. Registered audio/render/thread, clock, CPU and memory
settings were retained. Preflight checks matched362 HTTP bodies and158 canonical
compiler inputs;277 successful actual response pins were retained. The actual
module is `f959b398f85cdaa01fe5ce84bb5bf5b288838846bcb98c40608b5c8d5714ccc5`.
Every comparable served body matches preflight. The run used BrowserLaunch4372's
then-current shell candidate (`3b14c32d…`), which differs from its subsequently
published8fb3abc shell (`b34ec49d…`). Gitf3b9ce857 plus the retained narrow
`compiler-diff.patch` reconstructs the tested shell byte-for-byte; the recovery
check proves the hash. Among114 tracked delivered-source checks, only that
shell differs. This is not runtime acceptance of the later published shell.
The module and original payload response pins remain exact. No foreign source
was edited or adopted.

The UI requested WebGL; a fresh context probe in the actual page returned no
context. Active GPU and software-fallback identity therefore remain unknown,
and no GPU, FPS or performance claim is made. Normal Stop reports memory
released, no pinned memory and zero voices. Browser/native exits are0, browser
stdout/stderr both reach EOF, profiles/server close, and both native scopes
report `leaked=false` with all45 recorded PIDs absent. No incoming cancellation,
deadline or disk trigger occurred. Nested guest/render retirement ACK details
and independent complete collector coverage remain unknown. The collector
records the expected page closure during final browser cleanup, zero page/Worker
exceptions/crashes and no collector errors. The three404 URLs are now retained:
`build-info.js`, `stdole32.tlb`, and its `.part000` fallback; the production
launch completed successfully. Request-abort diagnostics are retained as well.

Evidence and recovery are ignored
`scratch/runs/pocket-tanks-browser-corrected-console-first-aim-20261212T4380/`.
The prior34 IT suites, ramp/no-ramp PCM controls and three snapshot guards are
unchanged and were not rerun for this notes-only outcome; no full build or new
CI qualification is claimed. Post-close evidence-check construction mistakes
(reserved JS name, too-broad animated-screen equality and a Git output-buffer
limit) are recorded separately and caused no original retry. No workers,
Python, Wine, capture/WARP/perf, deployment or Boat box were used. Boat box
ID/state/expiry/create/delete/stop receipt are all null.

## 2026-12-14: first two-human shot stopped before launch (5460)

**UNKNOWN: no original launch or shot.** Read-only preflight found none of the
141 pinned payloads at the registered installed root or the 4344/4360/4368/4380
prepared extraction roots. All corresponding manifests, the shipped readme,
and both exact4120 extracted music paths are absent. The installer hash matches,
but this task allowed only existing extracted originals, so no extraction or
download was attempted. Native Fire/weapon instructions could not be read;
no blind input or emulator fault is claimed. The 4380 first aim remains earned;
the requested Player1 projectile/impact/settlement remains unearned.

See [the focused5460 note](pocket-tanks-browser-first-human-shot-5460-20261214.md)
and ignored `scratch/runs/pocket-tanks-browser-first-human-shot-20261214T5460/`.
No runtime source/module/served pins were qualified, no browser/Worker/VFS was
created, and no build, music/perf retest, retry, second scope or broader match
action ran. Frozen/foreign WIP and parked routes remain untouched. Boat box
ID/state/expiry/create/delete/stop receipt are all null.

## 2026-12-14: authorized fixture recovery, unresolved offer (5464)

**Recovery PASS; first two-human shot UNKNOWN/unearned.** Data-only extraction
from the unchanged pinned installer into a new run-owned overlay recovered the
exact 141-payload pathname/byte/SHA set, shipped readme, exact 4380 manifest and
both exact 4120 music identities before launch; all matched again after closure.
One fresh default browser scope used ordinary Read Me close, native wheel,
uncovered icon and the maintained launcher helper once. The Deluxe offer
appeared; one balanced trusted Maybe Later click reached the guest input queue,
but the final screen remained the offer. No Start, two-player setup, arena,
weapon selection, aim or Fire was observed; no retry or causal emulator fix.
Native/Chrome/actual outer/tool/lock exits were 0, both browser and outer pipes
reached EOF, Stop released memory, server/profile closed and 149 recorded PIDs
were absent. Qualified published Git/module and final notes identity are distinct.
See [the focused 5464 note](pocket-tanks-recovery-first-human-shot-5464-20261214.md)
and ignored `scratch/runs/pocket-tanks-recovery-first-human-shot-20261214T5464/`.

## 2026-12-14: bounded Maybe Later input diagnosis (5472)

**UNKNOWN; no causal emulator repair.** One stable visible-button click maps
browser (743,666) to native (634,523); renderer routing and host-dequeued down/up
retain those same native coordinates. Nearby GetMessage/DispatchMessage entries
do not establish returned MSG contents or guest button-handler acceptance. The
fixed owner-Worker trace overflowed before input; it was not rearmed or retried.
The offer remained, with no Start input or gameplay. Exact recovered 141 payloads,
4380 manifest, readme and 4120 songs matched before/after; 551 served pins matched.
Chrome/native/lock exits and memory release passed, but actual tool exit143 and
missing outer observer close/EOF leave full custody UNKNOWN and the route parked.
See [the focused 5472 note](pocket-tanks-maybe-later-input-cause-5472-20261214.md)
and ignored `scratch/runs/pocket-tanks-maybe-later-input-cause-20261214T5472/`.

## 2026-12-19: first real local two-human shot and normal quit (9088)

Original v1.6 shareware now has a demonstrated CLI route: 2 PLAYERS, both human
Continue screens, ordinary Random weapons, Player 1 Firecracker projectile and
terrain blasts, settled Player 2 turn, then Escape/Yes and title Quit/exit-offer
Maybe Later to guest/native exit 0. No production repair was needed. Same-plan
maintained snapshot verification of fixed branch-clock work 1824..2250 passed
full memory/all globals/all host parts/crossings and exact final PNG. See the
[dated gameplay note](pocket-tanks-first-shot-9088-20261219.md) and its perf recipe
for evidence and the separately stated recording/readiness limits. The initial
pre-shot SIGTERM scope remains an honest failed scope; it was not recontacted.
