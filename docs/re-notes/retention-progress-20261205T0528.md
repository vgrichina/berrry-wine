# Closed replay retention, 2026-12-05 05:28

Reclaimed **17,427,445 bytes** by replacing one CLOSED superseded Claw raw
replay with a verified gzip. Evidence is in
`scratch/runs/retention-20261205T0528/`. This continues the closed 0515
inventory and its uncommitted WIP note without modifying either. The latest
laptop storage RELEASE (2026-12-05 00:29:05) governs eligibility.

The single original was
`scratch/perf-suite/captain_claw_demo/history-service-window-20261202/window.warp`:
23,554,860 bytes, SHA-256
`faeac325fc5e1d92563bddb6390e24559faaf000d8768ea54429a89b83d8c2f5`.
Its archive is
`scratch/perf-replay-archive/20261205T0528-closed-claw/window.warp.gz`:
6,127,415 bytes, SHA-256
`53ef0b082e93894d137ddf9d2d7b571f1b8e6dd8a41f1d19d8cefc73eaede37f`.
The same directory's `ledger.jsonl` records verification before raw removal,
then reclamation. Savings above exclude the compact evidence/ledger overhead.
The earlier shared archive ledger remains byte-identical.

Eligibility uses concrete terminal evidence: the historical d8 and SpiderMonkey
receipts are complete with exit 0 and verified replay; the later replacement
gameplay run passed and records all seven native scopes closed. Historical
benchmark/profile/census results have archived box states and stop receipts.
The old benchmark's `cleanup-required` label concerns deletion permission;
its actual archived receipt satisfies the owner's stopped/archived policy.
No old box or endpoint was contacted. `collection-status.json` explicitly
identifies the two-presentation service window as replaced. Current capture
references to the history directory preserve provenance.

Both eligibility and immediately-before-removal checks treated all **1,580
pending-qualification jobs as OPEN**. None pins historical recipe SHA-256
`b869592a306da1818ce1e35f16e87c60ef8516565331c895b316ff86eb9a70cd`.
Claw's open jobs instead pin recipes `5fbe7bf0…` (1,491 jobs) and
`caccd81b…` (89 jobs); their distinct exact replay inputs remain intact.
Current and open-pinned recipes, matching historical references, closure-proof
hashes and the complete job-path/hash inventory are retained in
`eligibility.json`; `pre-reclaim.json` repeats the pin check. No pending job
was reclassified as closed.

All **77 other raw inventory paths**, totaling **6,882,283,521 bytes**, were
rehash-verified against 0515 after reclamation. Current/open inputs,
continuation segments, fixtures and inputs lacking complete eligibility proof
remain retained. This is a bounded one-file eligibility decision, not a claim
that other eligible inputs are globally absent. One postflight evidence write
was refused by the headroom guard after the hashes passed; a later finite
wait admitted the report without repeating any raw mutation.

The NEW 0528 reservation permits 15,000,000 bytes including a 1,000,000-byte
final reserve; the old combined 3 MB interpretation does not apply. Explicit
coordinator updates authorized 0530 whole remaining 88,533,498 bytes during
archival and 0534 whole remaining 90,538,502 bytes during finalization.
Only totals changed; caps/reserves and the 6,000,000,000-byte floor stayed fixed.
The initial whole-batch write gate refused without creating evidence files;
work waited for headroom. Across 581 archive-phase guard samples, minimum free
space was 6,097,698,816 bytes and minimum after remaining reservation was
6,015,717,794 bytes. Own consumed bytes are subtracted once. The archive is
included in the task cap; no large staging copy was made.

Recovery: ensure sufficient disk headroom, decompress the gzip to the original
path, then verify the raw size and SHA-256 above before replaying. For example,
from the repository root:

```sh
gzip -dc scratch/perf-replay-archive/20261205T0528-closed-claw/window.warp.gz > scratch/perf-suite/captain_claw_demo/history-service-window-20261202/window.warp
sha256sum scratch/perf-suite/captain_claw_demo/history-service-window-20261202/window.warp
```

The actual recovery check streamed decompression into a hash/count sink,
recovering exactly 23,554,860 bytes and the original SHA before deleting raw.
It also rehashed the raw immediately before removal. Other historical inputs,
modules, snapshots, engine results, source recovery and manifests remain in
place; manifests keep the original raw identity, recoverable through the ledger.

No emulator, replay execution, benchmark, capture, worker, SQLite operation,
rejected action or deployment occurred. This is Windows 98 emulator
compatibility-input retention. Only this ready note is published. No production
code changed, so build/runtime tests are unnecessary; gzip round-trip, pin,
closure, retained-inventory and ledger checks are the focused validation.
Box ID/state/expiry/stop receipt are all null for this task. Final publication
and artifact hashes are recorded in `result.json`, written last.
