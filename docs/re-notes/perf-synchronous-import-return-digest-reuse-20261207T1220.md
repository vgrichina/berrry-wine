# Optional synchronous import-return digest reuse (T797 component)

Run: `scratch/runs/perf-synchronous-import-return-digest-reuse-20261207T1220/`.
Per-app entry: `scratch/perf-suite/sol/synchronous-import-return-digest-reuse-20261207T1220.json`.
This is Windows 98 emulator compatibility/performance engineering. No original
game was executed. CPU, FPS and game speedup remain null.

The opt-in reader kind is `full-memory-sha256-synchronous-import-v1`, with
the same absolute pinned shared/unshared scalar SHA module paths as the
published readonly and adjacent-export modes. Earlier kinds and the portable
default retain their behavior. The new kind composes those two existing
proofs with a direct import-call-to-normal-return proof.

## Exact interval and custody

The frozen replay's `onImport` validates ICALL identity/arguments, then calls
`pump(true)`. That pump can write MEM, process SNAP/PAGES, instantiate/start
another instance, invoke nested guest exports, or throw. Synchronous JavaScript
alone therefore proves nothing about the complete import interval.

The independent optional policy retains the matching call row on its private
stack. A normal import return can reuse only when the immediately preceding
crossing is that exact call-row object and its writer serial is unchanged.
MEM advances the serial even for zero records or writes subsequently reverted.
SNAP, every PAGES and INST also advance it. Any nested export, including a
readonly export, replaces the preceding crossing and denies import reuse.
Throws never reuse. The new mode permits SNAP/PAGES/INST inside a parked import
and observes their return memory afresh; legacy grammar acceptance is unchanged.
Other unsupported host work or unknown grammar invalidates the execution.

The existing private integration copies and pins exact module bytes, compiles
those same bytes, independently parses copies of each freshly consumed segment,
and supplies those same arrays to the verbatim frozen replay core. Ordered
actual crossings must match kind/name/instance/depth, typed arguments/results
and stack identity; all segments and planned/deferred crossings must exhaust.
Caught uncertainty stays invalid. A return row not yet available because of a
segment boundary supplies no authority and hashes afresh.

The observer additionally requires the same operation epoch, buffer identity
and byte length throughout the call. Nested execution, instantiation and growth
deny reuse. ALL globals of ALL instances are always reread. Import CALLs always
hash complete memory: guest stores after the previous RETURN can change it.
No digest is carried across that guest interval.

This authority exists only in nativeSource's private synchronous FULL replay:
private memory and instances, pinned readonly hash helper, no settings/flush,
getter calls, published memory aliases, workers, timers or arbitrary host
callbacks. The public reader option accepts only its version and pinned module
paths; it accepts no callback, plan or serialized JSON authority. Test seams
are used adversarially and do not supply qualification authority.

Recorder, transport, scanner, legacy replay source, readonly analyzer and hash
modules are unchanged. Every crossing, endpoint and global observation remains.
All 19 production host-part checks remain unchanged; synthetic component
fixtures do not establish an original game's 19-part proof.

## Validation and remaining work

The uniquely named test entry reuses the published adjacent consumer controls.
New typed import fixtures return 456 from argument 123. They include direct
normal returns, guest stores between imports, consecutive reverted replay MEM,
nested guest stores and readonly exports, import/export throws, SNAP/PAGES and
instance/start inside an import, later growth, four scalar global types and
global785 reset. Complete reference proofs, every crossing state and both
endpoint SHAs must match. Unknown work, custom/wrong modules, forged JSON,
unmatched/unexhausted grammar, wrong results and caught failures are refused.

Small shared/unshared fixtures pass 39 checks each on both actual V8 and
SpiderMonkey, retaining 70 crossings and both endpoints. Full hashes fall
from 72 to 38: 15 adjacent-boundary, 17 readonly-return and exactly two direct
import-return hashes avoided. Every import CALL and every writer/nested/trap
return still hashes afresh. Portable reference proofs also match in each engine.

Actual 512 MiB shared/unshared controls pass 15 checks each on BOTH engines.
They retain 14 crossings, two endpoints and all 786 globals in both instances.
Full hashes fall from 16 to 7: three adjacent, four readonly and exactly two
import-return hashes avoided. Independent Node crypto SHA streams all bytes
of the initial/final 512 MiB reference memory. Existing adjacent mode produces
the same complete proof while retaining its fresh import-return hashes.

The optional production nativeSource integration also passes on both engines
through the unchanged compressed pipe and qualification adapter, matching the
portable complete proof and rejecting altered endpoint memory/globals. Its
synthetic 128 KiB fixture retains 24 crossings, six segments and two endpoints;
its writer-containing imports correctly provide no new import-return savings.
The earlier readonly consumer's 97 checks and compressed-consumer guards pass.
The locked absolute Node24 build passes. No interpreter/SHA Wasm variant was
created; no native-disassembly optimization or CPU performance claim is made.

An independent offline walk of the exact retained Solitaire replay finds
15,477 direct import-return candidates in addition to the prior 90,569 adjacent
and 74,299 readonly candidates. Hypothetically validating all of them leaves
34,681 full 512 MiB hashes per engine (18,619,220,099,072 bytes). This is static
eligibility arithmetic, not executed game reuse. Actual native game hashes
avoided are zero. The retained capture remains `sync=heavy`. No predictably
oversized full-game qualification was attempted; authentic game qualification,
same-live-original projection and quiet repeated CPU measurements remain open.

## Recovery and lifecycle

Generated modules, compressed inputs, native scripts and process/pipe receipts
are retained. `source-recovery.json` records exact Git base, relevant binary
diffs and owned new-file patches with private-index byte-exact reconstruction.
Git remains the source archive; no source tree or media bundle was copied.
Rebuild into a NEW directory using absolute Node24:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node \
  test/perf-synchronous-import-endpoint-consumer.cjs --prepare-only --emit=NEW_DIRECTORY
```

Add `--large` for actual 512 MiB controls. Run emitted native scripts through
the unchanged gzip-native adapter under finite native-supervise custody and
TWO weighted slots. The retained controller records exact commands, finite900
admission, a case-insensitive active-Heroes board gate and no preemption.

The initial scope's Node small controls passed; its first native gzip preflight
failed ENOENT on a stale generated-directory suffix before launching an engine.
That scope closed and released both slots. `attempt-v2` is an independent fresh
scope with corrected paths and expanded SNAP/PAGES/INST controls; no stale
endpoint was contacted. The initial failure is retained.

No automatic-review rejected action or part was retried or changed. Frozen
LF20320 and foreign WIP remain intact. No Wine, Python, agent/worker spawn,
worktree, heavy capture, CPU benchmark or public deployment was used. No box
was created: box ID/state/expiry/create/delete/stop receipt are all null.
`result.json` is written last after publication, full process/log joins and
slot release.
