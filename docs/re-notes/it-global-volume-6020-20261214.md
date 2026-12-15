# IT V/W player global volume, 6020 (2026-12-14)

Windows98 WebAssembly emulator audio compatibility, using authored IT modules
and actual checked-PE public BASS calls. No original games, Pocket Tanks run,
listening, browser, Wine or Windows reference run. No historical IT integer
mixer, proprietary BASS, CI or performance parity claim.

## Primary contract, established before implementation

All primary bytes, full license notices and SHA/length pins were verified
before editing production code. Exact URLs and hashes are retained in
scratch/runs/it-global-volume-20261214T6020/references.json.

- [Jeffrey Lim ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT)
  specifies W's per-channel recall, branch order Wx0/W0x/WxF/WFx, global range
  0..128 and processing of commands on disabled channels. Raw wiki57898B,
  SHA256 ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289.
- [it2play effects at 4ff2781db8e782a47625f676ab5df62e39367278](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_m_eff.c)
  InitCommandV/W and CommandW resolve oversized V, zero-memory W, FF,
  remembered no-ops and later-tick writes. 40272B, SHA256
  343ecd0921a1ef30415af811dcd8efc7f61efc0b594903ea25ddfa4911aa5f1f.
  [it_music.c at the same pin](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c)
  supplies RecalculateAllVolumes, UpdateNoteData/UpdateData and both sample/
  instrument gain paths:57990B, SHA256
  b69602a608edf0c9124aa19559b31b6e55bf7c2531c29dadbb672d7a1504e273.
  BSD3 LICENSE1556B, SHA256
  b40a9de721a773d5ec4673da310e44d6d3ca3ca7941ebe6ab6f185d3c5f9ba3b.
- [libxmp effects at 5c63c2f7809dc6f17342df738a3dde5ca65221c9](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/effects.c)
  differs: it clamps oversized V to maximum and treats ordinary both-nonzero
  W as a high-nibble coarse slide. Its fine W uses low-F priority. 28534B,
  SHA256232b96cca9f830ba73cfeb64709c1738ec7ca69e6d21dffd558d419126abdb06.
  Its MIT read_event/player policy still supplies the emulator's established
  envelope/NNA/RP behavior; V/W does not replace those histories.

The implemented policy follows **ITTECH + it2play V/W**:

| Operand | Tick zero | Later ticks |
| --- | --- | --- |
| V00..80 | Set literal gain0..128 | No operation |
| V81..FF | Ignored valid byte | No operation |
| W0x, x=1..15 | No operation | Down x |
| Wx0, x=1..15 | No operation | Up x |
| WxF, x=1..15 | Up x | No operation |
| WFx, x=1..14 | Down x | No operation |
| Wxy, x/y=1..14 | Remembered no-op | No operation |
| W00 | Recall this channel's W byte | Recalled operation |

Zero-nibble cases take priority: W0F/WF0 are coarse, with no speed1 slide.
WFF is fine UP15 on tick0. Clamp each actual write to0..128, including each
channel in a tick, rather than summing all deltas before clamping. No Old
Effects, compatible-G or linear-period flag changes this arithmetic; W does
not inherit D's coarse15 tick0 exception. A first W00 has no effect; W's
lazy memory is independent of every other effect and every other channel.
V does not clear W memory. Empty rows stop sliding; repeat retains gain and
memory. Reset and stop/restart restore the header and clear W memory.
Invalid nonbyte/noninteger direct operands fail before notes/RNG/allocation.

## Order, scope, rounding and deliberate preservation policy

Row V and fine W execute immediately in the existing sorted channel command
pass; later coarse W executes in ascending channel order, including channels
with no slave or a muted header. Thus low-channel fine W followed by a higher
V can be overwritten, while low V followed by high fine W is adjusted.
Multiple coarse W commands all run and each write saturates separately.
Suppressed commands do not update gain/memory.

Primary UpdateNoteData initializes commands in packed marker order; UpdateData
visits hosts in ascending order for later ticks and delayed row cycles. The
existing decoder merges duplicate row/channel markers in stream order and
sorts resulting cells, and the sequencer already handles delayed cycles.
This task preserves that canonical-row policy: it does not claim packed-order
parity for noncanonical/repeated markers or replace the prior delay policy.
No decoder/sequencer edit or new blanket effect acceptance is included.

RecalculateAllVolumes scans EVERY driver slave. The final primary mix uses
Song.GlobalVolume for foregrounds and disowned NNA tails alike; it is not a
captured channel gain. Accordingly one private player gain is initialized
from the already validated header.globalVolume. State exposes globalVolume
lazily after an actual write, preserving V/W-absent public state exactly.
The existing per-tick output globalVolume now carries the current value; the
renderer replaces its initial defaults.globalVolume with that value before
updating ALL live mixer incarnations. It does not multiply the original
header again. No per-voice global field is captured or reconstructed.

Existing M/N differs intentionally: channel memory and current foreground are
updated, while departing/older NNA continue/off/fade voices retain captured
channelVolume. V/W changes their common final gain without rewriting those
fields, note volume, sample/instrument gain, RV/PPS/RP, pitch, envelopes, fade,
identity, sample cursor/direction, release or generators. Future triggers use
the then-current global stage. G retains its supported incarnation and then
accepts V/fine W. No random draws are added.

Rounding remains the emulator's established arithmetic:
volumeQ16=trunc(noteVolume*envelopeValue*fade/64). Divide by64*65536;
multiply sampleGlobal/64*instrumentGlobal/128 (RV0), or the existing signed
primary RV combined gain/128; then channelVolume/64 and currentGlobal/128.
The mixer multiplies sample/128, pan, mixVolume/48 and the existing optional
ramp; output becomes Float32, with optional renderer gain afterward. No new
early integer division, per-voice saturation, double gain or mixer edit.
This composes existing stages rather than claiming the primary full mixer's
sequential shifts and rounding.

