# Drakan loading cause investigation — 2026-12-19, task 9496

**The NULL-surface blocker remains unresolved.** One fresh original reached
New Game → Normal → Loading with probes armed, then an unexpected incoming
SIGTERM stopped the native supervisor before the failed consumer was reached.
No failed producer, failing HRESULT, consuming texture identity or causal
emulator mismatch was established. No production change or guest patch was
made. Evidence is `scratch/runs/drakan-loading-cause-9496-20261219/`.

## Fresh scope and actual observations

This task follows [9480](drakan-source-blocker-9480-20261219.md),
[9168](drakan-loading-api-9168-20261219.md) and
[9152](drakan-current-world-9152-20261219.md). The earlier NULL transfer is
still a NULL surface receiver before GetPalette, not a missing method on a
valid surface. Earlier closed endpoints, including 19480, were never contacted.
Disassembly, input and API tracing served only Windows 98 emulator compatibility.
No Wine reference was used.

The original beta warning and unchanged Riot Engine Options were personally
reviewed and accepted using balanced ordinary input. The reviewed screenshots
then show the genuine main menu, New Game hover, difficulty dialog, Normal
hover and Loading screen. These establish the route, not a living world.

The fresh endpoint was 19496. Probes were armed directly through the maintained
`--value-probe=...` CLI option from startup; no control eval was used. Maintained
selective API tracing recorded surface creation, QueryInterface, palette,
descriptor and Release calls. A task-local read-only observer streamed bounded
scalar texture/surface metadata from the existing ValueProbe callback and
would stop on the exact NULL receiver before the indirect call. Its isolated
callback control passed; actual guest delivery is demonstrated by 7,394 ordered
events with consecutive sequence numbers and matching observed site/EIP.
The NULL-stop path was not exercised in the original.

Retained probe coverage is:

| Site | Observation | Hits |
| --- | --- | ---: |
| `00430df0` | Texture constructor entry | 2,010 |
| `00430e30` | Texture creation entry | 1,012 |
| `0043113d` | Source CreateSurface return | 1,012 |
| `00431184` | Source SetPalette return | 144 |
| `004311be` | Source texture QueryInterface return | 1,012 |
| `00431936` | Release/clear block | 266 |
| `00433683`, `004337f1` | Copy/conversion blocks | 15, 129 |
| `00433965` | Third copy block | 0 |
| `00439cad` | Clone descriptor setup | 897 |
| `00439d44` | Clone CreateSurface return | 897 |
| `00439c85` | GetPalette receiver site | 0 |

Every observed source and clone CreateSurface return had EAX zero and a
nonzero surface output. All observed source SetPalette and texture
QueryInterface returns had EAX zero. The API trace separately contains 1,914
successful CreateSurface returns and 1,910 S_OK surface QueryInterface returns.
These are earlier objects and **do not identify or exonerate the failed
texture**. Release results of zero, one and two are reference counts, not
failing HRESULTs. No ordering budget or metadata cap was exhausted.

## Interruption and closure

The last completed control ACK was batch **11,582**. At
**2026-12-19T13:39:54.618Z**, the supervisor recorded an incoming SIGTERM;
its sender is UNKNOWN because the Node signal callback supplies no siginfo.
The guest logged orderly host signal shutdown and terminal statistics of
**11,657 batches**. The receipt finished at 13:39:54.918Z, with signal SIGTERM,
`leaked:false`, and both stdout/stderr EOFs confirmed. This is not guest Quit.
An independent process-identity check found all four tracked processes absent.
The pending control fetch failed when the process closed; no subsequent
endpoint request or second original was attempted. The native scope is closed.

This is an interrupted investigation with native receipts, not 9480's
undefined-`batch` eval error and not an automatic review rejection. The failed
texture's producer and consuming lifetime remain UNKNOWN. World, movement,
attack, normal guest Quit, snapshot, replay and performance remain unproved.

## Exact source, checks and publication

Tested base: `a7387f5e8da02553001988012842d45243b1710f`. The reused canonical
module is 2,918,360 bytes, SHA-256
`18a12004bc0a055325eaba9ef230e13feb35f9b93592d6d3d32bd09840401a6f`.
All 163 compiler-input hashes matched canonical Git and current build facts.
The established Git source view excluded foreign WIP; its completed runtime
ledger records 144 source reads, all reverified against that Git base.
All 62 original media members were verified before and after the run. No
module/media copy, download, expansion, configuration seed or raw snapshot was
made. The incomplete historical registered closure remains incomplete; this
was the retained explicit 62-member VFS route, not registered-app acceptance.

Worker 9488's build-output release was observed before acquiring the build-read
lock plus emulator slots 1 and 2. CLI bounds were exactly
`--max-batches=20000000 --max-seconds=600`, with native deadline 610 seconds and
cleanup deadline 630 seconds. The complete output reserve was 16 MiB. The
supervisor sampled a minimum **1,575,890,944 bytes** free on `/home`, above the
1,500,000,000-byte floor; its disk trigger was null. The retained command and
receipts contain the exact arguments and identities. Default guest clocks,
audio, quality and rendering were retained.

`audit.cjs` passes under Node 24.18.1: media/artifact identities, all runtime
Git reads, ordered metadata, actual HRESULT/output checks, completed ACKs,
terminal receipts and resource floor. The observer callback control and
JavaScript syntax checks also pass. These are run-dependent checks in the
ignored run folder, not new tracked regressions. No compatibility repair was
supported, so no production regression or new locked full build is claimed.
Only this note and the main Drakan note's current-result link are published.
The explicit-path commit and immediate strict pull/push are recorded in the
run's publication receipt. Foreign WIP and held artifacts were untouched.
All box ID/state/create/delete/expiry/stop-receipt fields are null.
