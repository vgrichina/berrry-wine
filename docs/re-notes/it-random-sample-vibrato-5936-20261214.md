# Deterministic IT random sample vibrato, 5936 (2026-12-14)

Automatic **sample** waveform 3 now reaches the existing IT214/IT215 renderer,
PCM mixer and public checked-PE BASS music path. Sine/ramp/square retain 5920's
arithmetic. Channel H random waveforms remain unsupported. This is Windows 98
guest music compatibility work; no original game, Pocket Tanks, listening,
Wine, browser, performance, CI or Windows parity run was made.

## Primary evidence and contract

Jeffrey Lim's [ITTECH.TXT](https://github.com/schismtracker/schismtracker/wiki/ITTECH.TXT)
identifies sample waveform 3 as random with speed irrelevant, specifies controls
0..64 and AL carry into AH for sweep. It does not specify the random generator,
its seed/call history, or how speed zero interacts with that statement.
Downloaded source: raw wiki `ITTECH.TXT.md`, 57898 bytes, SHA-256
`ce0155513debc71454353e0a4ec82a23dccf2e3e4446ddabad6edce3f026b289`.
This historical documentation is attributed to Jeffrey Lim; it is retained as
a reference, not incorporated into the implementation.

Pinned [it2play 4ff2781db8e782a47625f676ab5df62e39367278](https://github.com/8bitbubsy/it2play/tree/4ff2781db8e782a47625f676ab5df62e39367278)
is an original-source port, licensed BSD-3-Clause. Its
[`it_music.c`](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/it_music.c)
resolves the missing details in `Random`, `UpdateAutoVibrato`, allocation and
sample/instrument update loops. SHA-256 is
`b69602a608edf0c9124aa19559b31b6e55bf7c2531c29dadbb672d7a1504e273`,
57990 bytes. Its [LICENSE](https://github.com/8bitbubsy/it2play/blob/4ff2781db8e782a47625f676ab5df62e39367278/LICENSE)
is 1556 bytes, SHA-256
`b40a9de721a773d5ec4673da310e44d6d3ca3ca7941ebe6ab6f185d3c5f9ba3b`.
URLs, sizes and hashes are retained in `references.json` in this task's run.
No libxmp LFO approximation or host `Math.random` is used.

The source port establishes:

1. With metadata depth zero, return without sweep, phase or random draws.
2. Otherwise accumulate rate, cap AH at metadata depth, preserve AL.
3. With speed zero, return after sweep, without phase or random draws.
4. With waveform 3 and **any nonzero speed**, draw once per live voice tick,
   including when AH is still zero. Do not advance phase. Take the random
   byte's low seven bits and subtract 64: range -64..63.
5. Apply signed arithmetic floor of `wave * AH / 64`. Combine the resulting
   fine-linear slide once with existing base/channel/envelope pitch, using
   5920's ITTECH mathematical frequency ratio `2^(slide/768)`.

The random generator uses two uint16 words. Add the words with 16-bit wrap,
rotate that sum left by the second word's low nibble, XOR with the second word,
then subtract the new second word and the low carry bit. The new second word
is twice its old value plus its byte swap, modulo 65536. Every intermediate
uint16 assignment matters. The implementation simplifies dead reference
register updates but is checked against the exact compiled C function and an
independent BigInt register machine. Literal initial wave values are
`10,6,43,15,12,-45,-1,-52,10,-18,-15,5`; at depth64/rate64 their initial slides
are `0,0,0,0,0,-1,-1,-2,0,-1,-1,0`.

## Explicit emulator policy and limits

`sampleVibratoSeed` is a validated unsigned 32-bit renderer/effects option:
low word is RandSeed1, high word RandSeed2. Default `0x56781234` gives the
port's initial words `0x1234`, `0x5678`. Zero is valid, remains zero, and yields
wave -64; it is never silently replaced by one. Invalid seeds refuse.

One generator belongs to each voice-effects instance, shared **only among
sample-vibrato voices**, visited in stable emulator voice-slot order. It is
separate from the preexisting libxmp-derived pan stream and its `rngSeed` and
`rngState` options. NNA backgrounds continue drawing while live, including
after release; ended voices stop. Periodic oscillators consume no random
values. Each voice retains its own phase/depth/sample incarnation; G retains
that incarnation, real retriggers initialize a new sweep. Public state
returns copied oscillator and generator objects, including both words and
draw count. No drawing occurs per PCM sample, pull, snapshot, or chunk.

Explicit reset/stop+restart creates the initial stream again. Ordinary B00
repeat continues the stream while new triggers reset their sweeps. Repeating
the entire render from reset produces the same stream/PCM; successive song
traversals need not have identical PCM. BASS snapshot/seek reconstruction
replays the saved frontier, reproducing the exact draw history without a new
codec. BASS uses the default seed; custom seeds are a renderer option.

**This is deterministic emulator policy, not historical whole-player parity.**
The pinned port explicitly says original IT seeded at tracker startup, while
the port resets on song play/WAV preparation. Original/ported IT shares this
RNG with instrument random values and other random effects; those calls and
allocator/driver histories can alter its sample-vibrato sequence. This
renderer deliberately isolates the stream, and does not claim matching that
cross-effect history, IT integer/FPU frequency rounding, every allocator's
voice iteration, BASS's proprietary replayer, or Windows output. A real Windows
VM reference would be needed for such claims.

Active unknown waveforms or controls outside ITTECH ranges refuse at the
actual sample trigger with sample/channel/row/tick context. Zero depth keeps
5920's disabled-metadata policy and unchanged PCM: dormant waveform bytes are
not interpreted. No unknown active data silently becomes waveform zero.

## Validation and recovery

Evidence is ignored `scratch/runs/it-random-sample-vibrato-20261214T5936/`.
Restore this commit's explicit paths, use Node 24.18.1, then run
`node test/test-it-random-sample-vibrato-5936.cjs`. Modules/sample data are
CC0-authored JavaScript fixtures, with no external assets or scratch inputs.
`moduleBytes()` recovers the retained `authored-cc0.it`. The reference C is
extracted from the exact URL above; no native reference player was run.

- 2560 vectors compare the exact compiled pinned `Random()` against independent
  BigInt uint16 registers and renderer state at five seeds, including zero,
  plus phase, fractional sweep/cap and negative-floor results. The tracked
  suite independently checks the same register model and literal vectors.
- Both UMD and CommonJS paths pass. Nonzero speeds 1/17/64 agree; rate zero
  still draws, zero depth/speed do not. Combined H/G/base tuning/pitch envelope
  keeps original periods/targets and adds the automatic slide once.
- Separate channels and players, foreground/NNA/released/ended/reused-slot
  identity, public deep copies and mixed random/periodic voices pass.
- ONE vs seven uneven chunks matches PCM, tick events and final state, with
  ramp on/off. A separate four-chunk check crosses a modulated B00 repeat.
  Reset, stop/restart and four BASS flag modes' saved-frontier seek agree.
  Randomized PCM differs from OFF; disabled PCM remains exact.
- Six semantic mutants fail: wrong generator word, missing state advance,
  double draws, random phase advance, delayed draws until AH>0, shared NNA
  oscillator state. These controls are required to fail assertions.
- `causal-check.cjs` changes exactly the owned support guard from waveform>3
  back to waveform>2. The SAME saved authored IT returns `UNSUPPORTED` at
  sample 1, and the semantic suite fails. `finally` restores the source; SHA
  and the original modulated PCM hash match exactly afterward.
- All IT decoder/pattern/instrument/sequencer/voice/effects/G/C5/silent/NNA/
  random-pan/PCM/renderer suites pass, including all three periodic waveforms,
  their seven mutants and eight frozen OFF PCM hashes. Host voice/worklet,
  stream resume, mixer and BASS ramp DSP/renderer suites pass.
- Public checked-PE BASS music/ramp suites pass memory/file, TIDs1..16,
  snapshot, restart and lifetime. New waveform3 `0x204` fixture changes actual
  submitted PCM vs OFF, reproduces PCM and RNG on restart, reproduces next
  PCM/state digest after snapshot, resets draw count on stop and frees voices.
  The old later-tick refusal fixture now uses invalid waveform4; the periodic
  test removes only its obsolete waveform3-refusal case.
- Node24 PATH locked `flock /tmp/wine-build.lock bash tools/build.sh` and
  `tools/check-load-pe-callers.js` pass. The WASM reflects the shared tree,
  including foreign work; this is not a clean-main or CI claim.

First failures remain retained: two incorrect hand-entered random/slide
vectors, a cross-VM array-prototype comparison, and a focused wrapper calling
`dspSuite` instead of exported `dsp` after all IT tests passed. That native
scope exited 1 with both EOF and no tracked leak; the corrected wrapper ran
as a fresh scope. Two prelaunch edit-wrapper errors (shell short-circuit
skipping an edit, missing `assert` import before any write) also occurred.
They did not run guests. No native deadline was extended or stale endpoint
reused. Successful supervised scopes record actual exit0, both EOF, tracked
identity absence and zero Workers (therefore zero Worker joins). Public WASM
admission takes two slots all-or-none with nonblocking acquisition; locks
release on closure. Native supervision's sampled process tracking is not
universal process-custody proof. No remote box was created; box id/state/
expiry/create/delete/stop receipt/watchdog are all null.

## Reference license

The independently expressed generator and register-model observations are
credited to it2play. Its complete BSD-3-Clause notice follows.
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