After an actual global write, global attenuation is excluded from integer
silent-background retirement. Temporary V00 must preserve NNA cursors and
allow later unmute; the remaining existing note/channel/sample/instrument/
envelope/fade retirement arithmetic still applies. Before any such write,
the previous initial-header silence calculation is preserved exactly, even
for initial global0. This explicit policy preserves full disabled behavior
while allowing an initially silent header to be raised by V. Foregrounds at
zero and backgrounds muted only by global gain continue stepping and reach
physical sample ends normally. The port's allocator/driver and libxmp's
virtual-volume silence policies are not a full-player lifetime oracle here.

Prior G/DCT/PPS/RV premutation refusals remain, including proposed/prior
PPS/RV/DCT portamento, unsupported DCT/NNA and DCT+PPS/swing, instrument-only
and special-note+instrument cases. S00/S92..9F and Q remain refused. No stale
unsupported fixture needed migration. Only effects, necessary player state,
and necessary renderer transport changed; mixer/sequencer/BASS stayed intact.

## Validation and recovery

Run Node24.18.1 node test/test-it-global-volume-6020.cjs. Its moduleBytes()
regenerates authored-cc0.it and compressed samples. Tracked tests never read
scratch. Evidence is scratch/runs/it-global-volume-20261214T6020/.

- 396288 vectors compare unmodified pinned InitCommandV/W/CommandW and
  RecalculateAllVolumes compiled as C: all256 bytes, all129 initial volumes,
  tick0/1/2 and next-row V00/W00. Exact recalculation visits three driver
  slaves equally. Storage/InitNoCommand stubs isolate arithmetic; this is
  not a native whole-player PCM comparison.
- 114688 independent vectors cover all256 W bytes, boundary volumes, speed1/3,
  foreground/no voice and eight flag combinations. Literal player gain,
  channel memories, voice identity/age/cursor and stereo PCM precede hashes.
  Fine/coarse/FF/no-op memory, V0/128/all oversized bytes, sequential clamps,
  simultaneous channels, muted commands, M/N/RV/PPS/envelope/G/fade composition
  and nondefault header without double gain are tested.
- Continue/off/fade NNA tails keep captured M/N gains and identical identities,
  envelopes, fade and cursors to OFF; the whole mix scales by the common gain.
  Temporary zero preserves all tails, restoring maximum restores amplitude;
  future voices and finite physical sample ends behave normally.
- Sixteen meaningful production mutants must be RED: direction, scale, FF
  priority, coarse/fine tickphase, recall/cross-channel memory, oversized V,
  literal mute, premature gain division, double gain, foreground-only scope,
  missing renderer transport, global-zero lifetime and both tick ordering cases.
- Exact owned implementation-hunk reversion in all three source files makes
  the SAME saved IT UNSUPPORTED and semantic RED; finally restores exact
  source SHAs and PCM hash. No foreign hunk is touched.
- 192 V/W-absent cases compare actual Git7eac236ecd6 effects/voice/renderer:
  eight flags, four NNAs, ramp on/off and initial global0/95/128 retain exact
  full state/events/PCM/all three RNG streams, including M/N and RV/PPS/RP.
- ONE vs uneven chunks including0, reset/stop/restart, B00 repeat preserving
  W/gain, and live-NNA saved-frontier seek agree on PCM/events/full state.
  CommonJS and VM UMD pass; VM UMD is not a browser run.
- All21 prior IT suites plus this suite, mixer/stream/worklet, BASS ramp DSP/
  renderer and check-load-pe-callers pass. Checked-PE public BASS submits the
  same PCM as the renderer and differs from same-notes OFF/Vmute-max/Wcoarse-
  fine-memory controls, with simultaneous channels and live NNA voices.
  Restart/live-NNA audio snapshot/stop/free lifetime and existing public music,
  periodic/random/DCT/PPS/RV/pan/P/M/N regressions pass.
- Node24 PATH flock /tmp/wine-build.lock bash tools/build.sh passes on the
  shared tree. The retained Wasm is03c8064e52a49fa96a939825ea9cbfafcf31c344cc96c06c1bf0639314babf8a,
  2842262B. This is not a clean-module, Windows, CI or performance claim.
  Twenty-three retained Win98 oracles are unchanged.

First authored failures are retained: the trace helper included padded rows,
and the fourth incarnation's age expectation used the wrong trigger tick.
Both were corrected in the test; no production arithmetic was changed to
accommodate them. Fresh scopes pass; no unexplained runtime failure or
automatic-review rejection occurred.

Native scopes use maintained native-owned-command/supervise, fixed deadlines,
fresh exclusive outputs, actual outer exit and both EOFs. All tracked native
PIDs are absent afterward; no Workers exist, so Worker exits/joins are zero.
Public admission checks disk/RAM and takes any two free slots all-or-none with
nonblocking flock, releasing them on closure. Tracking is sampled rather than
universal custody proof. Git plus own patches recover source; exact tested
module, unique input, primary pins and bounded compressed logs are retained.
SHA/length manifest is verified and result.json is last. Publication is one
strict normal pull/push attempt; a foreign blocker is retained without repair,
stash/reset/rebase/retry/alternate publishing. Other owners, physical zzz1a/
zzz2 and frozen/parked/rejected scopes are untouched. No remote box was made:
box id/state/expiry/create/delete/stop receipt/watchdog are all null.

## Reference license notices

Independent behavioral observations credit it2play and libxmp. Complete notices:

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
