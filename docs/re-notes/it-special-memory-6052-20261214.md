# IT S00 special-command memory, 6052 (2026-12-14)

S00 now recalls the last supported nonzero S byte on its host channel through
effects, decoded PCM and checked-PE public BASS. This is Windows98 emulator
audio compatibility using authored modules. No original games, Pocket Tanks,
listening, browser, Wine, Windows, CI or performance run; no proprietary BASS
or historical whole-player parity claim. Renderer, mixer and sample formats
are outside this implementation.

## References and contract

Before production edits all nine reference/license files from6040 were read
and reverified by SHA256 and length, then retained in
scratch/runs/it-special-memory-20261214T6052/references.json. Complete source
license notices are retained there and below; no reference player is a runtime
dependency. Sources:

- Jeffrey Lim [ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT),
  57898B, SHA256 ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289,
  describes the IT structures and effects, but does not settle every S-memory
  ordering detail. Historical documentation, attributed and not incorporated.
- BSD3 [it2play InitCommandS at4ff2781db8e782a47625f676ab5df62e39367278](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_m_eff.c),
  40272B, SHA256 343ecd0921a1ef30415af811dcd8efc7f61efc0b594903ea25ddfa4911aa5f1f,
  first substitutes EfxMem_S only for CmdVal==0, writes that entire byte back,
  then splits its subcommand and nibble. Initial zero dispatches InitNoCommand.
  S30/S80/S90/SA0 are literal writes; the S90 val==1 guard makes S90 ignored
  but still remembered. SA0 explicitly clears high offset. CommandS's later
  tick behavior is for cut/delay, which remain unsupported here.
- Its [it_music.c](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c),
  57990B, SHA256 b69602a608edf0c9124aa19559b31b6e55bf7c2531c29dadbb672d7a1504e273,
  clears host storage on play. PreInitCommand executes a muted channel's
  effect before flagging its slave muted. It can return early for an unmapped
  instrument key; the emulator retains its existing canonical unmapped-cell
  policy from6032/6040, rather than adding that source-specific early return.
- MIT [libxmp IT loader at5c63c2f7809dc6f17342df738a3dde5ca65221c9](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c),
  36650B, SHA256 fc46f030a2d1457db5afe0507a45462936e6931a4bb5ffafaa6bf921effff14a,
  corroborates the whole-byte and per-channel last_fxp[c] rule, but resolves
  it at pattern LOAD time before translation, including unsupported/ignored
  bytes. This emulator chooses playback-time primary recall. It never uses
  load-time history from an unvisited pattern as playback memory.

Only previously supported S30..32, S80..8F, ignored S90, S91, SA0..AF and the
existing SB/SE transport families participate. Initial S00 is a no-command
action with normal note handling. S01..0F, S33/random channel vibrato, S7,
S92..9F, cut/delay and every other unsupported family still refuse. An invalid
or unsupported row never commits effects memory. A hypothetical unsupported
remembered byte still goes through exact validation and refuses; recall does
not confer support. Transport's raw inventory does not remember unsupported
voice commands; effects mode refuses their original row before playback.

Memory is a private sparse Map keyed by host channel, created/reset with its
owner and populated only by applied supported nonzero S commands. No entry is
made for initial S00 or suppressed cells. The effects owner resolves a whole
row without mutation and returns resolved cells; the voice owner uses those
cells for validation and dispatch. Caller cells/bytes are never rewritten.
Literal S cells keep their existing meaning. O/P/N/W/H/G and volume memories
are independent. Memory is independent of instrument/sample changes and voice
identity. It is not copied into an NNA voice or mixed into high/low O memory.

Private memory is deliberately omitted from the existing inspection schema:
this keeps S00-absent complete state byte-exact, including literal S songs.
The pure instance validateCommands result exposes the resolved parameter for
tests/diagnostics without exposing a mutable Map. Public BASS snapshot/seek
already reconstructs private engines by replaying the saved frame frontier;
no raw-state serialization or new snapshot codec is introduced.

The sequencer previously rejected S00 before any effect owner could see it.
Its narrow change maintains a private transport mirror so recalled SB/SE run
at the right row boundary. It continues emitting original raw cells, and the
effects owner independently resolves those cells before allocation. No new
dependency, renderer change or split PCM clock is introduced. Numeric channel
order and one canonical cell/channel/row remain the policy; packed duplicate
marker history and proprietary players are not newly qualified.

An applied muted cell remembers and dispatches while its voice remains muted.
An unapplied cell does neither. Existing SE0 higher-channel suppression and
delayed row-cycle suppression remain: only applied initial row commands write
memory, never subsequent ticks or PCM pulls. S00 recalling S8/S91 applies after
normal defaults/PPS/RV/RP and volume pan, before envelopes, and changes only the
host/default and its foreground. Departing and older NNA voices keep their
captured pan/cursors. S00 recalling SA changes high memory only: a normal key
still starts at zero; a later O00 combines high and independent low memory.
S00 recalling S3 changes only the host waveform for later H playback.

Reset and stop/restart clear memory. Ordinary repeat retains it. Saved-frontier
seek deterministically reconstructs it, including live NNA state. There is no
extra RNG call, cursor update, allocation, tick or second application.

## Early validation and retained boundaries

Resolution happens before high-offset and lifecycle checks. Recalled SA with
volume G, instrument-only SA, special-note+instrument and existing prior or
proposed G/DCT/PPS/RV restrictions remain atomic UNSUPPORTED. The effects stage
validates every resolved command before its dispatch pass. The voice owner
also preflights every channel's existing lifecycle/selected-sample validation
before any lower channel changes instrument, detaches/allocates or draws RNG.
This closes a real early-validation gap exposed by recalled S8 plus a later
special-note/instrument, filtered sample or unsupported sample-vibrato cell.
One shared activeTone decision feeds preflight and dispatch, retaining the
existing logical-end G mutation check. The preflight is read-only and reuses
command validation; it does not change
accepted notes or bypass existing G rules. Budget yields still precede effect
validation/mutation. LIMIT/slot-exhaustion behavior is otherwise unchanged.

