# IT instrument volume swing, 5972 (2026-12-14)

Emulator audio compatibility using authored IT modules only. Ordinary DCT0
instrument triggers, including PPS, use signed primary-source volume swing.
G/L/volume G involving a prior or proposed swing instrument, Q retrigger, and
DCT+swing remain explicit premutation refusals. Other DCT/G boundaries remain.

## Reference contract (written before implementation)

[ITTECH](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT)
defines RV as percentage, 0..100; its volume math separates note default,
sample/instrument/global/channel gains, envelope and fade. The pinned
[it2play source](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c)
AllocateChannelInstrument combines sample global (0..64) and instrument global
(0..128): base=floor(sampleGlobal*instrumentGlobal/64). ApplyRandomValues takes
a signed random byte -128..127, computes step=floor(amount*byte/64)+1,
gain=clamp(base+trunc(step*base/199),0,128). Signed shift floors; C division
truncates toward zero. It changes SmpVol, not the sample default note volume.
That gain is separate from note default and channel/global/envelope/fade.
The existing emulator first truncates note*envelope*fade to volumeQ16, then
multiplies by the combined gain/128 and channel/global gains in the renderer;
its integer background-silence check uses the same combined gain. This retains
the existing transport's rounding, not the primary full mixer's rounding.
The combined gain is used
only for active swing; RV0 keeps the previous unrounded independent gains.

Pinned [libxmp read_event.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/read_event.c)
and [player.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/player.c)
instead draw a nonnegative reduction and scale note volume by (100-rvv)/100;
that is not a signed-primary arithmetic oracle. libxmp copies the next raw
pan swing to the departing foreground; that existing policy is preserved.
Primary volume gain belongs to the new slave: NNA tails retain their own gain,
identity, envelope, fade and sample sustain; no new volume draw or gain is
copied into a departing tail. Existing virtual NNA OFF semantics are unchanged.

One separate it2play two-word generator belongs to volume swing per player.
volumeSwingSeed is uint32, default 0x56781234 (low word1234/high5678). Zero is
valid, stays zero and yields byte0. One draw per actual mapped, allocated
ordinary trigger with RV>0, before the existing pan draw; separate streams
make their numeric histories independent. RV0/unmapped/suppressed/release/
background tick/chunk/sample/snapshot consume no volume draws. Reset and
stop/restart reset; song repeat continues; seek reconstructs the saved frontier.
The sample-vibrato stream and libxmp pan stream remain unchanged. No historical
IT shared-RNG, cross-effect history, proprietary BASS, or Windows parity claim.
it2play itself draws both volume and pan even at zero, sharing its RNG with
auto vibrato; this explicitly scoped emulator policy does not do that.

References retained in scratch/runs/it-volume-swing-20261214T5972/references.json
were SHA/length verified before implementation. ITTECH 57898 bytes SHA256
ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289;
it_music.c 57990 bytes b69602a608edf0c9124aa19559b31b6e55bf7c2531c29dadbb672d7a1504e273;
it2play LICENSE 1556 bytes b40a9de721a773d5ec4673da310e44d6d3ca3ca7941ebe6ab6f185d3c5f9ba3b;
libxmp read_event.c 43416 bytes f0ea35e492a33fc415a737ee7e6a0bea28735e0efc1f4fc68f94fe6c240c184c;
player.c 59599 bytes 5844db1c5b764e6d8fb1185c73300f9a3713784b4c6260829fda0382f1e6e24e.
ITTECH is attributed historical reference, not incorporated source.

## Validation and recovery

Run node test/test-it-volume-swing-5972.cjs with Node24.18.1. Its exported
moduleBytes() recreates authored-cc0.it and compressed samples. No tracked
test reads scratch. Evidence: scratch/runs/it-volume-swing-20261214T5972/.

- Literal signed-byte/step/delta/base/gain and stereo PCM assertions precede
  whole-signal comparisons. Every amount0..100, twelve seeds including0,
  six combined-gain edges, signed shift versus division, full saturation,
  sample-default/explicit volume, fractional combined gain, envelope/fade,
  channel/global gain, PPS, random pan, surround and memory are covered.
  7272 vectors agree with an independent BigInt register machine and with
  compiled **unmodified** pinned Random and ApplyRandomValues C functions.
  Stub structs supply storage only; this is isolated arithmetic, not full
  native player, Windows, or proprietary BASS output parity.
