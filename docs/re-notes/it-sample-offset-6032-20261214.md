# IT ordinary-note sample offset, 6032 (2026-12-14)

Oxx now reaches voice creation, decoded PCM and checked-PE public BASS through
the existing start-only mixer cursor. This is Windows98 emulator audio
compatibility using authored IT modules. No original games, Pocket Tanks,
listening, browser, Wine or Windows reference run. No historical proprietary
BASS, full IT integer mixer, CI or performance parity claim.

## Primary contract, established before production edits

All nine reference/license SHA256 and length pins were verified before editing
production. Exact raw URLs/bytes are retained in
scratch/runs/it-sample-offset-20261214T6032/references.json.

- Jeffrey Lim [ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT)
  defines Oxx in samples: xx*256, with twice that byte displacement for16-bit
  PCM. Out-of-range offsets are ignored with Old Effects off and start at the
  end with Old Effects on. Raw wiki57898B, SHA256
  ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289.
- Pinned [it2play InitCommandO/InitNoCommand](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_m_eff.c)
  resolves per-host O memory, zero recall, note/instrument gating and clearing
  both fractional cursor words. It calls InitNoCommand BEFORE setting position.
  Source40272B, SHA256
  343ecd0921a1ef30415af811dcd8efc7f61efc0b594903ea25ddfa4911aa5f1f.
  [GetLoopInformation](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c)
  and InitNoCommand11 select the active loop endpoint before O: unreleased
  sustain first, normal loop second, physical length otherwise. At or beyond
  that endpoint Old Effects clamps to end-1; otherwise the new note remains
  at its already initialized zero. Source57990B, SHA256
  b69602a608edf0c9124aa19559b31b6e55bf7c2531c29dadbb672d7a1504e273.
  BSD3 LICENSE1556B, SHA256
  b40a9de721a773d5ec4673da310e44d6d3ca3ca7941ebe6ab6f185d3c5f9ba3b.
- Pinned MIT [libxmp read_event_it](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/read_event.c)
  and [effects.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/effects.c)
  corroborate per-channel O00 memory, samples rather than raw-byte scaling,
  note gating and Old Effects distinction. Its high-offset and loop/end
  handling is not substituted for the primary active-endpoint rule above.
  read_event43416B SHA256
  f0ea35e492a33fc415a737ee7e6a0bea28735e0efc1f4fc68f94fe6c240c184c;
  effects28534B SHA256
  232b96cca9f830ba73cfeb64709c1738ec7ca69e6d21dffd558d419126abdb06.

## Bounded contract and ordering

The supported decoder remains signed8 mono IT214 compression, including its
existing IT215-compatible-header subset. O's unit is one decoded sample frame,
independent of noteMap pitch, C5 tuning, rate or compression. 16-bit mono,
8-bit stereo and16-bit stereo remain explicit UNSUPPORTED at decode, before
PCM allocation. Their flags are tested as negatives; no fake format conversion
or claimed multiformat playback is introduced.

O01..FF remembers a byte independently on each channel. O00 recalls that byte;
a first O00 recalls zero. Note-less O updates memory but never repositions an
existing voice. Special off/cut/fade without an instrument runs the existing
lifecycle and remembers O, without applying an offset. Suppressed commands
neither remember nor trigger. Ordinary notes WITHOUT O start at zero even if
memory exists. A later O00 with a new note uses the retained byte, including
with a new instrument/sample. An unmapped note remembers O but preserves the
old voice without adding offset metadata. Linear and compatible-G flags do
not change ordinary O math; Old Effects alone changes endpoint fallback.

Effects validates the entire row first. O+volume-column G and O with an
instrument-only/special-note+instrument combination refuse before any row
channel allocates, changes memory or draws RNG. SAx high offset and Q retrigger
remain UNSUPPORTED. Instrument-only behavior and retained-voice G/O combined
ordering in the primary source are outside this coherent ordinary-note subset.
Existing G/L/volume-G, DCT, PPS, RV, S00 and S92..9F boundaries are preserved;
there is no blanket effect acceptance or new G policy. Ordinary O followed on
later rows by an already supported G keeps its existing incarnation/cursor;
G combinations with prior/proposed PPS/RV/DCT continue to refuse.

The row owner resolves the incoming instrument and mapped sample, checks its
active endpoint, then attaches a scalar sampleOffset only to that new voice.
This happens after selection and before output, without copying to departing
or older NNA voices. Effects stores lazy channel memory in its existing row
pass, so trigger resolution reads the old memory or the explicit current byte
without a second stateful pass. New voices start forward, unreleased, with
integer offset/fraction0; the existing renderer supplies cursor ONLY on
startVoice, never updateVoice. Metadata is the immutable starting position,
not the live cursor or samplePosition (which remains physical-end reporting).
The standalone raw-state API still inventories O without playing it.

