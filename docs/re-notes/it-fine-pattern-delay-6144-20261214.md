# IT S6x fine tick delay, 6144 (2026-12-14)

Emulator audio compatibility with authored synthetic IT inputs only. No original
games, listening, Pocket Tanks execution, Wine, browser, Telegram, remote box,
deployment, performance, CI or Windows oracle. No full-player or historical
proprietary BASS equivalence claim. Previous UNKNOWNs and parks, especially
6136's incoming SIGTERM before its build deadline, remain unchanged.

## Primary contract pinned before editing

Full SHA/length/license recovery URLs are in
`scratch/runs/it-fine-pattern-delay-20261214T6144/references.json`.

- Jeffrey Lim [ITTECH](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT),
  57898B, SHA256 ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289,
  supplies the tick/row-counter flow, A/B/C description and envelope/sample
  processing boundaries. Its effect section is explicitly incomplete: it
  does **not** independently specify S6. It is not being cited as an S6 opcode
  definition. It describes resetting the tick counter from speed before
  deciding whether to read a new row.
- BSD3 [it2play InitCommandS/InitCommandA/InitCommandT/CommandT at
  4ff2781db8e782a47625f676ab5df62e39367278](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_m_eff.c),
  40272B, SHA256 343ecd0921a1ef30415af811dcd8efc7f61efc0b594903ea25ddfa4911aa5f1f,
  supplies the missing independent primary implementation. S6 adds the low
  nibble to both live tick counters and initializes the ordinary note path.
  A replaces the base speed while retaining the extra current ticks. S00
  recalls the whole S byte; S60 stores a literal zero delay, replacing S6F.
- BSD3 [it2play UpdateData/UpdateNoteData at the same
  revision](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c),
  57990B, SHA256 b69602a608edf0c9124aa19559b31b6e55bf7c2531c29dadbb672d7a1504e273,
  establishes row-counter reset, extra tick update dispatch, packed-cell
  initialization order, and row-delay reinitialization with note bits masked.
  Added ticks never constitute new packed rows or fresh note/NNA allocation.
