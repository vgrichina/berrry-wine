# IT packed row order, 6176 (2026-12-14)

The sorted-channel / last-supplied-field policy is supported by actual primary
packed readers and playback traversal. It is not a universal IT player rule.
This task retains that established policy, with no production edit and no new
row metadata. In particular, it does **not** substitute it2play encounter order
for the existing libxmp-style cached-row contract. The 6156 documented concern
is resolved as a difference between primary player policies, not evidence that
the current numeric order is erroneous.

This is emulator audio compatibility with authored synthetic IT modules. No
original game, listening, Pocket Tanks run, Wine, browser, Telegram, remote box,
deployment, CI, Windows reference, performance or proprietary BASS claim.
Evidence is in `scratch/runs/it-packed-row-order-20261214T6176/`; tracked tests
never read that directory. The old 6156 public SIGKILL sender and termination
cause remain UNKNOWN, as does 6136's tutorial SIGTERM attribution. All parked
originals, Caesar's unknown exec-service143, rejected continuations
5348/5216/5248/4696/2928/SlaveZero and their exact cleanup paths, including
`/tmp/tls5624-board-read.txt`, remain untouched.

## Primary paths and what they actually establish

Sources and licenses were verified before any production decision. Exact URLs,
lengths and SHA256 values are in `references.json`, with recovery directories.
The following are unchanged upstream revisions, not reconstructed pseudocode:

| Primary | Packed reader and initialization traversal | Proven contract |
| --- | --- | --- |
| libxmp `5c63c2f7809dc6f17342df738a3dde5ca65221c9` | `src/loaders/it_load.c` `load_it_pattern` 1005–1148; `src/player.c` `read_row` 815–861; `src/read_event.c` `read_event_it` 934 onward | Packed records update `EVENT(pattern,channel,row)`. Only supplied fields overwrite; reuse reads field-local cache. `read_row` visits numeric channels and calls `libxmp_read_event` once per cached cell. |
| OpenMPT `f0ebb34b6193e614f79bbc97e81440e715fafdaa` | `soundlib/Load_it.cpp` 1054–1185; `soundlib/Sndmix.cpp` row-command copy and `ProcessEffects` call; `soundlib/Snd_fx.cpp` `ProcessEffects` 2636 onward | Packed records update `patData[channel]`. Row data is cached before playback. `ProcessEffects` visits numeric channels. Duplicate fields overwrite rather than causing separate note allocations. |
| it2play `4ff2781db8e782a47625f676ab5df62e39367278` | `it_music.c` `UpdateNoteData` 1452–1504, `PreInitCommand` 1359–1401; `UpdateData` repeat branch 1566–1576 | Each packed record immediately calls `PreInitCommand`, which translates the note and calls its command initializer. Duplicate markers can initialize more than once. Repeats use the **final host-channel mask and command**, traverse numeric channels, and mask out note/instrument/volume bits. |