Mixer, decoder, sequencer and BASS code are unchanged. Existing bounded loop
normalization, upper-end repeat, nearest floor(cursor+.5), physical guard,
double per-frame cursor stepping, fractional C5-period tuning and sample end
reconciliation are unchanged. Prefix before loop start still plays once. New
O offsets already respect the active endpoint; they do not modulo-wrap an
out-of-range request. Sustain release later hands the current cursor and
direction to the existing normal-loop/physical-end logic. No reset framework,
second advance, position update, RNG draw, timestamp or host-time dependence
is introduced. Rounding, clocks, V/W global gain and M/N captured gain policies
remain those documented by4284/4308/5972/6008/6020.

## Validation and recovery

Use Node24.18.1, node test/test-it-sample-offset-6032.cjs. Its moduleBytes()
regenerates authored-cc0.it and compressed sample markers. Tracked tests never
read retained runs. Evidence is scratch/runs/it-sample-offset-20261214T6032/.

- 184320 compiled unmodified pinned InitCommandO C vectors cover all256
  remembered bytes, O00/O01/OFF, ten sample/loop endpoint edges, all eight
  flag combinations and fresh/retained/no-note gates. InitNoCommand is an
  explicitly identified storage/lifecycle stub. This isolates O arithmetic,
  memory and fraction clearing; it is not native whole-player PCM parity.
- 102400 independent vectors test all256 remembered bytes, endpoint edges,
  channels and flag combinations. Literal known PCM markers distinguish
  OFF/O00/O01/O02/OFFhex. First index, exact integer start/fraction, cursor,
  direction, C5 step, mapped pitch and forward/bidirectional loop phase are
  asserted before signal comparisons. Physical end, release, sustain, silent
  foreground, NNA cut/continue/off/fade and voice reuse retain lifecycle.
- Thirteen production mutants must be RED: unit, recall, channel memory,
  O00 erasure, endpoint equality, Old Effects, normal/sustain endpoint,
  sample-selection ordering, missing transport, double advance, metadata copied to old NNA and G boundary.
  Tests were strengthened when copy/G-boundary mutants initially survived;
  retained failed scopes document those missing assertions.
- Exact three-file owned implementation reversion makes the SAME saved IT
  UNSUPPORTED and the semantic suite RED; finally restores exact source SHAs
  and PCM. 192 actual c5dd7344284 O-absent cases retain exact full state,
  PCM/events and all three RNG histories across flags/NNAs/ramp/header gains.
- ONE vs uneven chunks including0, repeated ticks, reset, stop/restart,
  B00 repeat and live-NNA frontier reconstruction agree on PCM and state.
  CommonJS and VM UMD pass; the VM test is not a browser run.
- All22 prior IT suites plus this suite, mixer/stream/worklet, BASS ramp
  DSP/renderer and check-load-pe-callers pass. No stale unsupported fixture
  required migration. Checked-PE public BASS submits the same PCM as the
  renderer, differs from OFF/O00/O01/OFFhex controls, and covers finite end,
  forward/sustain/bidirectional loops, restart, snapshot and stop/free lifetime.
  Existing public BASS music/ramp/periodic/random/DCT/PPS/RV/pan/P/M/N/V/W
  regressions pass. Tests use actual public x86 calls and captured submissions.
- Node24 PATH flock /tmp/wine-build.lock bash tools/build.sh passes on the
  shared tree; the module SHA/length and relevant shared diffs are retained.
  This is not a clean-module, Windows, CI, browser or performance result.
  Twenty-three retained Win98 oracles are unchanged.

Initial authoring failures (private serial inspection and nonexistent snapshot
helper) and two surviving mutants are retained. Corrected fresh scopes pass;
no automatic-review rejection occurred. Native scopes use maintained
native-owned-command/supervise, fixed bounds, fresh exclusive outputs, actual
outer exit/both EOF and tracked PID absence. No Workers exist in these scopes.
Public admission checks free disk/RAM and takes any two free weighted slots
all-or-none with nonblocking flock, releasing on closure. Tracking is sampled,
not universal custody proof. Git plus own patches recover sources; unique
input, tested module, raw reference/license pins, bounded gzip and SHA/length
manifest are retained. result.json is last. Publication is one strict normal
pull/push attempt; a foreign blocker is retained without repair or retry.
No remote box was created: id/state/expiry/create/delete/stop receipt/watchdog
are all null. Foreign owners, physical zzz1a/zzz2 and frozen/rejected/parked
scopes remain untouched.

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
