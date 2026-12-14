# IT duplicate checks, 5948 (2026-12-14)

Ordinary instrument-mode triggers now support DCT note/sample/instrument with
DCA cut/off/fade when that instrument's NNA is **continue**. This is authored
IT audio compatibility through voice state, PCM and the checked-PE public BASS
path. No original game, Pocket Tanks, listening, browser, Wine, Windows,
performance, CI, or proprietary BASS parity observation was made.

## Supported contract and explicit boundary

DCT=0 retains its previous behavior and PCM, independently of dormant DCA.
For DCT=1..3 the incoming instrument must have NNA=1. The old foreground is
first detached by its existing NNA. The duplicate scan then visits live
backgrounds, including that just-detached foreground, before allocating the
new sample incarnation. Eligibility requires the same host channel AND the
same instrument. Other channels, other instruments using the same sample,
and physically ended voices are excluded. Silent logical foregrounds remain
eligible until detached; existing released/fading backgrounds remain eligible.

- Note DCT compares raw pattern keys, not mapped pitches. Two different keys
  mapped to one pitch are different notes for this check.
- Sample DCT compares resolved keyboard-map sample indices, not raw keys or
  instrument numbers. Unmapped notes preserve the old voice without a scan.
- Instrument DCT matches every eligible voice regardless of key/sample.
- Cut ends each match with reason duplicate-cut and frees slots before new
  allocation. The slot may immediately acquire a new serial identity.
- Off uses the existing pinned-libxmp virtual-envelope release: immediate
  envelope release, no key-off sustain delay, no new sample-sustain release.
  Fade enables the existing fade counter without releasing the envelope.
  Preexisting release/fade flags are retained; neither action rewinds a tail.

Each match receives the **incoming** instrument's DCA; sample/instrument
selection occurs first. Nonmatches keep their lifecycle. New voices start
unreleased at full fade, except the already documented carry behavior.
The existing explicit slot ceiling refuses exhaustion instead of stealing.
Duplicate scanning adds one worst-case maxVoices scan per command to the
reserved tick work budget; a too-small work request yields without mutation.
Random-pan and random-sample generators, draw order and seeds are unchanged.

DCT with NNA cut/off/fade remains UNSUPPORTED. G/L/volume-column G with a DCT
foreground or proposed instrument also remains UNSUPPORTED, including
compatible G and instrument-only G. These ambiguous combinations refuse
before channel memory, voice allocation, envelopes or RNG mutation. Enum
validation rejects DCT outside 0..3 and DCA outside 0..2 at descriptor setup.
Existing instrument-only/special-note+instrument and Q refusals remain.
Other unsupported instrument controls are checked before DCT state changes.
This is a coherent NNA-continue subset, not complete IT lifecycle emulation.

## Primary and pinned independent sources

[Jeffrey Lim ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT)
defines the DCT/DCA enums and note keyboard mapping. It does not fully specify
voice scope, allocation or portamento ordering. Its retained raw wiki text is
57898 bytes, SHA-256 ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289;
attributed historical reference material, not copied implementation code.

[it2play it_music.c at 4ff2781db8e782a47625f676ab5df62e39367278](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c)
(BSD-3-Clause) supplies AllocateChannel, DuplicateCheck and
AllocateChannelInstrument. It disowns the foreground, applies its NNA, then
checks disowned voices on the same host channel and instrument. Non-MIDI note
matching uses RawNote; sample matching uses the translated sample. It has an
additional prior-DCA eligibility guard and clears a matched off/fade voice's
DCA to avoid repeatedly selecting it. Those details and driver-dependent cut
allocation differ from libxmp outside this supported subset. It also releases
sample sustain for OFF, unlike our existing virtual-envelope policy.
Source: 57990 bytes, SHA-256 b69602a608edf0c9124aa19559b31b6e55bf7c2531c29dadbb672d7a1504e273.
License: 1556 bytes, SHA-256 b40a9de721a773d5ec4673da310e44d6d3ca3ca7941ebe6ab6f185d3c5f9ba3b.

[libxmp virtual.c at 5c63c2f7809dc6f17342df738a3dde5ca65221c9](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/virtual.c)
(MIT) supplies check_dct/setpatch before allocation. In the NNA-continue subset,
its channel/instrument/key/sample matching and cut/off/fade actions establish
the supported contract. Its other-NNA overrides differ from it2play, so those
combinations remain refused. Its mutable virtual action can also be overwritten
by a later nonmatching trigger. This renderer instead retains released/fading
state, consistent with the primary source's persistent slave flags; the C
comparison below verifies isolated transitions, not libxmp multitrigger parity.
Source: 13731 bytes, SHA-256
0e27416de322348726920f14b12a26c99727e32d65e91043f2bf56f2793bfa91.

