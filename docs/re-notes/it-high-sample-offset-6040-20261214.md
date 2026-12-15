# IT SAx high sample offset, 6040 (2026-12-14)

SA0..SAF now compose with Oxx/O00 through the existing ordinary-note cursor,
PCM renderer and checked-PE public BASS path. This is Windows98 emulator audio
compatibility with authored modules. No original games, Pocket Tanks, listening,
browser, Wine, Windows, CI or performance run; no proprietary BASS or historical
whole-player PCM parity claim.

## References and policy

Before production edits, nine raw reference/license files were downloaded and
verified by SHA256 and length. Exact URLs, hashes and verification time are in
scratch/runs/it-high-sample-offset-20261214T6040/references.json. Complete BSD3
and MIT notices accompany the retained source. Production is independently
implemented; no reference library is a playback dependency.

- Jeffrey Lim's [ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT)
  specifies O in decoded samples, not bytes (16-bit samples have twice the
  byte displacement), and the Old Effects endpoint distinction. It does not
  fully specify SA. Raw wiki57898B, SHA256
  ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289.
- BSD3 [it2play effects at 4ff2781db8e782a47625f676ab5df62e39367278](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_m_eff.c)
  resolves SA: InitCommandS(A) assigns the literal nibble to HighSmpOffs,
  including zero, then calls InitNoCommand. It does not set SamplingPosition.
  InitCommandO remembers/recalls its independent low byte, calls InitNoCommand,
  then combines ((high<<8)|low)<<8 in sample frames. Source40272B, SHA256
  343ecd0921a1ef30415af811dcd8efc7f61efc0b594903ea25ddfa4911aa5f1f.
  [it_music.c](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c)
  clears host channels on play, and GetLoopInformation selects sustain before
  normal loop before physical length. Source57990B, SHA256
  b69602a608edf0c9124aa19559b31b6e55bf7c2531c29dadbb672d7a1504e273.
  LICENSE1556B, SHA256
  b40a9de721a773d5ec4673da310e44d6d3ca3ca7941ebe6ab6f185d3c5f9ba3b.
- MIT [libxmp effects at 5c63c2f7809dc6f17342df738a3dde5ca65221c9](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/effects.c)
  assigns the high bits with fxp<<16 independently of low-byte O memory.
  Source28534B, SHA256
  232b96cca9f830ba73cfeb64709c1738ec7ca69e6d21dffd558d419126abdb06.
  Its loader maps SA to FX_HIOFFSET. read_event_it preserves high bits across
  rows, clears low bits before processing, and requires OFFSET to seek the
  new note; SA alone does not set OFFSET. read_event43416B, SHA256
  f0ea35e492a33fc415a737ee7e6a0bea28735e0efc1f4fc68f94fe6c240c184c.
  Its physical-length offset check is not substituted for the primary active
  endpoint policy already established by6032.

The coherent policy is primary it2play SA/O arithmetic plus the existing6032
ordinary-trigger gating and emulator lifecycle/rounding:

| Row | High memory | Low memory | Cursor action |
| --- | --- | --- | --- |
| SAx without note | Literal x | Retained | None |
| SAx with ordinary note | Literal x | Retained | New note starts at zero |
| SA0 | Clear to zero | Retained | Same note rules as other SA |
| New note O01..FF | Retained | Remember explicit byte | Apply combined offset |
| New note O00 | Retained | Recall byte, initially zero | Apply combined offset |
| Note-less Oxx/O00 | Retained | Remember/recall byte | None |
| Ordinary note without O | Retained | Retained | New note starts at zero |

Each host channel owns both memories. Neither instrument/sample changes nor
other S commands clear them. Reset and stop/restart clear them; repeat keeps
them; saved-frontier reconstruction deterministically replays them. SA is not
reapplied per tick or per PCM pull. Suppressed cells do not write memory.
Unmapped notes preserve the old voice and still remember SA/O. Special notes
without an instrument retain their supported cut/off/fade action and remember
SA, without seeking an old cursor. An ordinary SA note follows existing
instrument defaults, keyboard mapping, NNA, RV/PPS/RP and envelope ordering;
its later O trigger resolves its own incoming sample and endpoint.

S00 remains explicitly UNSUPPORTED. Primary S00 recalls a separate whole-S
command byte; supporting literal SA does not require making that unimplemented
cross-S recall observable. No guessed S00, Q retrigger, instrument-only or
special-note+instrument semantics are added. SA+volume-column G also refuses
before row allocation/memory/RNG; O+G and all prior G/L/PPS/RV/DCT boundaries
remain. No blanket relaxation of S or effect validation occurs. As before,
the decoder canonicalizes one command per channel/row; packed duplicate-marker
ordering is not newly qualified. SA and O compose across rows on one channel.

Offset=high*65536+low*256, maximum0xFFF00 (1048320). At/beyond the incoming
unreleased sustain/normal/physical endpoint, Old Effects selects end-1;
otherwise the new trigger remains at zero. No modulo wrapping of the request.
The starting fraction is zero. Existing nearest reads, non-dyadic C5 step,
loop normalization/direction, sustain release and physical-end reconciliation
are unchanged. Departing and older NNA voices keep their cursor, direction,
starting metadata and identity. Ordinary G on a later row retains its existing
cursor under its established restrictions.

