# Alpha Centauri Mine: ordinary turn reaches Spartan eradication

Evidence: `scratch/runs/alpha-centauri-work12-to-completed-mine-20261206T060039/`.
Original Windows demo input compatibility engineering; no guest writes or
emulator changes. **Mine completion and work advancement were not achieved.**

One original S7270 restore used the requested recipe's `restoreArgs` verbatim,
snapshot SHA256 `9cc8b87555f3a2091ff944fae51f68c7cf4988f1ddca1606811d4ad745407801`,
historical module SHA256
`613b8a3ed691958abcb7aecf253161b2f16402fbc3fc36e5993c380208f10cb6`.
The original and a preceding harmless fixture both passed strict immediate
full 512 MiB memory, three instances, 4411 mutable globals per instance and
19 host-part checks. The fixture itself restored its existing normal snapshot,
qualified the exact read query, balanced numeric keyboard/mouse commands,
consumption/dispatch, PNG, snapshot/status/save DONE and ordinary Quit. Its
successful process exit and both pipe EOFs were awaited before the original.

Fresh images confirmed Menu (63,538), Action (40,430), then Skip Turn
(247,430). The waiting Scout changed selected unit 0 to -1, with its display
showing ALREADY MOVED. Formers9 retained position (46,22), Mine order6,
work12, spent3 and terrain flags1052674 (Mine bit0x10 absent).

An early normal **S7371** save completed before ending the turn:
`game/selector-route.wasnap`, SHA256
`13d3c05ab9d9d973f11242e5af860d2d6a161c0c818a8c03f3476bb729d39396`.
Offline verification checked all23chunk hashes/lengths and trailer, execution
fingerprint, three instances and19parts. Named sparse-memory reads confirmed
selected -1, Formers9 order6/work12/spent3 and absent Mine bit at (46,22).
`progress-resume-recipe.json` changes only the snapshot-load argument and
checkpoint metadata; this save was never restored again. S7270 remains intact.

The fresh Turn Complete button (894,584) then ran the ordinary turn. After
130advances a Security Chief dialog reported **Spartans seize Gaia's Landing;
25energy credits diverted** (`game/07-after-turn.png`). Its visible OK
(511,431) was dismissed once. After60more advances the next modal explicitly
reported **the Spartans have eradicated the Gaians; Lady Deirdre and her staff
escaped in a colony pod** (`game/08-security-dismissed.png`).

The vehicle table changed during this capture/eradication flow. The old
index9 subsequently described a different owner/prototype/position. Its
work0/order transition, and the query's terrain flags at that replacement
unit's tile, **do not prove completion of the original Mine**. No selector
census, repeated threshold analysis, Mine cancellation/reissue or speculative
guest patch followed. The concrete ordinary-turn prerequisite is **prevent
the imminent Spartan capture of Gaia's Landing before ending the turn**.
No defensive route was established within this task's single-original scope.

Actual original totals:311advances,5UIchoices,1normal save,87matched request
files. Every request used at most5TOTAL advances, with55sACK deadlines.
Two weighted slots were held; bounded300s resource admission was separate
from ACK timers. Original sampled minimum free disk1544818688bytes exceeded
the1.5GB floor. Fixture and original both quit ordinarily with exit0, bothEOF,
no signals/leaks/UNKNOWN/resend/second original. All six process IDs were
checked absent. No workers or boxes; box ID/state/expiry/stop receipt are null.

426fresh source pins covered runtime/input/MIDI/compiler transitive paths and
build files;171fixture and173original actual loaded records matched their
pins. All512game media passed preflight, with526input identities prepared
before original transport. Module hash matches its retained compiler facts;
the two current source differences from historical facts were recorded, not
treated as this module's source identity. Historical host byte identity remains
unproved. Postflight shared build-calibration/build-records/build-steps drift
is explicit in `analysis.json`; the evidence finalizer changed only after both
runtimes closed. Each invoked Node child used explicit v24.18.1 and its own
executable SHA256/zstd checks. No maintained code fix or build was needed.

Performance is explicitly **missing-capture**: no WARP was recorded for this
continuation and the task excluded heavy captures/benchmarks. The existing
perf-suite recipe is not a measurement of this run; CPU numbers remain null.
Evidence result.json is published last after documentation and cleanup.