Pinned [read_event.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/read_event.c)
shows G same-sample/compatible paths that avoid setpatch, instrument-only
synthetic key selection and different-sample G disabling DCT and current NNA.
These are reasons to retain G refusal here rather than infer behavior from
option names. Pinned [player.c](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/player.c)
process_volume treats VIRT_ACTION_OFF as envelope release, and
VIRT_ACTION_FADE as fade, independently of NOTE_SAMPLE_RELEASE. That is the
existing renderer NNA policy reused by DCA. The pinned IT loader maps wire
DCA 0/1/2 to virtual actions 0/2/3. All raw URLs, sizes and SHA-256 pins,
including headers and loader, are in references.json. No native full player,
proprietary BASS or Windows oracle was run. An attempted COPYING URL was 404;
virtual.c's complete MIT notice is retained below instead.

## Validation and recovery

Evidence: scratch/runs/it-duplicate-check-20261214T5948/. Restore this commit's
five explicit paths; use Node 24.18.1; run
node test/test-it-duplicate-check-5948.cjs. Its moduleBytes() regenerates the
retained authored-cc0.it, including all compressed sample data. No tracked
test reads retained runs. There is no decoder/framework rewrite or change to
it-renderer.js or it-voice-effects.js.

- All nine DCT/DCA pairs have matching/nonmatching semantic assertions before
  signal comparisons. Coverage includes raw/mapped keys, sample maps, channels,
  instrument changes, detached foregrounds, released/fading tails, physical
  sample ends, silent foregrounds, overlap identities, slot reuse/exhaustion,
  duplicate-cut/sample-end/silent-background reasons and envelope/fade values.
- DCT OFF PCM differs from each active action; cut/off/fade signals differ.
  ONE versus uneven pulls (including zero), reset, stop/restart, B00 repeat,
  ramp on/off and BASS saved-frontier reconstruction are deterministic.
- Eight production mutants are RED: mapped-note matching, wrong sample,
  missing channel/instrument scope, foreground ordering, cut as fade,
  key-off/sample-release instead of virtual OFF, and missing fade.
- Extracted **unmodified** pinned C check_dct compiles and agrees with 126
  renderer state vectors across match/nonmatch scope and all nine actions.
  Extracted primary DuplicateCheck compiles and independently agrees with
  144 selection vectors. Stubs supply only state/storage and resetvoice;
  these are isolated function checks, not full-player playback or PCM oracles.
- Exact own guard hunk reversion makes the SAME saved IT refuse UNSUPPORTED
  and the semantic suite RED. Finally restores exact source SHA and PCM hash.
- All 16 IT suites, periodic 5920's three waveforms/seven mutants/eight frozen
  OFF hashes, random-sample 5936, NNA, portamento, C5, silent foreground,
  renderer, PCM, voice/worklet, stream-resume, mixer, ramp DSP/renderer and
  check-load-pe-callers pass. Two stale refusers were minimally migrated:
  the state suite removes valid dct1 from its later-stage controls; the NNA-pan
  suite keeps its DCT refusal by explicitly selecting unsupported NNA-off.
- Checked-PE public BASS existing memory/file TIDs1..16/PCM/queue/snapshot/
  lifetime and ramp suites pass, as do periodic/random sample public suites.
  New DCT public fixtures exercise all three actions with actual submitted
  PCM versus OFF, restart equality, snapshot PCM/digest reconstruction with
  live released/fading duplicate tails plus a live nonmatch, stop and free.
- Node24 PATH flock /tmp/wine-build.lock bash tools/build.sh passes. The shared
  WASM hash is recorded; no clean-main, CI or historical-parity claim follows.

First failures are preserved: a bad sustain-position expectation, a comparison
channel killing its own duplicate, and an overbroad public tail assertion
which incorrectly expected the nonmatching tail to release too. The public
assertion's scope exited 1 with both EOF and tracked PID absence; a fresh
corrected scope passed. No endpoint/deadline was reused or extended.
Every supervised scope records actual exit and both pipe EOFs. There were no
Workers, hence no Worker joins. Public admission takes any two free emulator
slots all-or-none with nonblocking flock, with disk/RAM checked before launch;
closure releases both. Native process tracking is sampled, not universal
process-custody proof. No remote box was created: id/state/expiry/create/delete/
stop receipt/watchdog are all null. Foreign WIP and parked/frozen/rejected
scopes remain untouched. Single strict normal pull/push is recorded separately;
the known foreign host-imports WIP may block publication without repair.

## Reference license notices

Independent behavioral observations credit both projects. Complete notices:

Extended Module Player
Copyright (C) 1996-2025 Claudio Matsuoka and Hipolito Carraro Jr

Permission is hereby granted, free of charge, to any person obtaining a
copy of this software and associated documentation files (the "Software"),
to deal in the Software without restriction, including without limitation
the rights to use, copy, modify, merge, publish, distribute, sublicense,
and/or sell copies of the Software, and to permit persons to whom the
Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.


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
