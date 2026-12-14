# IT S6 / SE ordering, 6156 (2026-12-14)

This closes the two explicit ordering refusals in LOCAL8be43aeea:
S6+SE0 and S6+SE+(SB/B/C). It is emulator audio compatibility using authored
synthetic IT inputs. No original games, listening, Pocket Tanks execution,
Wine, browser, Telegram, remote box, deployment, performance, CI or Windows
reference run. No historical proprietary BASS or complete reference-player
parity claim. Previous rejected continuations and parked originals remain
parked, including 6136's unknown incoming build SIGTERM sender after6148.

## Primary evidence and chosen boundaries

Before production editing, every source/license byte in6144's references.json
was reverified by length and SHA256. Recovery paths, pinned URLs and hashes
are in scratch/runs/it-delay-ordering-20261214T6156/references.json. The
references remain recoverable from the pinned primary revisions; no tracked
test reads retained evidence.

The BSD3 it2play revision4ff2781db8e782a47625f676ab5df62e39367278
[it_m_eff.c](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_m_eff.c)
(40272B, SHA256343ecd0921a1ef30415af811dcd8efc7f61efc0b594903ea25ddfa4911aa5f1f)
and [it_music.c](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c)
(57990B, SHA256b69602a608edf0c9124aa19559b31b6e55bf7c2531c29dadbb672d7a1504e273)
provide InitCommandA/B/C, the S-memory prefix, S6/SB/SE blocks, UpdateData
and UpdateNoteData. S6 adds ticks; SE0 latches the first delay with zero
repeats and still initializes the normal note path. It does not suppress later
cells. SE1..F repeat the extended cycle. Repeated initialization masks packed
note/instrument/volume bits; SB counters and transport commands run again,
without allocating another voice or repeating the initial note list.

