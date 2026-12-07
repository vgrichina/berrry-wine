# Cave Story: short jump succeeds; lower spike still blocks healthy progress

The known lower First Cave spike remains a **route timing blocker**. This attempt proves Z jump, an upper-spike crossing and a living landing, but does not earn healthy progress beyond the spike that killed 1420. The final short Right braking pulse reaches x359.833984375/y304 with signed health −2. No new room, Hermit Gunsmith, Polar Star, item, weapon, healthy checkpoint or emulator defect is established. The unchanged healthy 1348 FIRST3099 remains recommended.

This is Windows 98 emulator compatibility engineering using ordinary guest input and read-only original-player/map inspection. One restored original ran; no fresh boot, guest patch, forced call, restart, retry, extra restore, memory dump, WARP, heavy capture, benchmark or box was used. Evidence is `scratch/runs/cave-story-jump-route-past-first-cave-spike-20261207T1480/`.

## Authentication and native prerequisites

Read [1348 Japanese-text earning note](cave-story-finish-japanese-text-on-maintained-route-20261207T1348.md) and [1420 spike-death note](cave-story-first-cave-onward-and-polar-star-20261207T1420.md). Input is the retained `original/first-quiet.wasnap` under the 1348 run: 3,060,887 bytes, SHA-256 `70b7b5510912b81b3b00f24873470cffd6c524fefe0c21e903cb35e1c712d4dd`, batch 3099. `references.json` checks the original artifact manifest and records the exact absolute paths, sizes and full hashes before and after the attempt.

The retained earning module is `54a1a1a1ea673a95535964540893cb01ad7f49ab2e24dfacc759c9b300b16a6b`, 2,706,851 bytes; snapshot twin `9d8b3a949dffa100266ee72e72454d1b5e7e399f0608e1f7ea51596d7a60ce91`, 2,763,747 bytes. They are referenced in place, never reminted. Earning runtime/helper/compiler manifests pin Git base `fc7e3c33b638a35aae5f420e358d7028f3cb4e6f` plus the original adopted implementation blobs, published in `5345c611b6657b5bbe4255500d19dd3aa49ba799`. This is an earning-source claim, not a current-HEAD runtime claim. The actual Node is `/usr/bin/node`, v20.20.2, matching the earning result's recorded version; its current binary hash is retained in `node-identity.json`. No historical Node binary hash absent from that result is invented.

Before the game, native focused controller/lifecycle checks, source-exclusion probes and the equal-digest/corrupt-run-loop-JSON negative control pass. Corrupt canonical JSON fails before memory comparison or STEP. The initialized, finite, positive timing guard rejects null, zero, nonfinite, future and expired starts in a focused native check. The actual game initializes its start before commands and checks it on every request. No renderer observer is installed again over inherited saved diagnostic data; only the strict restore callback is attached. No AlreadyInstalled error occurs. A missing preflight-log parent directory was corrected before the first test or game child; the original error receipt remains.

The published low-resident Git loader pins all source reads, including sync/async descriptors, promise handles and Workers with empty environment/exec arguments. Native probes pass, actual source-read OID/SHA/byte triples match the inventories, and all 435 media pins match before and after. No mutable fallback, source-tree copy, media copy or foreign WIP overlay is used. CP932 Japanese text/font source and compiler identity remain the original earning chain; this run makes no new Japanese-caption rendering qualification.

At actual `onRestored`, after all host serializers and before STEP, `original/before-step-proof.json` passes all 536,870,912 memory bytes including 126,247 zero pages; all 4,415 globals in both instances; and all 19 host parts' full canonical JSON, every blob and all digests. Exactly 40 batches then reach 3139. The actual pre-input player sample is x592/y176, health words 3/3/3, grounded flag 8 and zero velocity. This closes the missing pre-input-coordinate observation in 1420.

## Actual input and consequences

The service clock, 100,000-block budget, entropy seed 42, cooperative execution and 800×600 viewport are retained. Every STEP is at most five batches; subsequent input holds are one to three batches with a separate release-consumption batch. No blind Left20 is repeated. Read-only `Cave.pxm`, `Cave.pxa` and `Cave.pxe` inspection establishes the local slopes and entity positions; selected native primary images show the actual floor. The original manual and actual Z response agree on jump.

| Batch | Actual consequence |
| --- | --- |
| 3139 | Current x592/y176, health3, grounded, entry-door floor image reviewed. |
| 3141 | Z down1/up plus release1: x592/y150.34375, airborne, health3; image reviewed. |
| 3144 | Left2/up plus release1: x571.599609375/y176, grounded, health3; image reviewed. Its `left-short-airborne.png` filename describes the intention, not the landed result. |
| 3147 | Left2/up plus release1: x536.7578125/y208, grounded, health3. |
| 3149 | Left1/up plus release1: x510.244140625/y208, grounded, health3; upper floor spike immediately left. |
| 3151 | Z+Left1, both up, release1: x487.744140625/y194.431640625, airborne, health3; upper spike crossing image reviewed. |
| 3153 | No-key STEP2: x463.427734375/y236.28515625, slope contact includes grounded bit8, health3. Upper spike crossed with a living landing. |
| 3157 | Left3/up plus release1: x409.98046875/y255.27734375, health3. |
| 3160 | Left2/up plus release1: x372.423828125/y288.46875, health3, grounded bit absent; leftward velocity −677 and downward velocity240 in raw guest units. |
| 3162 | Right1/up plus release1 attempts to brake before a grounded jump. Actual x359.833984375/y304, signed health−2 (raw65534), alive flag0; final image reviewed at lower floor spike. |

The final Right input did not halt the existing leftward descent before spike contact. This is the precise observed blocker: by the 3160 sample the approach was airborne too near the known lower spike for that two-batch brake/release bracket. No finer contact batch, input-dispatch completion, jump-at-that-point success or generic emulator bug is claimed. The 1420 inherited x592 coordinate is not reused as a substitute for this run's samples. No new save was requested, including no unhealthy diagnostic save or FIRST/BEST claim.

## Closure and limits

ONE original advances 63 of 900 allowed batches, uses eight of ten choices and five of six selected, personally reviewed PNGs. Normal QUIT is acknowledged, guest/native/root exit0, input queue0, all physical keys up, and all 18 ordinary input edges balance. Root, keeper, detached finite watchdog and board watcher join. Streams finish gzip CRC checks, EOF, finish and fsync. Weighted slot1 is released; finite900 admission uses the latest Heroes priority without preemption. Native disk monitoring samples minimum 1,737,834,496 bytes free on /home, above 1.5 GB. Independent process/log custody is retained in `cleanup.json`; no further emulator admission occurs.

Only this unique note is committed; the per-app perf entry is retained at `scratch/perf-suite/cave_story/jump-route-past-first-cave-spike-20261207T1480.json`. No production code change or new locked full-build pass is claimed. CPU/FPS are null; browser/touch/audio, package/distribution, authentic WARP and dual-engine quiet-box performance gates remain open. No box was created: ID/state/expiry/create/delete/stop receipt are all null. Foreign WIP and automatic-review rejected actions **and parts**, including LF20320 and Disciples1380 closeout, remain untouched; no old finalizer or closed endpoint is contacted. Evidence and own recovery patch are sealed before result.json, written last. Ownership is released and this single worker stops.
