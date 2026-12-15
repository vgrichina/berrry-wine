# IT pan commands, 5984 (2026-12-14)

Authored IT audio compatibility for the Windows 98 WebAssembly emulator.
X00..FF, S80..8F, S90 and S91 run through voice state, stereo PCM and public
BASS. S92..9F remain explicit refusals. No original games, Pocket Tanks,
listening, browser, Wine or Windows reference run was used. This is a scoped
emulator contract, not historical IT or proprietary BASS output parity.

## Primary references and deliberate differences

References were pinned, SHA/length verified and licenses retained before the
implementation. `scratch/runs/it-pan-commands-20261214T5984/references.json`
holds all URLs, sizes and SHA-256 values. Relevant primary material:

- [Jeffrey Lim ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT),
  57898 bytes, SHA256 ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289.
  The rough pan/default/PPS and envelope descriptions do not define every
  command's byte scale or reserved subcommand behavior. Historical reference,
  attributed rather than incorporated implementation source.
- [it2play it_m_eff.c at 4ff2781db8e782a47625f676ab5df62e39367278](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_m_eff.c),
  40272 bytes, SHA256 343ecd0921a1ef30415af811dcd8efc7f61efc0b594903ea25ddfa4911aa5f1f.
  InitCommandX, InitCommandX2, InitCommandS and InitNoCommand establish the
  rounded position, channel/foreground writes, ignored S90 and S91 surround.
  CommandS handles later-tick cut/delay, not pan. it_music.c at the same pin
  supplies allocation/defaults/PPS/envelope/RNG ordering; its 57990 bytes hash
  b69602a608edf0c9124aa19559b31b6e55bf7c2531c29dadbb672d7a1504e273.
- [libxmp it_load.c at 5c63c2f7809dc6f17342df738a3dde5ca65221c9](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/loaders/it_load.c)
  maps IT X directly to FX_SETPAN, S8n to n*16, S90/S91 to surround off/on,
  and S9E/S9F to forward/reverse extensions. [effects.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/effects.c)
  clears RP and surround at FX_SETPAN; FX_SURROUND changes surround alone.
  effects.c: 28534 bytes, SHA256 232b96cca9f830ba73cfeb64709c1738ec7ca69e6d21dffd558d419126abdb06.
  Pinned read_event.c/player.c supply the existing RP/NNA/envelope policy.

The IT X operand is **00..FF**. X80 is center, XA4 is a position, and XFF
is the right endpoint. The X00..80 plus XA4-surround convention is a different
tracker command dialect; imposing it on these IT files would be incorrect.
The implementation follows it2play command positions: floor((X+2)/4) in the
0..64 domain, then multiply by four and cap at255 for the existing adapter.
X01 remains0; X02 becomes4; X7E..81 become128; XA4 becomes164; XFE/FF become255.

S8n first replicates its nibble (n*17), then uses the same primary rounding.
The literal adapter positions for S80..8F are:
0,16,36,52,68,84,104,120,136,152,172,188,204,220,240,255.
This deliberately differs from libxmp's n*16 and from an invented n*4 rule.
S90 is a **valid ignored command**, including leaving existing surround on,
following it2play's val==1 guard. S91 installs surround. No assertion is made
that every player agrees: libxmp S90 disables surround. S92..9F are refused,
including forward/reverse extensions; reserved bytes are never silently
accepted merely because their high nibble is9.

## Supported emulator contract and boundaries

Pan is immediate on tick0, without X/S8/S9 parameter recall. X00 and S80 mean
left, not previous nonzero operands. The primary shares S memory and recalls
S00; libxmp instead resolves S00 at pattern-load time. The existing sequencer's
explicit S00 ambiguity refusal is preserved; this task does not introduce a
partial S-memory implementation. Out-of-byte, negative, fractional or nonfinite
parameters are INVALID in direct input, before note allocation or RNG draws.
Reserved S9 commands are UNSUPPORTED before mutation.

Existing note allocation, enabled instrument/sample defaults, PPS, RV and RP
run first, including the established next-RP copy to a departing NNA voice.
Existing volume-column pan runs in the row owner. X/S8/S91 then override the
current foreground base and channel default, before envelope evaluation. The
main command therefore wins when the volume column also sets pan. Positional
pan clears surround and resets the current voice's RP offset; it overrides
that incarnation's PPS offset without changing the instrument PPS descriptor.
S91 stores center128 plus surround=true and clears RP on the current voice.
That center is the adapter representation of primary PAN_SURROUND, not a pan
position copied from the previous voice. Both primary Pan/PanSet are replaced;
our existing post-envelope RP policy remains separate. Unlike libxmp's
surround-only handler, our explicit S91 clears the foreground RP offset.

An enabled pan envelope still shapes a positional base; explicit pan does not
reset its position or flags. Surround bypasses positional gain in the mixer:
left=+1/2, right=-1/2 before other existing gains, versus centered +1/2,+1/2.
The existing renderer retains mono/separation behavior. There are no new draws
or new streams. A newly allocated trigger still draws its existing RV/RP even
when its explicit pan immediately overrides RP. Commands alone, inspection,
PCM pulls and chunk boundaries add no draws. No command field/state is added
when there are no X/S8/S9 commands.

