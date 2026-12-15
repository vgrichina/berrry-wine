# IT Uxx fine vibrato, 6128 (2026-12-14)

Uxx now runs through the existing effects, renderer and checked-PE public BASS
path. This is emulator audio compatibility using authored synthetic IT inputs.
No original games, Pocket Tanks, listening, Wine, browser, Windows oracle,
remote box, performance, CI or deployment is involved. No full-player or
historical proprietary BASS equivalence is claimed. Historical 6092/6072
SIGKILL scopes remain UNKNOWN; all parked/rejected scopes remain untouched.

## Reference contract and numeric policy

References and complete notices were SHA/length verified before production
editing in `scratch/runs/it-fine-vibrato-20261214T6128/references.json`.

[Jeffrey Lim ITTECH](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT)
specifies H speed=high*4, depth=low*4; U speed=high*4, depth=low. Nonzero
nibbles update memory independently; zero nibbles retain it. Old Effects doubles
depth in both commands. Retained57898B SHA256
ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289.

BSD3 [it2play InitCommandH/InitCommandU/InitVibrato/CommandH5/CommandH at
4ff2781db8e782a47625f676ab5df62e39367278](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_m_eff.c)
resolves sharing: H and U write the SAME effective VibratoSpeed/VibratoDepth.
A zero nibble retains the effective prior depth, including its coarse/fine
scale. Thus H48->U00 stays coarse; U42->H00->U00->K retains fine depth2;
H03 then replaces it with coarse depth12. U has no independent byte memory.
Virgin U00 has speed/depth0. K never writes these memories. Source40272B SHA256
343ecd0921a1ef30415af811dcd8efc7f61efc0b594903ea25ddfa4911aa5f1f.

U uses the same host oscillator and S30..32 selection as H. New pitched U
keys reset phase; primary U also resets on explicit special keys. No-note U
continues phase, and K new keys continue it. Neutral rows restore temporary
frequency from the voice base and pause the oscillator. SE reinitializes the
row with its key suppressed, retaining memory and phase. A missing/ended
foreground remembers nibbles but does not advance. Ordinary repeat retains
memory; reset/stop-restart clears it. Saved-frontier replay reconstructs it.
The pinned primary [it_music.c Update/InitNoCommand](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c)
establishes transient frequency restoration and voice lifecycle. Source57990B
SHA256 b69602a608edf0c9124aa19559b31b6e55bf7c2531c29dadbb672d7a1504e273.

MIT [libxmp FX_VIBRATO/FX_FINE_VIBRATO at
5c63c2f7809dc6f17342df738a3dde5ca65221c9](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/effects.c)
also updates one shared LFO with low*4 versus low and nonzero-only writes.
Source28534B SHA256
232b96cca9f830ba73cfeb64709c1738ec7ca69e6d21dffd558d419126abdb06.
Its whole-byte set-only metadata does not imply a separate U depth memory.

The established emulator H numeric policy is deliberately retained:64-phase
mathematical truncated sine/amplitude255, descending ramp, unipolar square;
current-phase lookup; truncation toward zero; old-mode sign/depth and tick0
phase rule. U writes low/4 into the existing H depth units. Fractional depth
is retained until the common final offset truncation. H00 and K therefore use
that same effective fine depth without any dispatch-time rescaling. No new
phase, last-wave or RNG field is introduced. Speed0 gives no modulation,
retaining H's explicit speed guard. Primary CommandH instead reads its
stationary wave at speed0, so a virgin U0y with ramp/square can produce a
fixed primary slide. This difference is included in the independent primary
vectors and is not silently described as primary-player parity.

Primary uses256-phase FineSineData, advance-before-lookup on later ticks,
old tick0 last-wave reuse, signed rounded slide units and integer/table
frequency slides. These differ from existing H; U does not replace H's numeric
engine. Primary memory and isolated oscillator arithmetic are tested separately
from this deliberate64-phase policy. IT2.14 integer lookup/frequency rounding,
IT2.15/FPU and driver-specific rounding are not imported. Existing quantized
C5 tuning, mathematical linear/Amiga period-to-frequency mapping, public Q12
truncation/clamp4096..INT_MAX, base-period floor and pitch mute remain unchanged.

## Implementation and refusal boundaries

Production edits are confined to `lib/it-voice-effects.js`: exact opcode21
admission, U+volumeG refusal, nibble writes, explicit-key phase reset and entry
into the existing H/K temporary vibrato path. `lib/it-voice-state.js` needs no
change. Base period, slid period, G target, raw C5/tuning, voice identity,
sample cursor, envelopes and automatic sample vibrato are never rewritten by
U. The existing final pitch path combines period/channel modulation, pitch
envelope and automatic sample vibrato exactly once. Detached NNA voices lose
channel modulation and continue their own base/envelope/sample oscillator.
No decoder, mixer, renderer, sequencer or BASS production code changes.