Only lib/it-voice-effects.js needs production changes: lazy high memory,
exact SA validation and O composition. Voice state already selects the new
sample/endpoint and attaches start metadata; renderer already supplies it only
to startVoice. Mixer, decoder, sequencer and BASS code need no changes for SA.
The supported sample format for this task is signed8 mono compressed IT214,
including the existing compatible-header subset. 16-bit/stereo still refuse.
Concurrent6044 owns uncompressed decoder work; that independent change is
recorded in shared diffs and is not claimed as this task's implementation.
No new clock, generator, draw, second advance, snapshot codec or framework.
SA-absent PCM and complete state remain exact, including all three RNGs.

## Validation and recovery

Use Node24.18.1 and node test/test-it-high-sample-offset-6040.cjs. Exported
moduleBytes()/wave() regenerate the authored IT214 modules and nonperiodic long
samples. Distinct signed markers in all16 high segments prove actual PCM
starts; source audio and retained-run inputs are not used by tracked tests.
Evidence is scratch/runs/it-high-sample-offset-20261214T6040/.

- 41472 compiled primary vectors use unmodified InitCommandO and the exact
  InitCommandS(A) case, with storage/InitNoCommand fresh/retained/no-note stubs.
  They cover all16 SA values, four prior O bytes, O00/O01/OFF, nine endpoints,
  eight flags and three note/cursor gates. This is isolated source arithmetic
  and memory, not a native full-player PCM oracle.
- 1769472 independent BigInt vectors cover all256 prior O bytes, all16 high
  values, those three O operands, nine endpoints, two channels and eight flags;
  every high value also clears via SA0 and resets to zero. Endpoints include
  65535/65536/65537,1048575/1048576 and the4194304 sample-frame ceiling.
- Literal first PCM, integer start/fraction, cursor/step, loop phase/direction,
  sustain/normal/physical-end precedence and Old Effects are checked before
  aggregate PCM. Channel isolation, high/low independence, SA with/no note,
  SA0, defaults/maps/new sample, silent/special/unmapped/suppressed cells,
  validation atomicity, invalid operands, decoder cap/formats and all NNAs
  exercise actual state and renderer paths.
- ONE vs uneven chunks including zero, reset, stop/restart, explicit repeat
  memory retention and live-NNA frontier reconstruction agree. A separate
  live-frontier OFF comparison verifies no extra RNG draws. CommonJS and VM
  UMD both pass; VM execution is not a browser run.
- Fourteen meaningful production mutants must be RED: units, high bits,
  zero-reuse, channel memory, O recall, high clearing on O, equality/end and
  Old Effects, active loop bound, SA note ordering, missing transport, double
  cursor addition, metadata copied to old NNA and SA+G admission.
- Exact whole-owned implementation reversion to3b19eccc58e9 makes the SAME
  saved IT UNSUPPORTED and semantic RED; exact source SHA and PCM restore.
  192 actual6032 SA-absent cases preserve complete state/events/PCM/all RNGs,
  with O/O00, flags, NNAs, ramps, gains, PPS/RV/RP and sample vibrato.
- The6032 fixture migration changes only stale SA-negative cells to genuine
  S00/S92/SA+G negatives. Positive SA coverage lives in6040. Other older
  unsupported families retain their existing negative tests. Its G mutant
  anchor is also migrated exactly to the new O-or-SA validation expression;
  the original O+G negative remains effective.
- All23 prior IT suites,6040 and concurrent6044, mixer/stream/worklet, BASS
  ramp DSP/renderer and check-load-pe-callers pass. Existing public BASS
  music/ramp/periodic/random/DCT/PPS/RV/pan/P/M/N/V/W/O regressions pass.
  New checked-PE x86 BASS calls submit the same PCM as the renderer path,
  differ from OFF/high-disabled/O00 controls, and cover SA/O memory, normal/
  sustain/bidirectional loops, live-NNA snapshot/reconstruction, restart and
  stop/free lifetime. A separate finite case checks the literal public PCM
  sample at frame160, physical end at161, C00 order end, consumed queue drain
  and restart. The two public scopes each acquire/release two free slots.
- Node24 PATH flock /tmp/wine-build.lock bash tools/build.sh passes, retaining
  the actual module SHA/length, compiler facts and shared build/host diffs.
  This is a shared-tree result, not a clean-module/CI/Windows/browser result.
  The23 retained Win98 oracles are unchanged.

Native commands use maintained native-owned-command/supervise, fixed runtime
and cleanup bounds, exclusive fresh outputs, actual outer exit/both EOF and
tracked PID retirement. Public BASS admission requires disk/RAM headroom and
any two free slots acquired all-or-none with nonblocking flock; pure JS uses
no emulator slots. No Workers are created. Initial authoring failures and the
misanchored mutant are retained; failed scopes are closed, never reused.
Git plus owned patches recover source; reference/license bytes, input, tested
module, build facts, shared diffs, bounded gzip and SHA/length manifest preserve
evidence. result.json is last. No remote box: ID/state/expiry/create/delete/
stop receipt/watchdog are all null. Foreign files and frozen/parked/rejected
scopes, physical zzz1a/zzz2 and the named forbidden temporary file are untouched.