- BSD3 [OpenMPT S3MExtended/ProcessEffects and GetLength at
  f0ebb34b6193e614f79bbc97e81440e715fafdaa](https://github.com/OpenMPT/openmpt/blob/f0ebb34b6193e614f79bbc97e81440e715fafdaa/soundlib/Snd_fx.cpp),
  233187B, SHA256 a65b1b56f21ed326789cf0576dc8f053c15830bdbe6a1b4044a0a74d65458ca2,
  independently confirms additive tick delay. Its playback row length includes
  speed plus frame delay. [ReadNote](https://github.com/OpenMPT/openmpt/blob/f0ebb34b6193e614f79bbc97e81440e715fafdaa/soundlib/Sndmix.cpp),
  96787B, SHA256 7b5a590f34e48c90ac5b673c9897c3557e50d0a1f8dd872eead910edea9d4368,
  marks repeated first ticks at multiples of speed plus frame delay.

These are actual pinned functions, not a secondary effect-help paraphrase.
The isolated native harness compiles the entire unmodified InitCommandA and
entire S6 case body from InitCommandS. A supplemental harness compiles the
entire unchanged UpdateData, InitCommandA/B/C, exact S-memory prefix and S6/SE
blocks. UpdateNoteData supplies fixture rows and InitNoCommand counts note
masks; continuous voice effects are stubs. It tests primary counters and row
flow, not the complete primary parser, mixer, voice allocation or reference
PCM. No full reference-player execution is claimed.

## Explicit policy and disagreements

S60 adds zero; S61..S6F add1..15. Different channel contributions **sum**,
including identical S6 bytes: neither first nor last wins. Initial tick0 has
one command list; added ticks have increasing ordinals and no command list.
Base speed stays1..255; row cycle length is base speed plus the summed delay.
Axx changes base speed without erasing fine delay, independent of relative
channel order; A00 retains speed. Fine delay resets on each actual new row.
Txx sets tempo at tick0; tempo slides operate on every later tick, including
extra ticks, clip32..255 and retain the established channel-local memory.

SE1..SEF repeats the **extended** cycle, giving `(speed+sum)*(SE+1)` ticks.
Each repeated cycle resets tick ordinal to0 and increases rowCycle; it has no
new note or NNA. Existing effect tick0 behavior on those cycles is retained.
S6 alone with SB/B/C waits until the extended cycle ends before performing
existing loop/jump/break transitions. Order separators and terminal discovery
remain bounded. Reset clears memories; ordinary repeat retains them; public
snapshot/frontier reconstruction deterministically replays them.

The existing decoder normalizes packed rows to sorted numeric channels and
keeps the last duplicate cell. That is the emulator's priority policy, **not**
it2play's packed-order PreInitCommand policy. S6 addition is commutative across
unique channels, but duplicate packed cells use only their surviving final
cell. No decoder or historical priority rewrite is included. This distinction
is tested explicitly. Unresolved order-sensitive S6+SE0 and S6+SE+(SB/B/C)
combinations fail atomically before speed, memory, voices, notes or RNG change.
S60 counts as S6 for these refusals. Undefined S0x, SF/MIDI, unsupported effects,
corruptions and established G/lifecycle ordering boundaries remain refused.

The old MIT [libxmp loader at
5c63c2f7809dc6f17342df738a3dde5ca65221c9](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c)
maps S6 to extended EE whole-row pattern delay. SEx instead maps to its
separate IT row-delay operation. Copying that known discrepancy would give
multiples of speed rather than extra individual ticks. S6 now deliberately
uses the independent primary contract; the old libxmp whole-row mapping is
not an oracle for this feature. The existing no-S6 IT_210 flow remains.

Frame scheduling retains **floor(rate*5/(2*BPM)) per tick**, with no fractional
carry across ticks; integer elapsedFrames sums those truncated lengths.
This deliberately preserves the previous numeric policy, rather than adopting
OpenMPT's possible fractional timing mode or a forced wall-clock policy.
Fractional-tempo tests assert the retained schedule exactly. These source and
policy disagreements are not described as primary-player parity.

## Scope and compatibility

Sequencer owns the lazy fineDelay and bounded S6-used-channel set. That set
allows admitted S40..42/S50..52 to overwrite earlier S6 transport memory, so
S00 cannot resurrect a stale delay. It activates only after S6 on that channel;
the older no-S6 S4/S5 transport-memory behavior is intentionally unchanged.
The effects stage already owns complete whole-S voice memory. S6 is neutral
there, accepted by actual opcode; an untrusted disposition cannot admit it.

Maximum ordinal is1214: base255 plus64*S6F gives1215 ticks, numbered0..1214.
Both voice-state and effect validators use that bound. Their old254 limit
would reject long valid rows, including a late effects failure after lifecycle
preflight. Validation remains before allocation. No new sample, envelope,
vibrato, channel-effect, NNA, mixer or public BASS clock is invented. Renderer
already transports each tick exactly once, so it needs no production change.
No decoder/mixer/host/API edit is included. The only existing test migration
removes S60/S6F from the now-stale sequencer refusal list; undefined/MIDI and
all transport mutation controls remain.

## Reproduction and evidence

Node24 `node test/test-it-fine-pattern-delay-6144.cjs` runs independent literal
transport schedules, PCM, browser UMD, composition and lifecycle checks.
`moduleBytes()` regenerates the CC0 synthetic integer-marker IT input.
Tracked tests never read scratch/runs. Run-specific primary compilation,
actual Git baseline comparisons, causal reversion, native close/EOF/PID
receipts, final gates and publication outcome are retained under the run id
above, with result.json last. No Win98 oracle is changed.

The first focus failure was a fixture option that did not set the header's
tempo byte. The second tried JSON-copying absent RNG state after terminal
engine disposal. A baseline producer also initially requested a forbidden
zero-frame BASS pull; zero renderer pulls are valid but BASS pulls start at1.
A later boundary fixture assumed32 rows although its shared builder emits64;
its decoded pattern is now explicitly reduced to32. Each failed scope is retained with actual exit, close, both EOF and PID absence.

The primary harness covers4080 speed/nibble counters and130050 A/S6 order
cases. The unchanged native UpdateData harness adds69362 cases: all speeds,
all16 S6 nibbles and all16 SE nibbles, S00/S60 replacement and delayed B/C
transitions, with exactly one initial note mask and masked repeated cycles.
512 saved-player frontiers compare complete inspect state and byte PCM,
including all RNG, and16 B/FF cases check finite ordinary repeats. Separate literal vectors cover all16 nibbles and speeds1..255, all64
additive channels, duplicates/packed order, A/T/SE/SB/B/C/S00, row/order
boundaries and empty orders. Renderer tests compare all voice observations,
envelope/sample vibrato and R/I/Y/U/H progression to separate longer-base
schedules; PCM cursor/identity and no new NNA are checked. Meaningful mutants
cover whole-row substitution, off-by-one, first/last wins, speed reset,
tick0 retrigger, tempo omission, premature transition, memory, cycle reset,
neutral admission and both long-tick validators. Chunk/reset/restart/repeat,
seek/frontier reconstruction, public live-NNA snapshots, physical release
ramp and C00 drain have bounded checks. Primary compilation is isolated
arithmetic; literal renderer and public PCM are emulator-policy oracles.

All native commands use maintained native-owned-command/native-supervise,
fresh exclusive scopes, finite deadlines, real outer close/both EOF and
PID/start retirement. Guest admission requires disk>1.5GB and RAM>=2500MiB,
then any available weighted pair acquired all-or-none with nonblocking flock.
Admission75 is WAIT before guest creation, not a runtime attempt. Fixtures
create no Workers. No box is created: ID/state/expiry/create/delete/stop receipt/
watchdog are null. No parked/rejected scope or cleanup path is reused.

Final local gates pass at immutable complete own5 and peer6140 seven pins:
41 IT suites plus4 audio/caller commands, DSP/renderer ramps, flocked build
and full checked-PE public BASS. The latter covers actual TIDs1..16,
signed/unsigned raw/raw-delta and compressed8/16 mono/stereo, S00/J/K/R/I/Y/U,
6140 endian, and explicit Y/U/S6 rampOFF/ON. ALL submitted S6 literal PCM,
private memory/file inputs, C00 drain, restart, live NNA snapshot and stop/free
pass. One admission75 is a preguest WAIT, not an attempt. Four fixture/producer
failures are retained, with no production regression inferred. The final
module matches the retained public-tested binary. These are shared-tree checks
with foreign WIP provenance, not CI or clean-module qualification.

## Primary license notices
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
Copyright (c) 2004-2026, OpenMPT Project Developers and Contributors
Copyright (c) 1997-2003, Olivier Lapicque
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:
    * Redistributions of source code must retain the above copyright
      notice, this list of conditions and the following disclaimer.
    * Redistributions in binary form must reproduce the above copyright
      notice, this list of conditions and the following disclaimer in the
      documentation and/or other materials provided with the distribution.
    * Neither the name of the OpenMPT project nor the
      names of its contributors may be used to endorse or promote products
      derived from this software without specific prior written permission.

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