Six existing test files receive exact stale S00-negative migration only:
5984 pan,6008 channel volume,6020 global volume,6032 O,6040 SA, and the
sequencer test. Their S00 negatives now use genuine S33 or S02;
all S92/S7/Q/G/instrument negative coverage remains. The6040 SA+G cell additionally selects its existing neutral instrument2, so
its mutant cannot be masked by unrelated RV50 refusal after lifecycle
preflight. The new suite owns positive S00 tests. No unsupported S family is made a silent no-op.

## Validation and recovery

Use Node24.18.1 and node test/test-it-special-memory-6052.cjs. Its exported
moduleBytes(), plus6040's wave(), regenerate authored inputs from CC0 integer
data. Tracked tests never read retained runs. Evidence lives in
scratch/runs/it-special-memory-20261214T6052/.

- The exact unmodified InitCommandS prefix compiles in an isolated C harness;
  65536 previous/current byte vectors prove initial zero, whole-byte recall,
  subcommand/nibble extraction and zero-nibble literals. It is an isolated
  source arithmetic check, not a native full-player PCM oracle.
- 5292 independent supported-byte overwrite/channel vectors cover all voice
  families plus representative SB/SE, channels0/1/63, isolation, ignored S90,
  no-voice memory, suppressed cells, reset, immutable/frozen input, copied
  inspection and independent O/P/N/W/H/G memory. Unsupported source bytes and
  invalid parameters refuse without committing effects memory.
- Literal pan positions and stereo PCM cover all16 S8 recalls and S91;
  all16 SA nibbles exercise normal zero-start keys then independent O00 and
  literal high-segment PCM. SA0 clear, S30/S80/S90 literal zeros, initial S00,
  cross-family overwrite, channel isolation, H waveform and exact single
  application are checked. General lifecycle/filter/sample-vibrato and all
  G boundaries assert whole-row state/RNG atomicity.
- CommonJS and VM UMD pass. Eleven meaningful production mutants must be RED:
  memory scope, zero-nibble recall, dispatch, reset, caller mutation, S90
  ignoring memory, unresolved row-owner output, missing preflight, double
  application omitted transport recall and recalled SA+G admission.
- A supplemental neutral-instrument mutant actually defers resolution and
  validation until after allocation: it allocates two voices before refusing
  recalled SA+G, whereas the real code leaves full state exact. This semantic
  RED proof supplements the eleven tracked mutants without an unrelated RV
  refusal masking the boundary. A separate repeat probe disturbs channel pan
  with X00 before B00, proving recall retention audibly; actual muted headers,
  SE0 suppression and canonical unmapped keys are also checked.
- ONE versus uneven chunks including zero, all four NNAs, literal-equivalent
  signals/full state, reset, stop/restart, explicit repeat and live NNA
  saved-frontier reconstruction agree. SB/SE recalled transport is covered.
- Actual Git a81a80d6f effects/state/sequencer compare against the new code
  over192 S00-absent cases, including all flags, NNAs, ramp, literal S3/S8/
  S90/S91/SA/SB/SE, O and random/PPS/RV/envelopes. PCM/events/complete state
  and every RNG are exact, with no excluded fields.
- Exact whole-owned implementation-hunk reversion makes the SAME saved IT
  UNSUPPORTED and semantic RED; exact source and PCM SHA restoration passes.
- All27 IT suites (25 prior plus6052 and peer6056), four extra mixer/stream/
  worklet/caller checks, ramp DSP/renderer regressions and Node24 PATH flocked
  build pass after the final shared activeTone fix. Public BASS existing
  memory/file/TID/lifecycle/ramp/periodic/random/DCT/PPS/RV/pan/O/SA and peer
  raw8/raw16 suites pass. Detailed results are recorded in result.json.
  The checked-PE public path submits exactly the renderer PCM for S8 recall,
  S91, SA0 clear/O and H waveform, differs from bounded OFF/high-clear/wave
  controls, and agrees with literal commands. Live NNA snapshot PCM/digests,
  restart, stop and free are exercised. Peer6056 decoder/mixer/renderer inputs
  are coordinated by advertised closed SHA; none is edited by this task.

First authored fixture failures and stale-S00 regression failures are retained
with fresh native scopes after correction. Native command supervision uses
fixed bounds, exclusive outputs, actual outer exit and both EOFs, tracked
PID/start retirement, zero Workers/zero joins, and any two free emulator slots
acquired all-or-none with nonblocking flock for public PE calls. Pure JS has
no emulator slots. Disk/RAM admission precedes guest start. No endpoints from
a failed scope are reused. Git plus owned patches is the source archive;
reference notices, saved authored input, tested module, compiler facts, shared
diffs, bounded gzip and SHA/length manifest retain evidence. result.json is
written last. All23 retained Win98 oracles remain unchanged. No remote box:
ID/state/expiry/create/delete/stop receipt/watchdog are all null.

## Reference license notices

BSD 3-Clause License

Copyright (c) 2022-2025, Olav Sørensen
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.


/* Extended Module Player
 * Copyright (C) 1996-2026 Claudio Matsuoka and Hipolito Carraro Jr
 *
 * Permission is hereby granted, free of charge, to any person obtaining a
 * copy of this software and associated documentation files (the "Software"),
 * to deal in the Software without restriction, including without limitation
 * the rights to use, copy, modify, merge, publish, distribute, sublicense,
 * and/or sell copies of the Software, and to permit persons to whom the
 * Software is furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */