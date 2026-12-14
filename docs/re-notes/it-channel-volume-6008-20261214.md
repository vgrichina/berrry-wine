# IT M/N channel volume, 6008 (2026-12-14)

Windows98 WebAssembly emulator audio compatibility, using authored IT modules
and checked-PE public BASS only. No original games, Pocket Tanks, listening,
browser, Wine or Windows reference run. No proprietary BASS or historical
whole-player PCM parity claim.

## Primary references and arithmetic

Before implementation, all primary files and full licenses were verified by
SHA-256 and length against retained pinned sources. URLs, lengths and hashes
are recorded in scratch/runs/it-channel-volume-20261214T6008/references.json.

- [Jeffrey Lim ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT)
  defines independent sample, instrument, note, channel, global and envelope
  volume stages. Retained raw wiki: 57898 bytes, SHA256
  ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289.
- [it2play effects at 4ff2781db8e782a47625f676ab5df62e39367278](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_m_eff.c)
  supplies InitCommandM2, InitCommandM, InitCommandN and CommandN: 40272 bytes,
  SHA256 343ecd0921a1ef30415af811dcd8efc7f61efc0b594903ea25ddfa4911aa5f1f.
  The same pin's it_music.c initializes host volume from the header, copies
  it into newly allocated slaves and distinguishes foreground/disowned slaves:
  57990 bytes, b69602a608edf0c9124aa19559b31b6e55bf7c2531c29dadbb672d7a1504e273.
  BSD3 LICENSE: 1556 bytes,
  b40a9de721a773d5ec4673da310e44d6d3ca3ca7941ebe6ab6f185d3c5f9ba3b.
- [libxmp effects at 5c63c2f7809dc6f17342df738a3dde5ca65221c9](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/effects.c)
  also ignores oversized M, but resolves FF with high-F priority and handles
  other two-nonzero N values differently. 28534 bytes,
  232b96cca9f830ba73cfeb64709c1738ec7ca69e6d21dffd558d419126abdb06.
  Its loader maps M/N to track-volume effects; read_event/player retain the
  established emulator envelope, NNA, random-pan and silent-background policy.

The contract follows **it2play M/N arithmetic and foreground scope**:

| Operand | Tick zero | Later ticks |
| --- | --- | --- |
| M00..40 | Set literal channel gain 0..64 | No operation |
| M41..FF | Valid ignored byte | No operation |
| N0x, x=1..15 | No operation | Down x |
| Nx0, x=1..15 | No operation | Up x |
| NxF, x=1..15 | Up x | No operation |
| NFx, x=1..14 | Down x | No operation |
| Nxy, x/y=1..14 | Remembered no-op | No operation |
| N00 | Recall independent channel N byte | Recalled operation |

Zero-nibble cases take priority over fine cases, so N0F/NF0 are coarse and
have no effect at speed1. Low-F wins at NFF: fine UP15 on tick0. Every actual
write clamps to0..64. Old Effects, compatible-G and linear flags do not alter
these rules; N does not borrow D's tick0 coarse15 exception or P's direction.
Other two-nonzero bytes are implemented remembered no-ops, not blanket
acceptance of an unknown effect. Invalid nonbyte/noninteger direct operands
still fail before allocation, instrument changes or RNG draws.

## Channel, incarnation and PCM contract

The existing voice-state initializer reads the header channel volume into
channel.volume; allocation copies that into voice.channelVolume. These are
already copied by public state and reconstructed by deterministic frontier
replay. M/N now updates the live channel value and only its current nonended
foreground slave. N reads the host channel value, including when a stale
foreground contains another gain. Note-less/no-voice commands update memory
without allocation. Physical-ended incarnations remain untouched; subsequent
notes capture the new channel gain. Silent foregrounds still take updates.
M00 is literal mute, never recall. M and notes/default volumes do not clear N
memory. Empty rows stop sliding; repeat preserves memory, reset/stop-restart
clears it. N memory is lazy, independent of D/E/F/G/H/P and other channels.

Primary scope proof is the single SlaveChnPtr write in InitCommandM2, not a
scan of slaves by host number. AllocateChannel/InitPlayInstrument copy host
ChnVol into the new slave after disowning the previous one. Thus current-row
note/default/RV initialization occurs before M/fine N: the new foreground is
updated, while the departing and older continue/off/fade NNA voices retain
their captured gain. No new gain is retroactively applied to all tails.
Supported volume G keeps its incarnation and then accepts the M/N gain;
its established G memory/timing remain unchanged. Q retrigger stays refused.

No renderer/mixer or voice-state edit was necessary. The renderer already
multiplies channelVolume/64 exactly once, independently of other gains:
volumeQ16=trunc(noteVolume * envelopeValue * fade /64), then divide by
64*65536, multiply the existing sample/instrument gain, channelVolume/64,
and header globalVolume/128. RV uses its existing signed-primary combined
gain/128; RV0 retains independent sampleGlobal/64 and instrumentGlobal/128.
The mixer applies sample/128, pan, mixVolume/48 and optional ramp, followed
by Float32 output. There is no new early integer division, double gain,
voice saturation or volume-zero cursor shortcut.

