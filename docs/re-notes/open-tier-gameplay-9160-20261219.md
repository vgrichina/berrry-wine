# Forsaken original demo: bounded attempt 9160

**UNREADY.** The current canonical emulator reached the original Volcano player
world and its normal pause menu. This worker proved neither an ordinary player
consequence nor normal game Quit. No emulator repair was established or committed;
the existing white-viewport TODO remains open.

The selected registered app was `forsaken_demo`, following the open
`NEW-GAME-FORSAKEN-CURRENT-NAVIGATION-20261108` item. Selection and ownership were
announced within the initial five minutes. This title already has historical
controlled-gameplay evidence in [forsaken-demo.md](forsaken-demo.md); this attempt
does **not** establish first-ever gameplay support. The historical white-frame
diagnosis is not reproduced or repaired here. All guest input and read-only state
observations served Windows 98 emulator compatibility, with no real-user capture
or security work.

## Original package and launch

The local fixture was incomplete: only 219 original files remained, and its
browser manifest was absent. The exact original demo ZIP was recovered from
`https://archive.org/download/FORSAKEN_201610/FORSAKEN.zip`:

- 42,762,069 bytes; SHA1 `2b8083248a8772710a0ae446e3442ca2b1ac5aab`.
- SHA256 `a651e634cada15cb596fb4fdf2f54ffecd4754dd29a8ee86fa79973a430c8c61`.
- All 22 ZIP members passed size/CRC/SHA checks. The original `DATA.Z` contains
  **872** installed members; every retained original matched the recovered bytes.
- Only missing members were written, using exclusive creation. Existing files
  and inodes were preserved. The maintained corpus manifest generator produced
  the registered flat `C:\` mapping. There are 872 originals plus that manifest.
  No installed configuration, registry, save, quality or clock state was invented.

The original executable is launched by the existing `lib/apps.js` registration,
with no custom command line or startup registry. The original on-screen notice
restricts use to personal use and prohibits publication/copying without approval.
Recovery stayed local; no media was committed, uploaded or deployed. The verified
ZIP was discarded after extraction to preserve the disk floor. The ignored
`recover.cjs`, `prepare.cjs` and `original-media.json` retain its exact recovery
recipe and complete original-file hashes. An initial count assertion of 873
archive members failed before fixture mutation; the corrected count is explicit.

## Fresh observations and finite scopes

Both runs used Node 24, the registered app, maintained control and
`tools/native-supervise.cjs`, one emulator slot, explicit `--max-batches=1000000`,
`--max-seconds=580`, and a separate fixed 600-second native deadline. They used
640×480 and default guest service clock/audio/settings, with no CPU rate or
optimization changes. No third scope was launched or old endpoint reused.

1. **First scope, port 19160:** began at 07:02:25 UTC. The initial 200,000
   instruction quantum made menu inspection too coarse; it was reduced to 1,000
   through the existing control command. Ordinary Enter navigation reached
   Single Player → default Normal → Start / Volcano → briefing. The textured
   teal room first appeared at batch **39815**, already inside the reserved Quit
   phase. `volcano-afterload.png` shows the doorway, crosshair, volcano message
   and five lives. No firing or movement was then attempted. Escape opened the
   normal pause menu; Up selected **QUIT TO MAIN MENU**, and Enter was delivered.
   `quit-main-selected.png` preserves the selection. Resource loading followed;
   normal exit was not completed. Final state at **48069** had EIP `0x4cd2df`,
   guest Quit false, no modal and all physical keys released. Explicit harness
   Quit closed it after **592.923 seconds**. The native receipt records exit 0,
   no signal, no termination and no tracked leaks. Sampled minimum free disk was
   1,596,669,952 bytes. The invoking tool separately returned **143**, cause unknown.
2. **One authorized correction, port 19161:** a fresh 600-second scope began at
   07:12:54 UTC with quantum 1,000 to correct the demonstrated controller
   granularity problem. Repeated original loading/intro cycles did not establish
   controlled play. The documented 200,000 loading quantum was subsequently used,
   alternating with 1,000 for menu input; default clocks/settings were unchanged.
   `menu-arrival.png` is an intro scene, not player consequence. During the Quit
   phase, `exit-menu.png` shows the actual main menu. Up/Enter exit attempts did
   not establish normal Quit. Final state at **98037** had EIP `0x4cd2c2`, guest
   Quit false, no modal and all keys released. Harness Quit was acknowledged;
   the guest log reports **577.359 seconds**. The invoking tool returned **143**.
   The native supervisor receipt is **missing**, so native exit, signal, minimum
   disk and complete tracked-child cleanup are **UNKNOWN** for this scope.

The resource-loop addresses are consistent with the previously documented
[black conversion intervals](forsaken-threaded-black-20261107.md); they are not
new proof of a stuck scheduler or white-rendering fault. The known native PIDs
and both listeners were absent after closure. First-scope tracked children were
absent; missing second-scope custody records are not reconstructed as a clean wait.
Input receipts balance **12 down/up pairs** in the first scope and **13** in the
second. A longer balanced Escape hold in the second scope remained ordinary input.

## Source, verification and replay limits

Run evidence: `scratch/runs/open-tier-gameplay-9160-20261219/`.
Canonical base: `ca85e9882fd6a34b8e1690e1655a1996d0ca626f`. Shared foreign WIP was
excluded by the existing Git source-view loader. All **138** actual source reads
per run match canonical Git. The compiler closure's **163** input hashes, module,
map and facts match the previously passed full Node 24 locked build at
`scratch/runs/disciples2-map-encounter-9128-20261219/build.log`; rebuilding unchanged
compiler inputs was unnecessary. There were no production code changes requiring
a new regression or build. Relevant tracked runtime/compiler files remained
unchanged through `db9ddf7df56c251ad457486eff20a2a5a2582ad6`.

Module SHA256 is
`90891bc0609bac33acb4b7fe6189310f0e302a06f5470d47ea456a6d46919cf0`.
Both actual compile observations match the maintained `prepareModuleBytes` twin,
SHA256 `d8bcf0086801fbefe67d762308428ea60c017101110b8f5526d9d3879b342d27`.
Postflight verifies all 872 original hashes, unchanged manifest, compiler inputs,
runtime source pins, twin identity and balanced physical input. Logs use verified
lossless gzip; selected named screenshots remain, without a frame series or source
archive. Hardlinked modules/facts must be copied privately before modification.

The [perf preparation](../perf/recipes/forsaken_demo/first-gameplay-9160/README.md)
is excluded from measurements. No exact future schedule was bound for a snapshot,
no seed was created, and no snapshot verification or complete WARP is claimed.
A raw 512-MiB snapshot would breach the disk floor; no compressed full-memory
comparison was implemented. No replay, CPU/FPS number or performance gain follows
from this attempt. No test box was created: box ID/state/create/delete/expiry/stop
receipt are all null.
