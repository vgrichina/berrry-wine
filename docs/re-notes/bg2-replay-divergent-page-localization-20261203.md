# BG2 strict FULL replay: measured divergent page, 2026-12-03

**Reproduced: maintained page hashes name one differing page. Its paired
original/replay bytes differ in seven bytes, all in DirectInput mouse state.**
The selected bounded export coverage omits that host-written region. No
concrete released-source recorder/replayer defect was established; no source
or tests were changed. Strict failure remains preserved and no performance
recipe, measurement or queue is published.

Evidence: `scratch/runs/20261203-bg2-replay-divergent-page-localization/`.
This is original guest compatibility and replay engineering in the Windows 98
emulator. Mouse input implements the guest API, not real-user input capture.
Predecessors: [handoff](bg2-opening-beyond-11700-player-handoff-20261203.md),
[capsule](bg2-current-party-gameplay-capsule-20261203.md) and
[static diagnosis](bg2-replay-memory-divergence-static-diagnosis-20261203.md).

## Exact observation

ONE recording restored the capsule's earned batch14772 snapshot, SHA256
`98642b565cecacef8907419f243ad55cf52e762bf560785d271030df147c8907`.
Maintained module, configuration, host schema and restored-part digest checks
passed: six instances, 19 host parts. No override or historical module ran.
The ordinary current locked full build passed and released its lock before
gameplay. Canonical module SHA256:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
maintained snapshot twin:
`81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`.
Qualified absolute Node24.18.1/libuv1.52.1, original645 media files, the644-file
support manifest and actual CLI-mounted27 standard inputs passed preflight.
All823 audited runtime inputs and originals matched postflight.

The raw CLI sends exactly match the predecessor after normalizing the rolling
PNG path: five waypoints (429,413), (516,333), (354,405), (229,321), (405,421);
10-batch move/down/up phases, then170 batches, with the first remainder split
50+120. Window14772..15772, batch100000, batch clock10ms,800×600 and the
allocation-aware bounded export/full impure-import scan policy are unchanged.
The only added recorder observation is maintained `--replay-page-hashes`.
A final ordinary batch and rolling PNG precede quit, as before.

The new WARP is139351500 bytes, SHA256
`c95b574d5183ef1acc00cae8bd060efe70ee5dfedf1efa7655f17000157bfd9a`,
byte-identical to the predecessor. Matching `.pages` is524288 bytes;
`.final` is126427600 bytes,30836 nonzero pages. The owned observer verified
all131072 original page hashes and reconstructed recorded FULL memory hash
`90eabc53:480b64be` from the sparse END bytes before replay. No new static
WARP diagnosis or early-MARK END-memory comparison was performed.

Maintained strict FULL replay, `now:()=>0`, no settings/loose comparisons or
flush, rejects at event1117966, stream word34837843, after batch15772.
Replay FULL is `604e0383:8b9e0894`, recorded FULL `90eabc53:480b64be`.
All mutable globals of all six instances match at both endpoints; starting
FULL memory matches. The existing `onBadPages` observer runs at HASH before
the rejection and names page31631, linear offset `0x07b8f000` in THIS build.
Only8192 paired bytes were retained, below the262144-byte paired-byte cap.
Page hashing localizes the failure; it does not replace FULL acceptance or
prove absence of page-hash collisions elsewhere.

## Measured words and scan boundary

Exact admitted compiler facts plus `tools/region-layout.js` map the differing
bytes to `$DI_MOUSE_INPUT_STATE`, at page-relative768, size288. These are
observed build facts, not portable region addresses.

| Region offset | Meaning | Original i32 | Replay i32 |
|---|---|---:|---:|
| +0 | GetDeviceState X accumulator |178|55|
| +4 | GetDeviceState Y accumulator |140|106|
| +272 | ordered motion overflow X |28|-95|
| +276 | ordered motion overflow Y |46|12|

Every differing byte in the retained paired page lies in these four words.
Both X differences are123; both Y differences are34. The ring head0/tail64
and wheel words match. `localization.json` retains exact offsets, bytes,
source pins and the compiler's overlapping region records.