Whole-row validation precedes lifecycle allocation, memory or RNG mutation.
U+volume-column G193..202 refuses. DCT/PPS/RV/G/instrument-only/special-note+
instrument boundaries remain. S33 random vibrato, Q, Z and SD remain
unsupported. Suppressed cells cannot seed memory. Four minimum stale negative
migrations change only U to genuine unsupported Z, or remove21 from an already
independently checked list retaining17/26. No other negative is weakened. One existing producer-review H note-reset
mutant now names its exact H reset statement: adding the earlier U reset
made its former first-occurrence anchor corrupt U instead of H. The actual H
corruption and RED requirement remain unchanged.

## Verification and recovery

Run Node24 `node test/test-it-fine-vibrato-6128.cjs`. Exported moduleBytes()
regenerates CC0 integer-marker input. Tracked tests never read retained runs.
Evidence is in `scratch/runs/it-fine-vibrato-20261214T6128/`, result.json last.

- Unmodified pinned primary functions compile in an isolated C harness:
  524288 H/U effective-memory cases,393216 phase/wave/slide vectors,768
  literal waveform values and512 explicit-key resets. Normal-note and pitch
  slide stubs bound this to source arithmetic, not full reference PCM.
- Separate BigInt signed-division/literal arithmetic checks344064 ticks over
  all256 U bytes, all8 flags,3 waves and7 boundary phases;196608 H/U/U memory
  chains; virgin/zero-nibble/speed0/depth0, channels0/1/63, suppression,
  new/no/special key, SE, neutral/reentry, H-U-H00-U00-K and copied inspection.
- Literal offsets0,-1,-2,-3,-3,-3 drive asymmetric nearest PCM/cursor before
  hashes. Checked-PE public BASS ALL submitted fine PCM16 agrees with the
  separate literal oracle, including C00 row and release drain, rampOFF/ON.
  OFF/coarse H/wrong-memory differ; literal memory expansion agrees. Private
  memory input, file input, restart, live NNA audio snapshot, stop/free pass.
- All8 flags/C5=8363/13842/44100/S30..32/prior E/G/sample random vibrato/pitch
  envelope compose against independent final pitch arithmetic. Base/target,
  identity, envelope/sample/RNG histories agree with actual H controls.
- NNA0..3, silent/physical-end, uneven pulls including0, reset/stop/restart,
  repeat and reconstructed live-NNA frontiers pass. Additional literal full
  PCM covers RAW8/16 mono/stereo signed/unsigned, gain1/16, separation0/64/128,
  and note-off/cut seek frontiers.
- Fifteen meaningful mutants must be RED: speed/depth memory, fine amplitude,
  wrong shared memory, dispatch, double phase, old tick0, lookup order, sign,
  explicit special-key reset, base overwrite, foreground scope, reset,
  unsupported U+G admission and public clamp.
- 512 U-absent cases use all8 actual Git30cb dependencies: complete state,
  events, bytePCM and all RNG exact, without exclusions; I/R/Y/H/D/K/L/G,
  S00/O/SA/SB/SE, PPS/RV/RP, envelopes, all NNAs, flags and ramps included.
- Exact entire owned production hunk reversion to30cb makes the SAME saved
  U input UNSUPPORTED and semantic tests RED; finally restores exact source
  SHA and byte PCM hash. No peer source/test is reverted.

The first failures are retained: an authored RV+G case correctly refused;
wrong ramp option spelling; omitted C00-row audio in the literal length;
missing peer-pin filename; one stale H mutation anchor; and extra-format fixtures initially applied the
16-bit scale twice/omitted it for stereo. These are fixture/setup failures,
not invented production regressions. A later broad run reached39/43 and
found6084's compressed-payload header-relabel negative now admitted as RAW
Cvt5 by6132. Its owner makes the minimum unsupported-conversion migration;
6128 does not edit that foreign file. Admission75 is WAIT before guest creation,
not a runtime attempt. Fresh scopes preserve first failures and real close/EOF.
Final full regressions, three flocked builds, public suite, peer pins and publication outcome
are recorded in result.json.6116 and successor6132 decoder/mixer/test changes
remain their owners' work; final gates use immutable causal-restored pins.

Native scopes use maintained native-owned-command/native-supervise, fixed
finite deadlines, fresh exclusive outputs, actual outer close/both EOF and
tracked PID/start retirement. Public fixtures use checked load_pe; the full
public suite exercises TIDs1..16. Guests reserve any free weighted pair
all-or-none after RAM>=2500MiB and disk>1.5GB admission. No Workers are created
by these fixtures. No box is created: ID/state/expiry/create/delete/stop receipt/
watchdog are null.23 retained Win98 oracles and physical zzz1a/zzz2 are unchanged.
Git plus owned binary/new-file patches, source licenses, exact tested module,
SHA-length manifest and bounded gzip preserve recovery. Shared-tree results
carry foreign WIP provenance; no clean-module qualification is claimed.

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