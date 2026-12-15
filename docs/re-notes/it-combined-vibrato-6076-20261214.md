# IT Kxx combined vibrato and volume slide, 6076 (2026-12-14)

Kxx now composes the existing channel vibrato and volume-slide effects through
the PCM renderer and checked-PE public BASS API. This is emulator audio
compatibility with authored synthetic IT inputs. No original games, Pocket
Tanks, listening, browser, Wine, Windows, CI, performance, remote box or public
deployment was used. Historical proprietary BASS and whole-player parity are
not claimed.

## Reference contract and explicit policy

Before production editing, all nine references and license notices in
`scratch/runs/it-combined-vibrato-20261214T6076/references.json` were read and
verified against the retained6068 SHA256/length pins. They are isolated test
references, never runtime dependencies. Complete source notices follow below.

- Jeffrey Lim's [ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT)
  establishes header flags, sample C5, automatic sample vibrato, and the
  separate volume gains. It does not settle every K command detail.
  Retained57898B, SHA256
  `ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289`.
- BSD3 [it2play InitCommandK/CommandK at4ff2781db8e782a47625f676ab5df62e39367278](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_m_eff.c)
  establishes shared EfxMem_DKL: nonzero K replaces the whole D/K/L slide
  byte, K00 recalls it, initially zero. It never writes H speed/depth.
  InitCommandK calls normal note handling, then InitVibrato and InitCommandD7
  once. CommandK calls H then D once. InitCommandH separately updates nonzero
  speed/depth nibbles and resets phase for a pitched H key; K has no such
  reset. Host memories survive slave/NNA changes. Silent/no-slave K still
  remembers its byte. Source40272B, SHA256
  `343ecd0921a1ef30415af811dcd8efc7f61efc0b594903ea25ddfa4911aa5f1f`.
- Its [it_music.c](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c)
  resets transient frequency from FrequencySet before effects, and owns
  normal allocation/sample vibrato. It does not reset the host K oscillator
  in ordinary note allocation. Source57990B, SHA256
  `b69602a608edf0c9124aa19559b31b6e55bf7c2531c29dadbb672d7a1504e273`.
