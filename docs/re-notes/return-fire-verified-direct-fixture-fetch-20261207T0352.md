# Return Fire verified direct fixture fetch — 2026-12-07

T-12552c6e now has maintained automatic direct-ZIP recovery in
`tools/fetch-fixture.js` for `return_fire_demo`. This is Windows 98 emulator
compatibility fixture recovery. No game, browser, input, snapshot, WARP,
profile, benchmark or Boat ran; CPU and FPS are null.

The original distribution and original extracted payloads remain distinct
identities. `test/binaries/SOURCES.md` delegates candidate provenance to
`test/candidate-corpus/manifest.json`. Its existing Return Fire source is
`https://archive.org/details/Rfire`, with direct package
`https://archive.org/download/Rfire/RFIRE.zip`, SHA-1
`d0adc4af348f0e255d60d59c8ba24b760d3cb729`. The maintained recovery note and
commit `4fce785aed001f87a847359e9fca414ee2b46d64` corroborate the 942701-byte
original ZIP and SHA-256
`8e55e2761753d1773cbf52d86eb30900a977f7b281ccc920ffb80fbb5b5e56be`;
these two existing observations are now structured package fields. The
separate tracked `return-fire-demo-files.json` inventories all 58 original
payload sizes and SHA-256 values, including DEMO.EXE
`b3407ec82d5e8d181116d2bb7a4998ff180773f3b6f91e98e7156979f3859a63`.
No new historical hashes were inferred.

Recovery command, from the repository root:

```sh
/opt/actions-runner/externals/node24/bin/node tools/fetch-fixture.js return_fire_demo
```

`--plan` and `--status` are read-only. When the destination is absent, the
default command uses the existing bounded downloader, validates package
size/SHA-1/SHA-256 and the complete ZIP, then validates every original payload
size/SHA-256 before publication. It extracts unchanged into
`test/binaries/candidates/return-fire-demo/RFIRE/`, generating only the host
`.wine-assembly-browser.json`: 57 companion URL/VFS/size entries relative to
the RFIRE root. The empty original TESTDIR.TMP is included. No installer is
executed. Local completion also verifies all 58 payloads and exact companion
mappings; mere presence cannot qualify recovery.

An existing incomplete destination, malformed browser inventory, same-size
payload corruption or concurrent sync is preserved. No download or merge is
attempted over a preexisting partial destination. A destination appearing
during acquisition wins over the owned stage. Exclusive publication links
retain the existing no-overwrite behavior, then owned staging links are
removed before the final payload identity assessment.

Validation: `test/test-fetch-fixture.cjs` passes 101 checks, including generated
stored/deflated ZIPs downloaded over actual loopback HTTP, exact registered
extraction destinations, independent package and payload identity failures,
invalid ZIPs, companion mappings, symlink refusal and partial/concurrent sync
preservation. Synthetic pins exist only in isolated temporary fixture inputs.
Tracked tests never read run evidence. The locked full build passed.

The actual default recovery command returned exit 2, `local-partial-sync`.
The existing destination lacks all 58 registered payloads and its browser
inventory. Its retained entries, including inode/timestamps/content hashes,
were unchanged before and after the command. No public download occurred;
current upstream availability and fresh original extraction remain untested.
Finish the existing laptop sync, or have the owner resolve its partial tree
before running recovery into an absent destination. Do not remove it blindly.
There are no new gameplay, audio or performance claims, and historical
failures and closed endpoints remain unchanged.

Evidence and executable preservation audit:
`scratch/runs/return-fire-verified-direct-fixture-fetch-20261207T0352/`.
Per-game entry:
`scratch/perf-suite/return_fire_demo/verified-direct-fixture-fetch-20261207T0352.json`.
Recovery uses the published Git source plus retained relevant patches and
the recorded original package URL/identities; no source or media archive was
copied. No runtime slots or boxes were acquired; box ID/state/expiry/stop
receipt are null.