Source links: [libxmp reader](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c),
[libxmp traversal](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/player.c),
[OpenMPT reader](https://github.com/OpenMPT/openmpt/blob/f0ebb34b6193e614f79bbc97e81440e715fafdaa/soundlib/Load_it.cpp),
[OpenMPT initialization](https://github.com/OpenMPT/openmpt/blob/f0ebb34b6193e614f79bbc97e81440e715fafdaa/soundlib/Snd_fx.cpp),
[it2play reader and initialization](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c).

Important source hashes:

| File | Bytes | SHA256 |
| --- | ---: | --- |
| libxmp `it_load.c` | 36650 | `fc46f030a2d1457db5afe0507a45462936e6931a4bb5ffafaa6bf921effff14a` |
| libxmp `player.c` | 59599 | `5844db1c5b764e6d8fb1185c73300f9a3713784b4c6260829fda0382f1e6e24e` |
| libxmp `read_event.c` | 43416 | `f0ea35e492a33fc415a737ee7e6a0bea28735e0efc1f4fc68f94fe6c240c184c` |
| OpenMPT `Load_it.cpp` | 95324 | `36edee6294c91206f933e441b54dce63aa0eda3d74abe2435ee398d447c2083d` |
| OpenMPT `Sndmix.cpp` | 96787 | `7b5a590f34e48c90ac5b673c9897c3557e50d0a1f8dd872eead910edea9d4368` |
| OpenMPT `Snd_fx.cpp` | 233187 | `a65b1b56f21ed326789cf0576dc8f053c15830bdbe6a1b4044a0a74d65458ca2` |
| it2play `it_music.c` | 57990 | `b69602a608edf0c9124aa19559b31b6e55bf7c2531c29dadbb672d7a1504e273` |
| it2play `it_m_eff.c` | 40272 | `343ecd0921a1ef30415af811dcd8efc7f61efc0b594903ea25ddfa4911aa5f1f` |

There is no full-player equivalence claim. libxmp translates effects while
loading, including its pattern-load S00 history. The emulator retains 6052's
playback-time S00 memory. OpenMPT has wider channel/note/volume support and
configurable compatibility modes. it2play's host raw values survive omitted
fields, even though its current mask determines which fields initialize.
Its no-mask command handling explicitly clears current command/value unless
command reuse is set. Those encounter-path properties cannot be reconstructed
by simply sorting a command loop differently.

The emulator's canonical voice path first validates all commands and all note
lifecycle constraints, then initializes voices, then advances effects and
voices once. The cited primary implementations do not establish that entire
multi-pass architecture as their own implementation. This investigation
qualifies cache/duplicate/channel traversal, preserves the existing effect
contracts, and does not newly qualify an arbitrary change to note-versus-effect
phase order, unmapped-note behavior, global volume internals or shared primary
RNG streams. The emulator's independent RNG streams are unchanged.

## Executable evidence and semantic vectors

The independent C harness compiles the **whole unchanged** libxmp
`load_it_pattern` and `read_row` functions together, and the whole unchanged
it2play `UpdateNoteData` and `PreInitCommand` functions. Another harness compiles
the complete unchanged OpenMPT packed-reader loop. A repeat harness compiles
the unchanged it2play repeat branch alongside its actual initial reader.
Structural/file adapters supply valid zeroed module storage. Effect translation
is identity to retain raw opcodes/volumes for comparison; delayed-event checks
and command dispatch are trace adapters. These are primary reader/traversal
checks, **not compiled primary effect, allocation, RNG, mixer or PCM oracles**.
OpenMPT's playback traversal is source-inspected, not a compiled full
`ProcessEffects` run. Primary malformed-input behavior is not used as a safety
oracle for the bounded emulator reader.

33 independently supplied literal packed cases cover 24 permutations of four
nonadjacent channels, permutations of three note/command channels, duplicates,
field and mask reuse, omitted fields, end markers and all 64 channels.
All 1056 libxmp rows match decoded cached cells exactly. OpenMPT's compiled
packed loop matches the same 1056 cached rows. it2play differs in initialization
count/order on 45 rows, proving that treating the earlier synthetic numeric
command harness as its packed-initialization oracle would have been wrong.
Its actual repeat branch matches final-channel numeric command-only traversal
on all 1056 rows, with every note bit absent.

`node test/test-it-packed-row-order-6176.cjs` regenerates every synthetic module.
The new test checks numeric A/T/B/C precedence, first numeric SE selection,
last supplied duplicate SE field, additive S6, SB/S00 cache versus memory,
repeat note suppression, exact frame boundaries and complete literal PCM
before any hash. Constant-wave expected PCM is calculated independently using
integer scaling, pan, fixed frame counts and the existing physical ramp tail.
Every submitted public PCM byte is compared, not just a prefix/hash. Duplicate
notes allocate one final incarnation; numeric IDs and explicit pan/volume RNG
draw counts are asserted. I/R/Y/U, master V/W, PPS/RV, all four NNAs, sample
vibrato, ramps, chunking, zero-size pulls, reset, restart and live-NNA frontier
reconstruction compare complete events/state/PCM without field exclusions.

Malformed/truncated and reuse-before-definition data, row terminators, input
immutability, 64 channels, decoder hard caps and transport command-budget
premutation refusal retain explicit tests. Empty-reader schema/work is exact;
no metadata is added and no blanket schema/work exclusion is used. Six decoder
mutants fail the literal contract: encounter order, first duplicate note,
dropped duplicate fields, mask memory, command reuse and field memory.
These are test mutations only. There is **no production RED or causal whole
production-hunk reversion claim**, because no production implementation changes.
No old negative needs migrating; genuine invalid/unsupported data stays refused.

The actual `1d9809ac8ef08e05fde84f9dbd8778be76fe7e0c` versions of all nine
IT dependencies were loaded independently from Git and compared over 1024
canonical/effect/lifecycle combinations. Full render results, state, events,
all RNGs, byte PCM and player pull/inspection agree with no excluded fields.
The run records each dependency's baseline/current SHA. Final focused,
shared Q, build/caller and public validation receipts are recorded in
`result.json`; that file also preserves failures and the exact tested pins.

All native commands use fresh maintained native-owned-command/native-supervise
scopes, finite deadlines, outer close, both EOFs and tracked PID/start cleanup.
Guest admission requires disk above1.5GB, RAM at least2500MiB and any available
all-or-none pair of nonblocking weighted slots. Exit75 is a preguest WAIT,
not a runtime attempt. No scope or endpoint is resumed after failure. No remote
box exists: ID/state/expiry/create/delete/stop receipt/watchdog are all null.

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
