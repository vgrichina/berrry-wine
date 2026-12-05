# Original TA battlefield attempt, December 5

Run `scratch/runs/ta-original-battlefield-gameplay-20261205T181316/` admitted
one command with weighted slots 1 and 2, then ended at startup with native
exit 1: `UNPINNED_RUNTIME_READ /home/user/wine-assembly/test/binaries/tlbs/stdole2.tlb`.
The recovered original CLI reached its system-data mounting path at original
`test/run.js:3110`; the task-local entry had authenticated the original module,
media, source closure, fonts and other raw inputs, but omitted this runtime data
file from its read pins. The strict read refusal was retained. This demonstrates
an incomplete recovery entry, not an emulator compatibility defect. No maintained
runtime code changed, no full gameplay was established, and no retry followed
admission. The first ping received no ACK; no PNG request, restored battlefield,
ordinary order or observed game consequence followed. Guest memory allocation
is not established by the retained logs; restoration and guest execution were
not observed.

Before admission, harmless private lock fixtures exercised the exact bounded
waiter used by this attempt. With all three private locks occupied it waited;
with only one free it still waited. An independent lock probe acquired that
free lock between scans, proving partial pairs were released. Releasing a
second lock admitted the harmless command. A separate occupied-pair fixture
exited 75 at its finite deadline. Fixtures used private disk-backed locks,
not global emulator slots. The actual waiter allowed 180 seconds, released
partial descriptors between scans, and admitted immediately. The outer bound
was 780 seconds. Native execution and cleanup deadlines were calculated after
admission, at 580 and 595 seconds, below the 600-second guest limit. The native
supervisor monitored `/home` with a 1560000000-byte free-space floor.

A persistent parent-owned stdin pipe passed an exact random-nonce handshake
before guest allocation, both harmlessly and on the actual driver. A separate
harmless typed fixture emitted an outer closure before its valid reply. The
controller ignored closure for request completion and accepted only the exact
matching reply ID. In the actual scope it likewise recorded launcher closure
separately, then rejected the unanswered ping. Both output streams reached EOF.
No closed endpoint was reused and no `/proc/fd` writes were used.

The original 115 guest plus four native source records (118 unique paths)
were recovered in memory using retained authenticated recipes, original Git
and exact patches. The published argv fix is **d20f77156**; the older result's
`commit` field names the later remote head aa1e93a5f. This attempt used the
unchanged original argv with no `--spawned-child`, and authenticated raw META
matched its strict S25896 fingerprint. The authored 181-command protocol fixture
was neither executed nor blindly replayed.

All four original SHA-256 pins matched before and after the attempt:

| Original | SHA-256 |
| --- | --- |
| `20261204-ta-battlefield/base.wasm` | `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9` |
| `ta-progress-20261205T0338/ordinary2/progress.wasnap` | `5d79d42e0212b3df2d9aa6e1da2b422ca61317555dcd6a19f8434364886a98c3` |
| `ta-hammer-support-20261205T1542/ordinary/args.json` | `e5e316f341fdc711c6148debc9b09e2b180cdc1dda87ef6fb5d57e05bde82090` |
| `scratch/perf-suite/total_annihilation_demo/recipe.json` | `5777a10ff6aad5d25193b1c968c1926c615a2a9e3db48ff3c361aca6aeb76723` |

The first three paths are under `scratch/runs/`. The original Node and media
identities and all recovered source hashes also matched after closure. The
peer `total-annihilation-demo.md` diff was preserved byte-for-byte. The original
T-797f7d86 recipe remains unchanged; a supplemental `original-battlefield-gameplay-20261205T181316.json`
records this exact startup endpoint with zero measurements and CPU null.
Historical1730 EOF UNKNOWN, environment UNKNOWN and transfer UNQUALIFIED remain
unchanged, as do qualified/OPEN evidence and earlier rejected scopes.

Native supervision reported no tracked leaks. Every recorded driver, launcher,
fixture and native descendant PID was absent by kill0 and `/proc` checks;
all inherited slot descriptors closed. No desktop Worker started. No box was
created: ID, state, expiry and stop receipt are null. No source/media copies,
large snapshots, WARP exports, Wine reference run or performance claim was made.
Task-local waiting, persistent transport, typed reply, syntax, source recovery,
pins and closure checks passed. This documentation-only change requires no
maintained-code build. Evidence includes exact launch argv, compressed terminal
output, native receipt, loaded-source/access records, pre/post pins and closure;
`result.json` is written last.
