# PCM live-frequency quantum boundary review, 2026-12-04

Existing assertions sufficiently cover the requested fractional phase carry
when a live frequency publication meets a render-quantum rollover. No concrete
defect found in this bounded static review of commits `7110f64dc` and
`2b097428b`. Zero new production controls, test runs, or build executions.
Evidence: `scratch/runs/20261204-pcm-live-frequency-quantum-review/`.
This concerns emulated DirectSound playback for original Windows games.

## Existing exact boundary

`test/test-audio-voice-worklet.js:457` defines:

```js
{ name: 'stereo8-near-wrap', bits: 8, channels: 2, start: 0, rate: 16000, q: 6,
  hz: [16000,24000,0], p: [2,3,2], blocks: [[2,9],[1,1],[1]] },
```

The test uses the real production router and `WineVoiceProcessor`, a 48000 Hz
context, and a four-frame ring. In the split run, eleven outputs at step 1/3
leave cursor 11/3. `router.setFrequency(v, 24000)` occurs before the next
`process()` call. Its one output samples 11/3 and leaves the deferred cursor
25/6, beyond ring end. The next one-output call wraps before sampling to 1/6
and leaves cursor 2/3. Consumption remains unwrapped at 25/6 then 14/3 source
frames; stereo8 progress floors to 8 then 9 bytes, while aligned cursor is 8
then 0 bytes. These values are deductions from the existing case and oracle,
not newly executed observations.

The literal existing assertions at lines 500–523 are:

```js
eq(ctrl[DESC.EPOCH], epoch, c.name + ' frequency preserves epoch');
eq(v.workletNode === node, true, c.name + ' frequency preserves node');
// For each output channel and sample:
near(out[ch][i], amps[frame] * (1-frac) + amps[(frame+1)%4] * frac,
  c.name + ' interpolated channel ' + ch);
// After every process() call:
eq(router.cursorOf(v), Number(deferred/q) * fb, c.name + ' aligned whole-frame cursor');
eq(router.progressOf(v).bytes, Number(consumed * BigInt(fb) / q), c.name + ' whole-byte progress');
near(node.processor._state.cursor, Number(deferred)/c.q, c.name + ' fractional frame carry');
near(node.processor._state.consumed * fb, Number(consumed * BigInt(fb))/c.q, c.name + ' fractional consumed bytes');
```

The oracle calculates `deferred = at - (last / ring) * ring` with BigInt;
public cursor/progress use exact equality, internal carry and samples use
`1e-7` tolerance. Lines 531–535 additionally assert:

```js
eq(split.pcm, whole.pcm, c.name + ' matched partition samples');
eq(end(split), end(whole), c.name + ' matched segment progress');
```

Thus the changed-rate `[1,1]` partition is compared with `[2]` at the same
publication boundary. `stereo16-wrap-carry` at lines 453–454 also changes from
1/3 to 1/6 with cursor 10/3, traverses wrap across `[2,3,5]`, and restores the
original frequency. The `--live-frequency-only` entry invokes this existing
suite directly; the normal entry also invokes it. Neither was rerun here.

## Production ordering

1. The actual router is `lib/audio-worklet-host.js`. Its `setFrequency`
   (310–314) writes only `FREQ_RATIO` under the descriptor seqlock through
   `writeDesc` (128–137); float32 storage preserves the published ratio's
   semantics. It leaves node, epoch, start byte and processor state intact.
   Current `lib/host-audio.js:2375` resolves zero to nominal rate and forwards
   through this router at line 2410. That file has foreign WIP, read only;
   its relevant binary diff is retained, with no adoption or validation claim.
2. `WineVoiceProcessor.process()` reads one validated descriptor before
   rendering. `readDesc` retains its previous good copy if publication cannot
   be read stably. Only an epoch change resets cursor, consumption and phase;
   a frequency-only write therefore reaches `renderVoice` with the old carry.
3. `renderVoice` tests continuity independently of the changed step. For a
   continuous voice whose step changed, `origin` comes from
   `phase.cursorUnits`, and `consumedOrigin` from `phase.consumedUnits`.
   Commit `2b097428b` preserves these context-rate units rather than deriving
   them from the already divided cursor introduced in `7110f64dc`.
4. Sample coordinates are formed from segment origin plus integer output-frame
   count times step, then divided by context rate. Wrapping occurs before a
   sample; local `wrapped` starts at zero on each call and removes the required
   laps from that segment's absolute coordinate. End-of-call cursor units
   retain the final deferred advance. Consumption units never subtract laps.
5. After render returns, `process()` assigns `_state.cursor`, publishes
   `floor(cursor) * frameBytes`, and separately publishes
   `floor(consumed * frameBytes)` under the node-owned progress seqlock.
   Published integers do not feed phase back into the next quantum.

## Scope and preservation

Read `CLAUDE.md`, JS library and agent workflow docs, the DirectSound frequency
review, both preceding PCM notes, current test assertions, commit diffs and
actual router/DSP/host source. DSP, router and maintained test have no local
diff. Only this note is published; source/test files remain untouched.

This is sufficient coverage for the requested ordering boundary. Short
authored blocks expose rollover deterministically; the live-frequency case
does not itself use 128-frame blocks. No new claim is made about device audio,
browser scheduling, timestamped/mid-call rate application, rapid overwritten
publications, concurrent ring rewrites, long-duration numeric precision or
original-game execution. Prior pass counts belong to the preceding notes;
this review does not revalidate their executions. No duplicate coverage task,
matrix, benchmark, disassembly, download, workers, game/browser/WASM execution
or Boat box. Box ID/state/expiry/create/stop receipt are all null.
