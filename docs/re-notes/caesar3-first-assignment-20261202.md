# Caesar III Assignment 1: bounded construction attempt, 2026-12-02

Evidence: `scratch/runs/20261202-caesar3-first-assignment/`.
Task: `T-c2cdfca7`, one nonpublic original-demo gameplay investigation.
**No completed service building or mission-complete screen was demonstrated.**
The concrete runtime blocker is two externally terminated native scopes;
the sender and reason for SIGTERM are unknown. No emulator defect was proved.

## Original media and current build

All 114 registered media paths were present before execution and unchanged
after both scopes. No fetch, reinstall, asset overwrite or media copy occurred.
The original installed `c3.exe` SHA-256 is
`d7c73f21d3837b1fc465a6035f4fea6ab5a7eddf62907c72c4dd076a5193d236`.
The complete manifest, sizes and hashes are in `media-before.json` and
`media-after.json`.

A fresh `flock /tmp/wine-build.lock bash tools/build.sh` passed. The retained
`current.wasm` SHA-256 is
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
All 152 compiler-input hashes matched the source immediately after the build;
the DirectX input matches authorized SHA-256
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
`provenance.json`, `watx-facts.json`, `working.patch` and
`untracked-sources.patch` preserve the Git anchor and source recovery inputs.
The 229 host-source pins collected during the fresh scope remained unchanged
at postflight. These are source observations, not a fail-closed read audit.
No retired GetCaps source or historical module was executed.

Both launches explicitly set `WA_SKIP_EXE_COMPAT_PATCHES=1`, retain the
original **The new governor** name, and use ordinary mouse/keyboard commands.
There are no guest memory writes, gameplay patches, cheats or synthetic
acknowledgements. Guest input here tests Windows 98 emulator compatibility.

## Personally inspected results

The original briefing says **Assignment 1 – Aventine**, **Population 150**,
and **Immediate Goal: Build some houses**. The first scope demonstrates:

- February 500 BC, population 0 and treasury 2000, followed by visible
  Spacebar pause (`05-paused-confirmed.png`).
- Ten placement clicks along the existing road; visible housing plots and
  treasury **1940** (`06-housing-placed.png`). The clicks do not imply ten
  distinct occupied houses or a fixed per-click cost.
- After ordinary simulation, occupied tents, **population 30**, April 500 BC
  (`07-occupied-housing.png`).
- The water submenu offers **Well – 5 Dn**. The first submenu coordinate
  missed; subsequent placement attempts report **Must build on cleared land**
  and leave treasury unchanged. No well was built.
- Escape, used mistakenly to cancel a tool, leaves the city for a demo
  advertisement (`12-water-simulation.png`). That image is neither a service
  consequence nor an assignment-completion screen.

The separately launched fresh scope repeats the default-name/briefing/city
route, visibly pauses and places housing. The Clear land tool at `(730,315)`
and a map click at `(460,490)` reduce treasury **1940 → 1936**
(`fresh/05-cleared-well-site.png`). Selecting Well from the submenu at
`(440,442)` and clicking the same map point still produces **Must build on
cleared land** (`fresh/07-well-built.png`). The filename expresses the intended
checkpoint, not a successful build. The attempted right-click inspection
does not produce a well information panel (`fresh/08-well-info.png`).
This establishes an ordinary demolition cost and rejected construction,
not the requested additional working service/building consequence.

## Commands, execution bounds and closure

`command.json` and `fresh/command.json` contain the literal CLI vectors.
Both use `test/run.js --app=caesar3_demo --screen=800x600
--batch-size=50000 --control-stdin --frozen --no-build
--wasm=<run>/current.wasm --clock=batch --tick-ms-per-batch=200
--quiet-api --quiet-blocks --no-close --repaint-every=1000000`.
The retained `controller.cjs`, request JSONs and `commands.ndjson` files
record the actual balanced mouse presses, Space keypresses, simulation steps
and PNG commands. Only acknowledged commands count as executed.

Each native scope held one free emulator flock slot; the registered app does
not request `bigMemory`. There was no overlapping game run from this worker.
The controller's disk guard independently polls while the game subprocess
executes and terminates it below 1.7 billion free bytes. No disk-guard event
was recorded. The fresh supervisor had a 270-second runtime deadline and a
290-second cleanup deadline, with a 300-second CLI limit. Neither supervisor
reached its deadline before external termination.

- First scope: `native/receipt.json`, 16:42:35–16:46:33 UTC,
  **supervisor SIGTERM**, child signal SIGTERM, `leaked:false`.
  Its last completed request was 8, batch 11630. Request 9 was written before
  observing the terminal result but was never processed. The first controller
  buffered stdout and was killed before its final write, so its game output
  log is unavailable; command acknowledgements and PNGs remain.
- Fresh scope: `fresh/native/receipt.json`, 16:47:32–16:48:53 UTC,
  **supervisor SIGTERM**, controller exit 0 after its signal handler,
  `leaked:false`. The exit 0 does not make this a normal gameplay completion.
  Its last completed request was 2, batch 6210. Request 3's broader clearing,
  well placement and simulation were never processed. `fresh/output.log`
  records orderly SIGTERM shutdown.

Both scopes are closed, their four tracked PIDs were independently absent,
and no stale endpoint was contacted after terminal observation. No further
restart, source repair or qualification exercise was attempted. The next
ordinary construction attempt needs a demonstrably cleared well footprint
and a native scope that survives long enough to inspect the result; neither
construction refusal alone establishes an emulator bug.

Only this new note is committed. The requested service/mission milestone,
population 150, browser/touch/audio qualification, performance and Tier A
promotion remain open. No snapshot, WARP, ops CPU/FPS measurement, remote box,
worker, Wine reference run or public deployment was used. Box ID/state/expiry,
creation/deletion times and stop receipt are all null. Evidence metadata is
published last in `result.json`.