Only the active foreground and that host channel's default change. Note-less
pan changes channel memory even before its first voice or after physical sample
end. A future key starts with this channel default, then reapplies any enabled
instrument and sample defaults. PPS is recomputed for the new incarnation,
without accumulating the old offset. An unmapped note retains its voice; a pan
command in that row still runs. Other channels and older NNA tails keep their
base/surround/envelope/cursor. The immediately departing NNA voice receives
only the existing next-RP copy, never the incoming explicit pan. All four NNA
policies retain their previous lifetime, gain, release and fade behavior.

Volume-column G can coexist with main X/S8/S9; the existing target early return
still reaches the later effect stage without allocation or new trigger draws.
Compatible/incompatible G with PPS, RV or DCT retain the existing explicit
premutation refusals. Ordinary DCT=0 RV+PPS/all-NNA support from a602d5215 is
unchanged. DCT+PPS, DCT+swing, unsupported DCT/NNA and G/DCT combinations remain
refused. Instrument-only and special-note+instrument lifecycle combinations
remain explicit refusals, including alongside a pan command. Ordinary keyed
instrument/sample changes remain supported and select their own defaults.

## Validation and recovery

Run `node test/test-it-pan-commands-5984.cjs` with Node24.18.1. Its exported
moduleBytes() regenerates authored-cc0.it and compressed samples. No tracked
test reads retained runs. Only lib/it-voice-effects.js needs implementation
changes: the existing sequencer already transports these commands, and the
voice row owner, renderer, mixer and public BASS transport need no changes.
The only old-test migration replaces three obsolete PPS X/S8/S91 refusals
with reserved S92/S9E/S9F refusals, preserving genuine negative coverage.

Evidence is in `scratch/runs/it-pan-commands-20261214T5984/`:

- Literal pan/base/surround/default/RNG assertions and literal stereo PCM
  precede signal comparisons. Every X operand, all sixteen S8 operands,
  S90/S91, every remaining S9 refusal, invalid parameters, odd rounding,
  mono/sample mode, moving envelopes, same-row defaults/PPS/RV/RP/volume pan,
  NNA tails, channel scope, keyed new samples, instrument-only refusals,
  no-voice/physical-end/unmapped/suppressed behavior and G are covered.
- reference-check.cjs compiles the **unmodified** pinned X/X2 functions and
  S8/S9 blocks with small storage/stub definitions. 548 active/inactive
  command vectors agree with the emulator adapter. This isolates command
  arithmetic and writes; it is not full native player or PCM parity.
- Twelve production mutants must be RED: scale, right endpoint, rounding,
  S8 scale, surround, S90 meaning, zero memory, default memory, RP reset,
  foreground/channel scope, departing base copy and row ordering.
- Exact entire owned implementation-hunk reversion makes the SAME saved IT
  return UNSUPPORTED and the semantic suite RED; finally restores exact
  source SHA and original PCM SHA.
- 64 no-pan cases compare actual Git a602d5215 effects source with the new
  source: eight compatibility flags, four NNAs, ramp on/off, PPS/RV/RP,
  periodic/random sample vibrato, envelopes and gains. PCM, events and
  complete state/RNG are identical, with no fields excluded.
- ONE vs uneven pulls including zero, reset, stop/restart, B00 repeat and
  saved-frontier seek agree on PCM, events, full state and all three RNGs.
  CommonJS and VM UMD run without launching a browser.
- All18 prior IT suites plus the new suite, periodic/random/NNA/G/C5/PPS/RV/
  DCT/mixer/stream/worklet/BASS-ramp regressions and check-load-pe-callers
  pass. Node24 PATH flock /tmp/wine-build.lock bash tools/build.sh passes
  on the shared tree; this is not clean-main or CI validation.
- Checked-PE public BASS submits the renderer's stereo PCM, differing from
  OFF, fixed left, fixed right and surround controls with identical notes,
  instruments, volumes and rows. Restart is exact. A live-NNA snapshot
  reproduces subsequent PCM and the audio digest; stop resets voices/draws
  and free releases the module and host audio resources. Existing public
  memory/file/TID/queue/music/ramp/periodic/random/DCT/PPS/RV gates also pass.

First authored failures are preserved: a literal expected PCM pair omitted
the fixture's existing combined instrument/RV gain; two hand-entered RP
expectations assumed different draws even though seed1's first three draws
all quantize to-6 at RP13; and the old PPS suite still expected newly supported
commands to refuse. Corrected fresh scopes pass. The expanded NNA vectors
use a seed giving distinct 7/-6/7 offsets. A read-only metadata check also
compared a three-field pin to an older four-field record containing
matchesBaseline; explicit SHA/length comparison corrected that assertion.
None was an unexplained guest failure or automatic-review rejection.

Runtime/public/cause completion receipts and publication status are recorded
in result.json, written after all evidence. Failed authored scopes are retained,
not reused. No Windows oracle is generated; all23 retained oracle files remain
SHA/length unchanged. Supervision records actual outer exit, both EOFs,
PID/start retirement and zero Workers where none were created. Guest gates
require disk/RAM admission and any two free slots acquired all-or-none with
nonblocking flock. No remote box is created: box id/state/expiry/create/delete/
stop receipt/watchdog are all null. No original-game/listening/browser/Windows/
CI/performance parity or universal process-custody claim is made.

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