This intentionally preserves existing emulator rounding and lifetime, rather
than replacing the renderer with the primary mixer's sequential integer
ChnVol/fade/SmpVol/envelope/global shifts. The existing integer silent-NNA
retirement calculation is also unchanged. M/N therefore composes coherently
with the emulator's established RV/SV/IV/note/envelope/fade/global policy, but
is not a historical IT integer-mixer output oracle.

No RNG draws are added. Absent M/N retains exact old full state, PCM and all
three random streams. Prior G/DCT/PPS/RV boundaries remain premutation errors:
G with PPS/RV/DCT, unsupported DCT/NNA and DCT+PPS/swing combinations, instrument
only/special-note+instrument cases. S00 and S92..9F remain unsupported. No
framework rewrite, new effect family or stale refusal-fixture edit is included.

## Validation and recovery

Run node test/test-it-channel-volume-6008.cjs with Node24.18.1. moduleBytes()
regenerates authored-cc0.it and compressed samples. Tracked tests never read
scratch. Evidence is scratch/runs/it-channel-volume-20261214T6008/.

- 399360 vectors compare unmodified pinned InitCommandM2/M/N/CommandN compiled
  as C: all256 bytes, all65 volumes, active/inactive slave, ticks0/1/2 and next
  row M00/N00. Storage and InitNoCommand stubs isolate arithmetic; this is not
  native whole-player PCM parity.
- 114688 independent vectors cover all256 N bytes, seven boundary volumes,
  speeds1/3, foreground/no voice and eight flag combinations. Additional
  host/slave mismatch, ended-slot and background vectors establish setter scope.
- Literal channel/voice gain, note volume, identity and PCM precede aggregate
  signal comparisons. M0/64/all oversized bytes, fine/coarse/FF/no-op memory,
  saturation, flags, unrelated memory and channels, reset/repeat, same-row
  note/RV/PPS/envelope, fractional global gain, fade and no double gain pass.
- Continue/off/fade NNA cases keep audible backgrounds with captured gains
  after foreground mute; full old voice/envelope/fade state remains equal to
  its control. NNA OFF retains the established virtual-envelope behavior,
  without sample release. Silent/ended foreground sample end/cursor/lifetime,
  unmapped notes, suppressed commands and budget yields are covered.
- Twelve production mutants are RED: direction, scale, FF priority, coarse
  tick0, repeated fine slide, memory recall, host write, all-tail scope,
  oversized M, literal mute, premature gain division and double gain.
- The exact whole owned implementation hunk is reverted to Git d9530d1d8 for
  the SAME saved IT: UNSUPPORTED and semantic RED, then exact source SHA and
  original PCM hash restoration.
- 64 M/N-absent cases compare actual Git d9530d1d8 effects source with this
  implementation: eight flags, four NNAs, ramp on/off, PPS/RV/RP/envelopes and
  periodic/random sample vibrato retain exact PCM, events, full state and RNG.
- ONE versus uneven pulls including0, reset/stop/restart, B00 repeat and
  live-NNA frontier reconstruction agree exactly. CommonJS and VM UMD pass;
  VM UMD is not a browser run.
- All20 previous IT suites plus this suite and mixer/stream/worklet/BASS-ramp/
  check-load-pe-callers pass. Existing checked-PE public BASS memory/file/TID/
  queue/music/ramp/periodic/random/DCT/PPS/RV/pan/P regressions pass. New BASS
  submitted PCM equals the renderer and differs from same-notes OFF, Mmute,
  Mmax, Ncoarse/fine/memory controls. Restart/live-NNA audio snapshot/stop/free
  lifetime pass. Twenty-three retained Win98 oracles are unchanged.
- Node24 PATH flock /tmp/wine-build.lock bash tools/build.sh passes on the
  shared tree. This is not a clean-main, CI, Windows or performance claim.

First authored failures are preserved: a mistaken hand-entered RV combined
gain/PCM expectation, followed by two NNA sample-release expectations that
conflicted with the already documented virtual OFF behavior. No production
lifecycle policy changed to accommodate those expectations. The first focused
run exposed old P's generic mutation anchor matching the new N block; N now
uses distinct equivalent tick conditions, preserving prior P test coverage
without editing that test. Fresh corrected scopes pass. No unexplained guest
failure or automatic-review rejection occurred.

Native scopes use maintained native-owned-command/supervise, fixed deadlines,
fresh exclusive outputs, actual outer exit and both EOFs; tracked identities
are absent afterwards. There are no Workers, so Worker joins are zero.
Public guest admission checks RAM/disk and takes any two free slots all-or-none
with nonblocking flock, releasing them on closure. This is sampled tracking,
not universal custody proof. Git plus own patches recover source; tested
module, unique input, reference pins and logs remain. SHA/length manifest and
bounded gzip are verified; result.json is last. Publication records one strict
normal pull/push attempt; a foreign blocker is retained without repair, stash,
reset, rebase or alternate publication. Foreign owners, physical zzz1a/zzz2
and parked/frozen/rejected scopes are untouched. No remote box was created:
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