`lib/renderer-input.js:3124` creates a shared view and atomically adds motion
to +0/+4, then calls `_queueDirectInputMouseEvent` for X/Y. That method's
full/nearly-full-ring path at :197–206 adds to overflow +272/+276. These
stores write emulator guest-input state directly, outside a Wasm crossing.
The WAT consumers at `src/09a8-handlers-directx.wat:509–515` and :579–589
load/exchange those fields to zero. The measured nonzero accumulator and
overflow differences therefore identify host mouse-motion state, rather
than an allocator range or a stream offset masquerading as an address.

The recorded export chunks cover `[0,131072)`, `[128843776,128909312)` and
`[133955584,134021120)`; none covers the measured page. Recorded mappings
remain zero. At `record.js:478`, bounded pre-export synchronization cannot
emit those external input stores. A later scanned impure import's full
`scan(false, ranged)` at :433 can absorb them before entry; its after-import
scan at :445 then sees only later changes. Final full synchronization cannot
recover a difference already absorbed into the shadow. This is a concrete
coverage hole in the selected custom capture policy and a source-supported
loss mechanism, not proof of a faulty replayer or a particular pure import.

The last explicit mousemove is queued at15572, the last mouseup at15592.
The exact final dynamic JS writer invocation and first absorbing import were
not instrumented and remain UNKNOWN. No speculative purity/allocator/core
recorder correction is justified by that missing ordering evidence. In
particular, the source explicitly implements caller-bounded export scans;
this capture supplied bounds that exclude this host-written region.

The next discriminator is a separately authorized capture of the same route,
adding only a facts-derived `$DI_MOUSE_INPUT_STATE` seed to export coverage,
with existing import/purity policy, page observation and strict FULL retained.
If it still fails, observe that region's first host write and following
emit/absorb boundary. That stronger-coverage experiment was NOT run here.
The measured pages belong to this new observation; old bytes were not invented.

## Bounds, validation and closure

Preflight forecast782919488 bytes is below900MB; observed free7237210112
bytes minus the900MB reservation exceeds6GB. No media/repository/module copy
was made. Five focused recorder suites passed: export-ranges, absorb-copy,
late-file-writes, retained-input and writers. Tests, capture and replay each
used finite native supervision and an admitted free weighted emulator slot.
Capture held slot1; proof held its separately recorded slot. No slots overlap
within this task. Ordinary build lock was released before the game.

Capture action/ACK/quit/CLI/native/outer limits were1200/90/1260/1320/1340/1360
seconds, with cleanup bounds1350/1370 and maxstep2000 (actual maximum170).
Replay native/cleanup600/620, outer/cleanup640/660; timing disabled throughout.
All45 actual CLI sends ACKed, five mouse pairs balance; quitACK, stdinfinish,
childclose0 and bothEOF are recorded. Game and outer native receipts are0,
no leaks. Proof and its outer scope close1 on the preserved strict failure,
no leaks. All32 tracked test/game/proof PIDs are absent; owned slot1 was free
at the closure probe. Minimum sampled free across these scopes6898237440
bytes exceeds6GB. No closed endpoint was contacted or scope restarted.

The final PNG was personally reviewed: normal dungeon HUD, both selected
party portraits and actors with green rings on the lower walkway. It is
byte-identical to the predecessor final image. No new combat/audio/browser
or performance qualification is claimed.

Two pre-execution harness corrections are disclosed in `harness-notes.json`:
the generated route was corrected to the exact prior sends before launch;
a read-only facts-shape TypeError was corrected before replay. Neither
consumed a wrong game/replay scope. `source.diff.gz`, `new-source.patch.gz`,
current facts, input pins and `RECOVERY.md` preserve the tested source/build
recipe without a source-tree archive. Publication uses only this owned note,
then immediate strict-SSH pull/push; evidence/result.json is written last.
No workers, downloads, browser, guest writes/patches, forced calls, Wine,
Boat or public deployment. Box ID/state/expiry/create/delete/stop receipt
are all null. All ownership, processes and slots are released at task end.
