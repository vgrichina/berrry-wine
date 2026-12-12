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
