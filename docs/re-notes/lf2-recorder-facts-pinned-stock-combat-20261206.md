# LF2 exact recorder facts preparation; restore observer blocker (2026-12-06)

Evidence: `scratch/runs/lf2-recorder-facts-pinned-stock-combat-20261206T000439/`.
This task concerns Windows 98 emulator input/rendering and functional recording.
The original guest and installed media were unchanged; no guest patch was used.
The earlier recording process is closed UNKNOWN and was never contacted.

## Exact preparation and harmless recorder proof

Static inspection identified `tools/wasm-replay/guest-state.js::loadFacts`,
called by recorder initialization in `test/run.js`, as the omitted dynamic JSON
read. Use the supported explicit `--replay-facts=ABSOLUTE_PATH`; merely pinning
whatever later build happens to generate is insufficient. The retained generated
facts happened to describe the exact old module and passed the supported strict
`tools/watx-facts.js::verifyBuildProvenance` check before transport:

- module: existing `lf2-indexed-gdi-storage-compatibility-20261205T221805/current.wasm`,
  2,637,529 bytes, SHA-256 `d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`;
- facts: retained run-local `watx-facts.json`, SHA-256
  `b992412bac1dca1df8a9bd10756854b42146416a138c74ee06c5cd13024e0e07`;
- all 153 source inputs, all four compiler stages and the build transformation
  fingerprint verified; the 304-region facts layout equals module custom stamp
  and retained JS mirror `fdcc71c454050a29`;
- compiler fingerprint `559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`;
  build fingerprint `ff91f594b6ff9153d607b9372c378c1876319f6952c7164647611e15967cbcf1`.

The 387-file source inventory includes the actual dynamic JSON, compiler/build
facts inputs and `lib/midi-service-write-set.js`; it excludes the unrelated
mutable heap observer test. All 522 input pins, including 518 media paths,
matched. Recursive runtime dependencies remain guarded against omitted or changed
JS/JSON. Offline controls refused an omitted facts pin, changed facts bytes and
an absent facts file; the unchanged positive control passed. No source/layout,
full-memory or global check was disabled. Shared build artifacts were not edited.

A first harmless authored fixture initialized the recorder and passed consumed/
dispatched Enter13 and balanced mouse checks, but its task harness asserted END
at batch16 before the configured end17. It was closed with SIGKILL cleanup and
both EOF; it did not pass ordinary Quit. A fresh corrected `fixture2/` completed
recording2:17, then ordinary Quit/native0/bothEOF, with immutable nonce, max5
TOTAL credits and 29 atomic ACKs. Both V8 and SpiderMonkey strictly replayed the
fixture, checking every crossing, full512MiB and all4,412 mutable globals at both
boundaries. A changed global word was rejected. An initial slower replay observer
reparsed signatures per global; V8 passed, then task cleanup interrupted the
SpiderMonkey launch. The corrected cached observer passed both engines. These
closed attempts and the pretransport CLI-argument mistake in the negative-control
launcher are retained, not counted as successful tests.

Replays invoke engine shells directly with a constant observer clock, without
CPU measurements or benchmark boxes. The supported snapshot twin is derived in
memory from the retained original with `prepareModuleBytes`; an exact checked
slice/insertion recipe reconstructs it for the shells. Its SHA-256 is
`aeb03b5df80acbab0260348b407a91ee3abb157fe1d3d07067bf3cbce6466dfb`.
No module or media copy/replacement was created.

## Sole original restore: task observer schema error

Exactly one original LF2 transport used Node24.18.1, the mandatory authentic
3445-byte stock index mount, fixed512MiB,800x600,100000-block batches, batch
clock200ms, the exact normalS4942 snapshot and execution recipe. Source/media/
facts preflight passed. Snapshot restore validated all part digests and ping
ACK reported4942. Before stepping, the read-only observer obtained the full
memory SHA-256 and every instance's exported mutable globals.

The first blocker was in this task's own `snapshot-audit.cjs`: it built the
expected GLOB vector using the prepared twin's4,412 mutable globals. Production
`lib/snapshot/session.js` deliberately saves/restores the original module's4,411
globals; the added snapshot run-depth global is not a saved slot. Thus the last
expected value was undefined (omitted by JSON), while actual `__wrg6202` was0.
Strict deep comparison refused before PNG, first step or any attack input.

Read-only offline diagnosis after closure proves:

- all536,870,912 memory bytes match saved sparse-zero reconstruction, SHA-256
  `68f6a53ff77aafce0889945b7fdd2c99215a03353564d14148a1b2935db69664`;
- the one main instance has all4,411 saved globals exactly equal to GLOB;
- its only additional twin global is run depth `__wrg6202=0`.

This is an authored observer-schema error, not evidence of an emulator restore
mismatch. A future authorized controller must derive saved GLOB indices from
`mutableGlobals(originalBytes)`, then independently check the supported wrapper's
extra depth0. The executed faulty scripts/pins are preserved unchanged. No
second restore or stale endpoint contact occurred.

The original was cleaned up with SIGTERM; native exit0 and bothEOF were observed,
but it did not receive ordinary Quit. The recorder never reached4943: its
32-byte header is not a complete or useful WARP. Restored-frame verification,
new contact/reaction, original END/writer-close-before-quit and original strict
replay remain unproved. No stock perf-suite entry was published. Canonical
reduced `0ed643c1e` and its checkpoints were preserved. No new snapshots, CPU
numbers, workers, network activity beyond required Git publication, or boxes.
