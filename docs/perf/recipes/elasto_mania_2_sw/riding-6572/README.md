# Elasto Mania II shareware: branch-clock riding (2026-12-15)

Original level-1 drive/brake/release/rotation gameplay, ending in an ordinary
crash. This is Win98 emulator compatibility and performance engineering; all
keyboard input is delivered to the emulated guest. No game media or renderer
default changed.

The immutable local corpus is
`scratch/perf-suite/elasto_mania_2_sw/riding-6572-20261215/suite/elasto_mania_2_sw/`.
`recipe.json` and `recovery.json` pin the source, compiler, canonical base and
actual recorded module, original input, media, snapshot, WARP and recovery.
Evidence and retained negatives are in
`scratch/runs/elma2-perf-20261215T6572/`.

Source is main `6fe2453355633db4bd88cf17665a007b4fab5ee0`, with empty overlays.
The complete 162-input WAT/compiler/emitter closure matches canonical module
`e051e3bb66dfbfab1faf063e4780f1932c52e7274b7d15ec092811f3fa2bb5fd`.
The actual unnamed snapshot twin is
`b59ee0bae4abe7545684841840904b739a7b8a35861bf2922b1356cb1c848d5f`.
A borrowed named Sam twin was correctly rejected before the first replay call;
the exact unchanged `prepareModuleBytes` transform supplies the recorded twin.
There is no fingerprint migration or global-ordinal remapping.

Use Node 24.18.1+, `--branch-clock --clock=service
--cpu-blocks-per-second=20000000 --batch-size=200000 --entropy-seed=42
--screen=1280x1024`. Read the pinned exact argv and frozen-control ledger before
recovery. Original eight media paths were rehashed in place; no extraction or
copy is needed when the registered local manifest resolves them.

The fresh ride save is batch 2351, after Default Controls was dismissed and
before acceleration. Unchanged `tools/snapshot-verify.js` saves S at 2353 with
finite slide 20, continues 20 batches, restores C, and roundtrips R: PASS for all
512 MiB, every original mutable global (5150, one instance), all 21 host parts
and backing stores, all 4484 crossings, exact PNG and all 25 chunks. Reuse S;
do not boot/load again or migrate a historical save.

The measurement is 2353–2800: 447 actual `run` calls, 4470 actual guest
milliseconds, exactly 100 authentic presentation events (176→276). It meets
`active-100-presentations-v1`; it does not meet the legacy eight-second rule.
The maintained `tools/perf-elasto-active-suite.cjs` adapter admits that active
policy without weakening snapshot/replay checks. Validation reports one
measurement recipe and zero preparations.

Inputs contain balanced throttle/brake presses and releases, brief rotation,
and later direction changes in the original outcome route. The recorded window
contains the drive/brake/rotation interval and ordinary crash animation; the
result menu appears later and is excluded. Full 1280×1024 original and recorded
PNGs are retained. The PNG event paths are identical in the ordinary run and
recorder. Desktop PNGs and the CLI's DirectDraw-surface `--png` are different
capture paths and are not compared as byte-identical images.

Recorder mode is heavy, with complete scans and no scan ranges, promoted
writers, extra pure imports, guest writes or counter resets. Original END,
FULL `[1541953012,3439822157]`, GHASH `[2518819516,4216151235]`, 130173 export
crossings, 91503 imports, 1052 memory records and 11964381 memory bytes are
retained. Strict replay consumes all six segments and complete END; FULL,
GHASH, every byte of 512 MiB and all 5151 wrapped mutable globals match the
native start and END. Authenticated gzip recovery verifies SHA/CRC and yields
93259576 raw bytes, retained once with immutable hardlinks into the corpus.

Validate with:

```sh
node tools/perf-elasto-active-suite.cjs validate \
  --suite=scratch/perf-suite/elasto_mania_2_sw/riding-6572-20261215/suite \
  --required-apps=elasto_mania_2_sw
```

The initial 8d/5M window had only 36 presentations and is excluded. Its strict
FULL/GHASH/all-state replay passed; its wrapper compared desktop and surface
PNG paths and failed. The first 20M route fell early. Both outcomes, the named
twin fingerprint rejection, decoder/tooling negatives and their closed process
scopes remain retained. All current local heavy phases used exclusive ALL3,
finite native supervision, both EOF, actual Worker exits and awaited joins.
No compiler ran with a guest.

