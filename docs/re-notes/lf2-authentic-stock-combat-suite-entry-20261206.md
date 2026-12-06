# LF2 retained stock-combat perf-suite entry

Run: `scratch/runs/lf2-authentic-stock-combat-suite-entry-20261206T1710/`.
Parent task: T-797f7d86-2926-4c12-9343-2d1e89762b43. This advances one
authentic LF2 entry; it does not complete the corpus goal.

The source is the retained original
`lf2-stock-ai-combat-replay-20261206T021019`: stock P3 Rudolf versus
Computer Deep on Difficult. The original stdout, combat ledger and raw
recording agree on S4756..4806, exactly 10,000 virtual guest milliseconds,
50 run calls and 178 presentation events (main counter 3456 to 3634).
The extra neutral advance to close END lies outside the window. Historical
player damage receives no new credit. Logical frames and achieved FPS are null.

The isolated runnable recipe is `suite/little_fighter_2/recipe.json` inside
the run. Replay, snapshot, source module and original full global sidecar are
regular hardlinks to unchanged retained bytes. The exact actual snapshot twin
is reconstructed using the supported `prepareModuleBytes` transformation and
checked against the original retained SHA before writing a unique 2,694,373-byte
module. It is not interchangeable with the base D9 module.

| Input | SHA-256 |
| --- | --- |
| Original source module | `d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801` |
| Actual snapshot twin | `aeb03b5df80acbab0260348b407a91ee3abb157fe1d3d07067bf3cbce6466dfb` |
| combat.warp, 268,753,280 bytes | `c25ddf04b3ec596a68c50464e695ae12eca4e41e692fcbfae5dcd370c94dfc1b` |
| Original full globals | `06600c0a266c56669949b1da4005110abde624e6c17896ec133bf154b4581b40` |

The static grammar audit validates module/import ABI, every crossing, consecutive
batch marks, both segments, complete END/EOF, 3,919 export and 74,912 import
crossings, and the original full final hash. Every timed repetition checks
all 536,870,912 memory bytes and all 4,412 actual mutable globals at both
endpoints. No endpoint, ABI or import was repaired. Offline mismatch controls
reject changed globals, memory hashes/sizes, missing endpoints, final hashes,
counts, batches and loose checks. Existing retained-window and global-observer
tests pass (21 + 6). No maintained implementation change required a build.

The maintained `tools/bench-box.js` measured LF2 plus the unchanged retained
Solitaire1656 entry, five repetitions per engine per game, 20 verified samples.
An initial plan rejected Caesar III because its original sidecar lacks full
memory endpoints; no box existed at that point. Solitaire supplies the required
unchanged compatible second workload. No original game or local timing ran.
The task's first offline observer fixture assumed i32-only globals and failed
before checking values; typed i32/i64/f32 decoding corrected that fixture.

Actual middle LF2 receipts, selected independently per engine by USER+SYS:

| Engine | Repetition | CPU ms | CPU ms / guest second | CPU ms / presentation |
| --- | ---: | ---: | ---: | ---: |
| V8 16.1.73 | 3 | 3151.931 | 315.1931 | 17.7074775281 |
| SpiderMonkey C162.0 | 4 | 2030.446 | 203.0446 | 11.407 |

CPU is wait4 whole native engine process USER+SYS, all threads, including
startup, compilation, restore, tier-up and verification. It is a baseline
observation, with no optimization comparison or steady-state FPS claim.
Individual counters, ELF hashes, custody/termination receipts, full lscpu and
module identities are retained in `quiet/` and `median-selection.json`.
The host reported AMD EPYC and four cores, x64.

The independent <=3-hour watchdog was armed before allocation. Quiet box
`bx_qkhmyz5n` was created at 2026-12-06T17:09:38.951Z with server expiry
19:59:38.951Z. Evidence was retrieved before stop operation
`stop_6b00cf1fdc91abf0`; archived state was verified at 17:11:09.657Z
(stoppedAt 17:11:09.097Z). Archived is the normal completed state.

Revalidate the selected receipts without rerunning engines:

```sh
node tools/perf-suite.js run \
  --suite=scratch/runs/lf2-authentic-stock-combat-suite-entry-20261206T1710/suite \
  --records=scratch/runs/lf2-authentic-stock-combat-suite-entry-20261206T1710/median-records \
  --required-apps=little_fighter_2
```

`materialization.json`, `recovery.json` and the retained producer's original
source diff/pins record recovery. The canonical LF2 recipe and older002452
capture remain separate. No worker, guest write, new media, emulator slot,
Wine reference, public deployment or foreign recipe edit was used.