- All four NNAs retain per-incarnation volume gain and identity; existing
  pan-copy policy remains. Same-key/new-sample, RV0 next instrument, sustain,
  release/fade, silent/physically ended/reused slots, suppressed/unmapped notes,
  sample mode and budget yields verify draw counts. Previous/proposed G and
  DCT refusal checks compare the complete state before/after, except status.
- Nine production mutations are RED: generator word, scale, sign, signed
  floor, signed division, upper clamp, NNA gain copy, gain-quantization order,
  and inspection drawing. The minimum valid result is exactly zero, so the
  lower clamp is defensive for validated data; no artificial negative-data
  mutation is presented as a reachable valid note.
- Exact own support-guard hunk reversion makes the SAME saved authored IT
  return UNSUPPORTED and the semantic suite RED. Finally restores exact
  source SHA and original PCM SHA. The full audio source is archived by Git,
  not copied into evidence; own patches and shared build/host diffs are kept.
- 64 RV0 cases compare actual Git9a0fb8528 voice/renderer code against this
  implementation: eight flag modes, all NNAs, ramp on/off, nontrivial gains,
  envelopes and PPS preserve exact PCM and existing state/RNG. Only new
  volumeSwing/volumeSwingRng/randomVolume inspection fields are excluded
  from that state comparison. Existing sample-vibrato code is unchanged.
- ONE versus uneven pulls including0, reset/stop/restart, B00 repeat and
  saved-frontier seek agree on PCM, tick events, complete state and draw count.
  Seed0 stays zero; multiple channels follow sequencer numeric channel order.
  CommonJS and VM UMD pass; VM UMD does not launch a browser.
- All17 prior IT suites plus the new suite, periodic5920's three waves/seven
  mutants/eight frozen OFF hashes, random5936, DCT/PPS/NNA/G/C5, voice/worklet,
  stream resume, mixer, BASS ramp DSP/renderer and check-load-pe-callers pass.
  Only the two owned stale-refusal fixture blocks were migrated to still
  unsupported DCT+swing/DCT+PPS combinations, preserving negative coverage.
- Checked-PE public BASS existing memory/file/TIDs1..16/queue/PCM/lifetime/
  ramp, periodic/random sample vibrato, DCT all-action and PPS suites pass.
  New volume-swing submitted PCM equals the renderer and differs from RV0,
  restarts exactly, reproduces next PCM/audio digest after a live-NNA snapshot,
  clears draws/voices at stop and frees resources. Twenty-three retained
  Windows98 oracle files are SHA/length unchanged; none was regenerated.
- Node24 PATH flock /tmp/wine-build.lock bash tools/build.sh passes. This
  tests the shared tree, not clean main or CI. The tested module, compile
  facts, source pins and shared WAT/host binary diff are retained. The mixer
  needed no edit: it already accepts the transported gain. The renderer
  needed only the seed option and active combined-gain transport.

First failures are preserved: a mistaken hand-entered signed-byte default
vector (confusing the sample-vibrato low7 mask with signed8); equal values
from different VM array prototypes; and an expanded two-channel assertion
expecting wire order instead of sequencer numeric order. Fresh corrected
scopes passed. These were authored test expectations, not unexplained runtime
failures. Scope closures record actual exit, both EOFs and tracked PID/start
retirement, including failed scopes. No Workers were created, so Worker exit/
terminate joins are zero. Public admission acquired two free emulator slots
all-or-none with nonblocking flock, after disk/RAM checks; both were released.
Supervision samples identities and is not universal process custody proof.
The first local precommit wrapper exceeded Node's default buffer reading the
Git index and exited before staging, committing or any publication attempt.
A fresh bounded16MiB wrapper retains that failure and completes the check.

No original game, PocketTanks, listening, browser/Chrome, Wine, Python,
Telegram, worker, remote box, deployment, Windows oracle generation, CI or
performance run occurred. Box id/state/expiry/create/delete/stop receipt/
watchdog are all null. Foreign ownership, zzz1a/zzz2 and frozen/rejected/
parked scopes were untouched. A single strict normal pull/push attempt is
recorded separately; a foreign host-imports blocker is retained without
repair, stash, reset, rebase, retry or alternate publishing.

## Reference notices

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
