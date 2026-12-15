# Periodic IT sample vibrato, 5920 (2026-12-14)

Implemented automatic **sample** vibrato for the existing IT214/IT215 streaming
renderer: sine (0), descending ramp (1), and unipolar square (2). Random (3),
unknown waveforms, and active controls outside ITTECH's 0..64 range refuse at
the actual sample trigger with sample/channel/tick context. Disabled depth
does not interpret dormant waveform bytes. This is original Windows 98 game
audio compatibility engineering; no original game, host capture, or security
work was performed. Pocket Tanks' original route stays PARKED (5472 unknown
primary). This library feature does not qualify that route.

## References and numeric contract

Jeffrey Lim's primary [ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT)
specifies the sample-header controls, 256-phase oscillator, AL rate accumulation
with carry into AH depth, and frequency ratio `2^(slide/768)`. Automatic sample
vibrato always uses linear frequency slides, regardless of the song's base
period mode. The retained text SHA-256 is
`ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289`.

The previously pinned **libxmp 4.7**, commit
[`5c63c2f7809dc6f17342df738a3dde5ca65221c9`](https://github.com/libxmp/libxmp/tree/5c63c2f7809dc6f17342df738a3dde5ca65221c9),
was inspected first: `src/loaders/it_load.c` maps depth to twice its value and
rate to an inverse sweep; `read_event.c` reduces speed to a 64-phase LFO;
`player.c` divides its offset by the remaining sweep and decrements that sweep
by two. `lfo.c` uses the ST3 unipolar square for IT. These approximations do
not implement ITTECH's phase precision or accumulating depth. Its own comment
identifies the phase reduction as a TODO. We therefore do **not** use its
automatic-vibrato output as a normative vector or claim matching libxmp for
this feature. Its MIT-licensed source remains a reference, not a dependency.

The discrepancy is resolved by the original-source port **it2play**, pinned at
[`4ff2781db8e782a47625f676ab5df62e39367278`](https://github.com/8bitbubsy/it2play/tree/4ff2781db8e782a47625f676ab5df62e39367278)
(BSD-3-Clause). Its
[`UpdateAutoVibrato`, allocation and sample/instrument update loops](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c)
establish phase-before-lookup, integer depth before signed arithmetic shift,
depth saturation retaining the fractional byte, reset on allocation, and
continued updates of detached voices. Its
[`FineSineData`](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_tables.c)
resolves sine amplitude 64, descending ramp, and square's zero negative half.
The retained source hashes are respectively
`b69602a608edf0c9124aa19559b31b6e55bf7c2531c29dadbb672d7a1504e273`
and `4e8475f734717a6a7df54245093b40b646a480d2a2f87b54c0422cde8b1db843`.

Every live voice owns `{speed, depth, rate, waveform, c5Speed, phase,
accumulator, slide}`. At each tick with nonzero depth:

1. Add rate; cap the integer depth at the sample's depth while retaining the
   low eight fractional bits. Rate zero retains initial zero depth.
2. With nonzero speed, advance phase by speed modulo 256, then read the wave.
   Speed zero still accumulates depth without advancing or modulating pitch.
3. Use `floor(wave * integerDepth / 64)`, including negative fractional products.
4. Add `slide * 200` units of 1/128 cent to the existing final pitch bend.
   This is exactly ITTECH's mathematical frequency ratio. The mixer receives
   that final period once; base period, sample tuning, G target and H memory
   are unchanged. Old Effects affects H, not this automatic oscillator.

This keeps the existing renderer's floating-point period/frequency policy.
It does not reproduce original IT2.14 integer lookup-table/frequency rounding
or IT2.15 FPU rounding. Those whole-player rounding differences are **not**
silently treated as Windows ground truth or libxmp parity. The oscillator's
phase/depth/wave/slide arithmetic is checked against the source port; its
frequency mapping is the explicit ITTECH mathematical contract. No ambiguous
random waveform behavior is approximated.

G targets retain the oscillator and sample C5 metadata when they retain the
sample incarnation. Real new samples allocate fresh state. NNA continue/off/
fade backgrounds retain independent phase and sweep; release does not reset
them. Public voice copies deep-copy the oscillator. Renderer reset/stop and
BASS saved-frontier reconstruction use the existing lifecycle; no codec,
snapshot refusal, mixer cursor/loop/ramp or transport policy changed.
Phase is 0..255, accumulator at most 16639, slide -64..64; modulation ratio is
bounded by `2^(64/768)`. No wall clock or random generator is used.

## Validation and causal evidence

Evidence: `scratch/runs/it-sample-vibrato-20261214T5920/` (ignored).
Recovery: restore this commit's explicit files, use Node 24.18.1, and run
`node test/test-it-sample-vibrato-5920.cjs`. Modules/sample ramps are authored
CC0 data generated entirely in JavaScript; no original assets are committed.
Run-only source comparisons use the exact URLs and hashes above.

- The first authored looped ramp module reproduced `UNSUPPORTED automatic
  sample vibrato` at order/row/tick/channel 0, sample 1, frame 0.
- Literal phase, sweep, cap/fraction, wrap, pitch-sign and frequency vectors;
  all 256 sine phases; three actual waveform PCM differences from OFF;
  both compatible versions, linear/Amiga and Old Effects/compatible-G flags;
  H/G/D/E/F, tuning and pitch envelope combination; NNA/sample change/release,
  separate channels/players, copied state, repeat, reset/stop/restart pass.
- One PCM chunk and seven uneven chunks match exactly in PCM, events and
  final state, with and without ramping. Seven semantic faults fail: phase,
  sweep, negative truncation, double pitch, missing pitch, fixed phase and
  shared NNA oscillator. Eight preimplementation OFF PCM hashes for
  plain/H/G/D with and without ramping remain exact.
- `reference-check.cjs` uses the pinned port's literal 768-element waveform
  table and an independent accumulator/slide implementation: 4608 ticks pass.
  No external native player was needed or executed for this comparison.
- `causal-check.cjs` removes exactly the new final-pitch integration expression
  in the owned effects source. The SAME saved authored module then becomes
  PCM-identical to OFF, and the semantic suite fails at its frequency vector.
  `finally` restores the source; SHA and changed PCM are verified again.
- Decoder, pattern, instrument, sequencer, voice, effects, portamento, C5,
  silent foreground, NNA pan, random pan, PCM mixer and streaming renderer
  suites pass, plus BASS ramp DSP/renderer and saved-frontier reconstruction.
- Public checked-PE BASS music/ramp suites pass (TIDs 1..16, memory/file,
  pause, restart, snapshot and lifetime). The new public authored `0x204`
  module submits modulated PCM and repeats it exactly on restart.
- Node24 PATH, `flock /tmp/wine-build.lock bash tools/build.sh` passes.

First failures are retained: reference license lookup `COPYING` returned 404
(license is in libxmp README); initial tests exposed signed zero, two incorrect
hand-entered numeric expectations and a cross-VM array prototype comparison.
The first public scope exited 1 at the preexisting test's now-obsolete periodic
vibrato refusal assertion. Its fixture now selects random waveform 3, keeping
the later-tick fail-closed check. A fresh scope passes. Both public scopes
closed with actual exit, both EOF, tracked PID absence and `leaked:false`;
weight-two admission was all-or-none and released, and neither used Workers.
No deadline increase, original/game/browser/Wine run, remote box, deployment,
listening comparison, performance, CI or Windows parity claim is made.

## Reference attribution

The oscillator formulas are independently expressed in JavaScript. The test's
literal quarter-sine observations and reference-derived behavior are credited
to it2play; retain its notice:

BSD 3-Clause License

Copyright (c) 2022-2025, Olav Sørensen. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice,
   this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.
3. Neither the name of the copyright holder nor the names of its contributors
   may be used to endorse or promote products derived from this software
   without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE
LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
POSSIBILITY OF SUCH DAMAGE.
