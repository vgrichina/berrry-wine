# Solitaire retained1036 perf-suite entry

Run: `scratch/runs/solitaire-authentic-fixed-work-suite-entry-20261206T1656/`.
Parent task: T-797f7d86-2926-4c12-9343-2d1e89762b43. This completes one
Solitaire entry, not the corpus task.

The authentic source is
`scratch/runs/solitaire-legal-progress-and-complete-audited-workload-20261206T1036/`.
The original gzipped stdout has exact boundaries S240/1195 ms and
S2240/11195 ms: 10,000 virtual guest milliseconds, 2,000 run calls.
The original display ledger proves **one** changed GDI publication inside
the window. Publication 2 is after the endpoint and is excluded. DirectX
presentation counters are zero; logical frames and achieved FPS remain null.
The final screenshot shows the gameplay tableau, score 18 and time 11.

`suite/sol/recipe.json` is a real game-measurement recipe. Its artifacts are
regular hard links to retained bytes, with a new capture descriptor that also
pins the original raw global-boundary sidecar. No foreign recipe was edited,
no duplicate module/snapshot/replay data blocks were allocated, and no ABI,
import/global identity or endpoint expectation was changed. The materialization
map records source paths; deleting a task link does not delete the source.
This task launched no original game and performed no local replay timing.

The exact snapshot twin remains SHA-256
`c162e2845afeded3715f42741f7d843d02279e55214fd460c2f0fb8dad0c0add`;
the decoded WARP remains
`916d71f583f049a09964f3a5d0bd9225c440b759e20dae57012b0765446e8aca`.
Static grammar audit and gzip byte recovery agree with the retained producer.
Every timed Solitaire sample checked both 536,870,912-byte memory endpoints
and all 4,412 mutable globals, as well as strict full WARP hash/counts/marks.

The maintained `bench-box.js` queue used the existing Caesar III capture as
its second batching workload, five repetitions per game and engine, 20 total.
All passed. Solitaire's actual middle receipts by whole-process USER+SYS were:

| Engine | CPU ms | CPU ms / guest second | CPU ms / GDI presentation |
| --- | ---: | ---: | ---: |
| V8 16.1.73 | 2950.195 | 295.0195 | 2950.195 |
| SpiderMonkey C162.0 | 2165.954 | 216.5954 | 2165.954 |

CPU includes startup, compilation, restore, tier-up and verification, all
engine threads, measured with wait4; it is not replay-window-only CPU.
These are baseline observations, not an optimization comparison. AMD EPYC,
four cores, x64; complete lscpu, native engine identities, custody and exit
receipts are in `quiet/`. Actual median repetitions are V8 rep 3 and SM rep 0.

One command revalidates the Solitaire medians and prints the suite metrics:

```sh
node tools/perf-suite.js run \
  --suite=scratch/runs/solitaire-authentic-fixed-work-suite-entry-20261206T1656/suite \
  --records=scratch/runs/solitaire-authentic-fixed-work-suite-entry-20261206T1656/median-records \
  --required-apps=sol
```

Quiet box `bx_gvf89w55`, created 2026-12-06T16:54:32.899Z, was verified
archived at 16:56:02.907Z after retrieving evidence. Stop operation
`stop_9559cc0770f34a99`; original expiry 19:44:32.899Z. The independent
benchmark watchdog was armed before allocation. No deletion was needed.

Tooling fix `52c7b978e` carries the audited presentation provenance into
live-runner receipts; previously a valid GDI capture failed receipt validation
because that field was omitted. The authored GDI regression and existing runner
controls pass (21 + 11), with the full locked build. Capture module/source facts
remain the original retained build, separate from this tooling commit.