- MIT [libxmp effects.c at5c63c2f7809dc6f17342df738a3dde5ca65221c9](https://github.com/libxmp/libxmp/blob/5c63c2f7809dc6f17342df738a3dde5ca65221c9/src/effects.c)
  FX_VIBRA_VSLIDE sets vibrato and enters the normal volume-slide handler,
  without updating the vibrato LFO parameters. That handler shares volume
  memory, prioritizes low-F fine up over high-F fine down, and uses the high
  nibble for ordinary both-nonzero operands outside VOLPDN. Source28534B,
  SHA256 `232b96cca9f830ba73cfeb64709c1738ec7ca69e6d21dffd558d419126abdb06`.

K uses the established D arithmetic: clamp raw note volume to0..64 each tick;
Dx0/D0y slide on later ticks, with magnitude15 also on tick0; Dxy with low-F
and nonzero high is fine UP on tick0 only (including FF); otherwise high-F
with nonzero low is fine DOWN on tick0 only. Other two-nonzero operands slide
UP by the high nibble on later ticks. Speed1 has only tick0. Old Effects does
not change D. This preserves current D/L PCM exactly. Primary InitCommandD7
instead leaves its previous VolSlideDelta for ordinary two-nonzero bytes;
that historical stale-delta behavior is explicitly not imported into K.

The existing H numeric policy remains authoritative:64-phase mathematical
truncated sine/amplitude255, descending ramp, unipolar square; current-phase
lookup; speed/depth nibble memories; Old Effects depth/sign/tick0 phase rule.
Primary IT uses256-phase FineSineData, phase-before-lookup on later ticks,
last-wave reuse at old tick0, signed rounding and integer/table frequency
slides. This task does not replace existing H with that different numeric
engine. K00 with no previous H therefore has zero speed/depth and no channel
pitch modulation, while D memory can still slide. Hx0/H0y keep independent
nibble memories; K's parameter never becomes either nibble.

Primary K's host-phase carry on a new key is implemented explicitly. K on a
note-less row continues H at the existing phase; a new K key changes voice
identity without resetting host phase. H/new-note behavior on every other
row is unchanged. K with no live foreground remembers but neither advances
the host oscillator nor changes ended voices. All detached NNA voices keep
their slid base/volume and lose channel H modulation while continuing their
own envelopes and sample vibrato.

K's H and D components are independent: implementation visits D before H,
where primary CommandK visits H before D. Neither component reads the other's
result and neither draws randomness, so these orders have the same composed
result here. Base period, original C5, G target and sample cursor are never
overwritten by K. Final pitch combines period/H, pitch envelope and automatic
sample vibrato exactly once. RV remains a separate incarnation gain and is
not re-applied to the raw note volume.

## Implementation and retained boundaries

Only lib/it-voice-effects.js changes in production. K uses existing host
volumeMemory, speed, depth, phase and command fields; there is no new state
schema, RNG, decoder format, renderer or mixer change. Whole-row command
validation and existing lifecycle preflight precede memory, allocation or RNG
mutation, so lib/it-voice-state.js needs no edit.

K with volume-column G193..202 explicitly refuses during effects validation.
Instrument-only/special-note+instrument and every prior G/DCT/PPS/RV boundary
remain atomic refusals. Ordinary supported new K notes use normal defaults,
volume/pan columns, mapping and NNA. Suppressed cells do not remember. Memory
is host/channel scoped rather than copied to NNA voices. Ordinary repeat keeps
it; reset/stop-restart clears it; saved-frontier replay reconstructs it for
seek and public snapshots.

Four existing tests receive minimum stale K-negative migrations only: effects,
renderer and portamento now use genuine unsupported I09 at the same cell;
arpeggio removes K from its already independently tested unsupported list.
All genuine negative assertions and H/D/L/J mutants remain. Decoder/mixer and
their compressed/raw format consumers belong to6072 and successor6084;
no foreign source or format test is edited here.6080/6064 frontend ownership
and all parked/frozen/rejected scopes remain untouched.

## Validation and recovery

Run Node24 `node test/test-it-combined-vibrato-6076.cjs`. Exported moduleBytes()
regenerates the authored input from CC0 integer samples and existing IT wire
encoders. Tracked tests never read scratch/runs. Evidence is retained in
`scratch/runs/it-combined-vibrato-20261214T6076/`; result.json is written last.

- All256 K bytes ×8 flags ×3 waveforms ×7 boundary volumes ×2 rows ×4 ticks
  yield344064 independent tick vectors: volume, base/target period, transient
  pitch offset, phase and channel memories; initial no-H, H nibble recall,
  D/L sharing, channel isolation, suppression, ended voices and reset.
- Literal linear H48/K02 offsets0,-3,-5,-7,-7,-7 and volumes32,32,32,32,30,28
  drive an independent nearest-sample PCM/cursor oracle before any hash.
  Existing H continuation matches K pitch across all flags, C5=8363/13842/
  44100, S30/31/32, prior E/G, pitch envelopes and random sample vibrato.
  Raw K volume follows the independent simultaneous D rule once.
- NNA0..3, new-key carry versus H retrigger, no-note continuity, speed1,
  silent logical and physical sample end, RV/RP RNG identity, ONE versus
  uneven chunks including0, reset/stop/restart, explicit repeat and live-NNA
  saved-frontier reconstruction are checked. Atomic whole-row failures cover
  K+volumeG and instrument-only/special-note instrument cells.
- Fifteen meaningful mutants must be RED: D/K memory, H nibble contamination,
  dispatch, missing D, double slide, double phase, new-key reset, fine-nibble
  priority, tick0 magnitude15, ordinary nibble priority, background scope,
  base-period overwrite, clamp, reset and K+G admission.
- Exact unmodified pinned InitCommandK/CommandK/InitVibrato/D7/D/D2 compile
  in an isolated C harness.65536 previous/current byte cases and33280
  volume/dispatch cases (133120 tick volumes) pass. H/no-command stubs count
  calls only; they are not a pitch or full-player PCM oracle. The source's
  ordinary both-nonzero stale-delta difference is measured explicitly.
- Actual Git d5a2b5d78 effects compare over256 K-absent cases covering flags,
  NNA, ramps, H/D/L/G, S00/O/SA/SB/SE, PPS/RV/RP and sample random vibrato:
  complete state/events, bytewise PCM and all RNG exact, with no exclusions.
  Actual whole-owned K hunk reversion makes the SAME saved IT UNSUPPORTED
  plus semantic RED; exact source SHA and PCM/frequency restoration passes.

The first focused run failed only on a cross-VM Array prototype comparison
after CommonJS passed; comparing copied plain arrays fixed the test. A source
pin check found successor6084 editing the decoder after6072 closed; final full
consumer gates waited for its closed causal-restored pins. The first broad
gate then stopped27/35 at6044's stale raw-admission mutation anchor.6084
preserved that anchor by equivalently formatting its own decoder predicate,
repeated its causal restoration, and published a new closed source SHA;
no6044 test or other foreign file was edited here. The failed run is retained.
Fresh final build, regression and public receipts are in result.json, including
their actual shared-tree source identities. Public BASS passes all existing
memory/file/TID/lifecycle/ramp families, raw8/16 and compressed8/16, S00, J,
successor IT2158/16 and K. K's actual submitted PCM matches its renderer,
differs from OFF/H-only/D-only/wrong-memory controls, agrees with literal
memory expansion, restarts exactly, and reproduces next PCM/audio digest after
a live-NNA snapshot; stop/free retire the stream. Three Node24 PATH locked
builds pass, with the final one using6084's final causal-restored source.
All31 IT suites (29 prior plus K and IT215), four additional mixer/stream/
worklet/caller commands, and ramp DSP/renderer regressions pass with immutable
final peer pins. These are shared-tree checks; no clean-module or CI claim
follows.

Native commands use maintained native-owned-command/supervise with exclusive
fresh outputs, fixed deadlines, actual outer exit and both pipe EOFs, tracked
PID/start retirement and zero Workers. Public PE scopes take any two free
slots all-or-none with nonblocking flock after disk/RAM admission; pure JS
holds no emulator slots. Git plus exact owned patches preserves source; unique
input/module, reference licenses, hashes/lengths and bounded gzip preserve
evidence. The23 retained Win98 oracle files remain unchanged. No box was
created: ID/state/expiry/create/delete/stop receipt/watchdog are all null.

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