Quiet whole-engine CPU baseline: five original repetitions per required native
engine on owned `bx_y6nuppnt` (AMD EPYC, four cores). All ten ElmaII samples
pass FULL and all-memory/all-instance-global endpoint checks, native executable
identity, independent process custody and wait4 termination. Each unchanged
record pair also passes the maintained suite aggregate with required app
`elasto_mania_2_sw`. The median metric is whole-engine **user CPU**, including
startup, compilation, restore, tier-up and verification:

| Engine | Repeats | Median user CPU | CPU per actual presentation |
| --- | ---: | ---: | ---: |
| V8 | 5 | 3897.445 ms | 38.97445 ms |
| SpiderMonkey | 5 | 3147.561 ms | 31.47561 ms |

These are fixed-work CPU measurements for 447 calls and 100 actual
presentations, not browser throughput or shared-host headless fps.
`quiet/elma-cohort-qualified.json` retains all five maintained aggregate reports
and the original raw counters. Engine versions, ELF SHAs, module pins and CPU
metadata are in the retained environment and per-repetition records.

The planned two-game batch stopped on the later Claw sample's last-MARK versus
native-END memory mismatch. Its whole-batch `benchmarkVerified:false` remains
unchanged. No ElmaII repetition failed or was discarded; the complete original
ten-sample ElmaII cohort was validated independently from retained artifacts.
The failed Claw scope and all outputs were retrieved before archive:
`stop_b304ed9078630f41`, archived 2026-12-15T10:48:48.886Z,
original expiry 13:37:40.280Z. No endpoint was retried.

Five fresh original ElmaII `node --predictable` PMU repeats on owned
`bx_jaf3v532` passed strict FULL/GHASH, complete END and native START/END
512-MiB/all-5151-global checks. Actual `instructions:u` counts were
46099186808, 46281830042, 46305699202, 46269912671 and 46282200579;
median **46,281,830,042** for 447 calls, 89,400,000 retired guest blocks and
100 original presentations. Node was v24.22.1 / V8 13.6.233.17-node.58.
This counter covers the replay interval between verified START and last MARK;
startup, compile, restore and state verification are outside its enabled window.
It is a separate metric from the whole-engine CPU baseline above.

The exact own-box command used `sudo -n
/usr/lib/linux-tools-6.8.0-117/perf`, actual target PID/start identity,
`--delay=-1`, real control FIFOs and five-byte ACK `61636b0a00` at both
boundaries. Enabled and running times matched in every sample. Every measured
scope had both EOF, awaited exit and an empty process group. Independent
calibration checked complete END before each sample. No optimization gain is
claimed. All companion Claw default PMU repetitions also passed; this does not
waive the earlier CPU-batch negative.

The first PMU box, `bx_r333ppt5`, failed before replay because sudo discarded
the plan environment variables. No PMU sample from it was accepted. Its raw
failure and missing-planned-output evidence remain retained; it was archived
at 10:54:58.192Z (`stop_67d6a78457a9def0`, expiry 12:38:38.114Z).
The fresh successful scope passes explicit argv, and was archived at
11:00:37.702Z (`stop_037941ede064ce97`, expiry 12:42:33.848Z).
All three owned boxes were SHA-backcopied before verified archive, with finite
TTL and independent watchdogs. No owned box remains running.

`qualified-recovery.json` in the corpus (tracked here as `recovery.json`)
adds final measurement/lifecycle metadata while preserving the original
capture-pinned `recovery.json` unchanged. The corpus `measurements/` directory
hardlinks the original records, reports, environments, receipts and replay
helpers. Rebuild with Node24 and the pinned Git source reader under exclusive
ALL3 with no guests, using `tools/build-compile-wat.js --out=OWN/current.wasm`;
verify all 162 inputs and the canonical SHA, then apply unchanged
`prepareModuleBytes` to unnamed bytes and verify the recorded module SHA.
The final source audit at main `70761e3b3` matches the entire capture compiler,
WAT and emitter closure; intervening changes are documentation only.