The BSD3 OpenMPT revisionf0ebb34b6193e614f79bbc97e81440e715fafdaa
[Snd_fx.cpp](https://github.com/OpenMPT/openmpt/blob/f0ebb34b6193e614f79bbc97e81440e715fafdaa/soundlib/Snd_fx.cpp)
(233187B, SHA256a65b1b56f21ed326789cf0576dc8f053c15830bdbe6a1b4044a0a74d65458ca2)
ProcessEffects, S3MExtended and PatternLoop independently corroborate first-SE
selection, additive S6 and repeated loop commands. Its ReadNote in Sndmix.cpp
(96787B, SHA2567b5a590f34e48c90ac5b673c9897c3557e50d0a1f8dd872eead910edea9d4368)
identifies repeated first ticks at extended-cycle boundaries. Modern OpenMPT
has multiple selectable historical loop/jump compatibility behaviors. Exact
target ordering here follows the pinned it2play counters, not every OpenMPT
mode. ITTECH's incomplete effect section is not an independent S6 definition.
The old libxmp loader's S6-to-whole-row mapping remains deliberately unused.

The initial independent native harness compiles unchanged UpdateData and
InitCommandA/B/C plus exact S-memory/S6/SB/SE blocks. It compares14336 cases;
the expanded harness compares32768, all16 S6/all16 SE nibbles, speeds1/3/7/255,
both S6/SE orders, SB0/1/2, B0/1, C0/7, B/C swaps, B/SB and C/SB swaps,
triple controls and competing loop channels. A further unchanged-primary cross-row case proves that B03 retained through
SE2/SB1 must still select order3 when the next actual row issues C07. Review
caught and fixed a one-expression legacy C bridge that had lost that pending
order; its literal vector and dedicated mutant now remain in the suite.
A supplemental harness compiles unchanged InitCommandT/CommandT as well,
with only tempo-driver callbacks stubbed. Its36864 cases compare complete
per-tick tempo hashes through A speed1/7/255, both A/S6 channel orders,
all S6/SE nibbles, both S6/SE orders, T01/T0F/T10/T1F/TB1/TFF,
and deferred C. The fixture reader and note-mask
counter are stubs; continuous effects are stubs. This is compiled primary
transport evidence, not primary parser/voice/mixer execution or reference PCM.

## Resulting transport

Only the two formerly refused combinations select the new row path, including
S60 and whole-byte S00 recalls. Other rows retain the established IT_210
behavior. The separate literal test machine uses writable row/order counters:

- SE0 admits every later canonical channel. The first SE wins, including
  zero. S6 contributions sum; A changes the base without erasing added ticks.
- Each cycle has speed+sum(S6) actual ticks. SE repeats that extended cycle
  SE+1 times before any target is consumed. Ordinal resets to0, rowCycle rises;
  only the actual new row has rowStart and the command list.
- B writes pending order-1 and row=FFFE. C writes the binary break row and
  FFFE unless a taken loop has latched PatternLooping. SB writes start-1 to
  pending row and latches PatternLooping, retaining pending order and break.
  Later B can overwrite SB's row target; later C remains blocked.
- SB counters update on each repeated cycle. Counter exhaustion advances that
  channel's loop start, without undoing an earlier pending row target.
  Deferred order/break survive an intervening loop and are consumed at the
  eventual order boundary. FE/FF discovery, out-of-range break-row reset and
  explicit restart remain bounded.

The renderer receives an optional flowBoundary on the next actual transition
from this path. It distinguishes a consumed backward B from a B whose row
was overwritten by SB; the old backward-jump heuristic otherwise remains.
This prevents premature repeat-end without changing notes, effects or clocks.
The sequencer preflights the entire admitted row before speed/memory writes,
including undefined/MIDI/control errors after SE0. Existing unsupported voice,
note, lifecycle and dialect combinations still fail before voice allocation;
this does not grant support to arbitrary S subcommands.

Numeric channel sorting and last packed duplicate remain the decoder's chosen
policy. it2play initially processes packed cells in wire order, so reordered
or duplicate packed input is not claimed to match its parser. First SE and
last A/B/C therefore refer to surviving canonical numeric channels. No decoder,
mixer, effects, voice-state, BASS or global transport rewrite is included.
Per-tick floor(rate*5/(2*BPM)), no fractional carry, is unchanged. Actual tick
and integer frame schedules are asserted; wall-clock timing is not evidence.

## Tests and lifecycle evidence

Run node test/test-it-delay-ordering-6156.cjs. It contains independent literal
counter/schedule vectors, all nibbles and representative speeds, both channel
orders, duplicates/multiple SE/S6, first/last wins, A/T/slides, S00 replacement,
SB start/counters, B/C precedence, last-row/FE/empty/end targets, finite caps,
renderer and browser UMD, note/envelope/sample-vibrato/I/R/Y/U/NNA progression,
chunk/reset/stop/restart and saved-frontier reconstruction. Thirteen transport
mutants and the renderer false-repeat mutant must be RED. The6144 test loses
its obsolete three ordering refusals. Its legacy cycle mutant and the
sequencer cycle mutant now use the full legacy-branch anchor, so neither
accidentally mutates the earlier new branch. All other checks stay intact.

The checked-PE public test checks ALL submitted literal PCM, private memory
and file bytes destroyed before play, C00 drain, live-NNA snapshot continuation,
restart and stop/free, ramps off/on. Short marker samples keep an independent
integer oracle. The long SE15 vector uses constant samples: the established
C5=8000 pitch-period rounding produces a step slightly above1, so a long
unadjusted marker-index oracle would be wrong. No mixer or pitch change is
made to accommodate that fixture.

Run evidence is in scratch/runs/it-delay-ordering-20261214T6156/. An actual
whole-owned sequencer/renderer reversion to8be43 uses the SAME saved combined
IT: old UNSUPPORTED plus semantic RED, then exact source SHA and PCM restore.
All-nine-dependency comparisons against actual8be43 cover complete result,
state, events, byte PCM, all RNG and player frontiers for modules without the
new combinations, including existing additive S6 behavior.

Native test, build and public scopes use fresh exclusive native-owned-command/native-supervise
scopes, finite fixed deadlines, first-failure preservation, actual outer close
and both EOF, and tracked PID retirement. Public guests acquire an all-or-none
nonblocking weighted pair after disk>1.5GB and RAM>=2500MiB admission;75 is
preguest WAIT. Tests create no Workers or endpoints. No old scope is reused.
The public-own-second native process received SIGKILL before its deadline;
terminationCause and sender are UNKNOWN. That scope is closed/parked, with
actual close/both EOF/PID absence; it is not relabeled a runtime timeout or a
production failure. Fresh ordinary bounded public scopes pass after correcting
the test oracle and using bounded byte-equality diagnostics. Earlier fixture
comparison/expectation failures remain in their separate closed scopes.

The full checked-PE public sweep passes at the final own5 and peer6164
CLOSED pins, including existing signed/unsigned raw/raw-delta, endian,
compressed mono/stereo, S00/J/K/R/I/Y/U, Y/U/S6 and new delay-ordering
ramps off/on. It also checks actual TIDs1..16. Both earlier full-sweep
mutation-anchor failure and the superseded complete47-command pass are retained;
the final sweep is recorded separately after the deferred-order correction.
That final immutable sweep passes all47 commands (43 IT plus4 audio/caller),
both ramp suites, and the final flocked build.

Final gates, immutable source/test/causalrestore pins, publication outcome,
manifest and honest limits are recorded in result.json, written last. No box
is created: id/state/expiry/create/delete/stop receipt/watchdog are all null.
The23 Win98 oracles and physical zzz1a/zzz2 reviews are unchanged. No prior
rejection, unknown cause or park is relaxed.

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
