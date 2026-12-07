# Optional adjacent top-level export digest reuse (T797 component)

Run: `scratch/runs/perf-replay-adjacent-boundary-digest-reuse-20261207T1192/`.
Per-app entry: `scratch/perf-suite/sol/replay-adjacent-boundary-digest-reuse-20261207T1192.json`.
This is Windows 98 emulator compatibility/performance engineering. No original
game was run. CPU, FPS, game speedup and game throughput remain null.

## Interface and custody

The new optional reader kind is `full-memory-sha256-adjacent-export-v1`.
It takes the same absolute `shared` and `unshared` pinned scalar SHA Wasm
paths as `full-memory-sha256-readonly-export-v1`. It composes that published
readonly-return proof with a separate adjacent-boundary proof. All earlier
reader kinds and the portable default retain their behavior. The exact-byte
cache is not used.

`tools/perf-adjacent-endpoint.cjs` executes the exact frozen replay body in
a private lexical scope with the consumer's existing WebAssembly constructor
observer. The replay source is embedded verbatim: there is no rewrite,
instrumentation or new hook inside replay-core, recorder, transport, scanner
or producer. The policy and its source are pinned by the existing optional
qualification/projection tool-closure mechanism.

Only this native integration supplies adjacent authority. It constructs its
own private memory and instances, supplies only synchronous replay imports,
uses FULL hashing, and supplies no settings, flush, guest-hash getter calls,
external host callbacks, worker, timer or externally published memory alias.
The private memory can be shared-backed without having another live writer.
The pinned hash helper is read-only. General browser/worker hosts and arbitrary
caller-supplied JavaScript callbacks do not have this custody guarantee.

## Fresh grammar and exact interval

The gate privately copies the exact module bytes, including custom sections,
and checks the actual compiled bytes against their complete SHA-256. It
accepts one imported `host.memory` and refuses internally declared memories.
Each freshly decoded Uint32 segment is copied before parsing. That SAME private
array is handed to frozen replay-core. Neither a retained audit, caller JSON,
effect diagnostics nor a caller plan grants authority. The outer gzip reader
continues authenticating every compressed and decoded segment without changes.

The independent grammar walk builds ordered crossing rows from those consumed
bytes. It checks segment links, lengths, EOF, module/log fingerprint, typed
arguments/results, import/export identity, instance, phase and stack depth.
Every actual crossing must match in order, and all planned and actual rows
must be exhausted before an observation is returned. An uncertainty or mismatch
permanently invalidates that execution, including when a guest/replay catch
intercepts the initial error.

A digest can survive only a COMPLETE normal outermost export-return record.
The next outermost export-call record can reuse it only when the exact grammar
has no MEM, SNAP, PAGES, INST or trap barrier in the intervening interval.
Instantiation/start clears the observer's prior state too. Buffer identity,
length and operation epoch must still match. The epoch is an additional check;
it is never used to infer that direct T_MEM writes did not happen. Growth
during a prior call precedes that call's complete fresh return observation;
no guest can execute or grow memory in the subsequent depth-zero interval.

Segment boundaries may delay decoding a return row until after the actual
return observation. Its complete digest can be held privately, but grants no
reuse until all deferred rows match. A later call can have an eligible ready
row only after every earlier deferred crossing has matched. No extra segment
is fetched early and no complete replay is buffered by the integration.
Per-segment rows use cursors rather than quadratic array shifts.

Nested import calls AND returns always read complete memory afresh: guest
Wasm can write between an import return and the next import call. A nested
readonly export can still use the separately proved same-call return interval
from the earlier policy. Traps read full memory and clear prior state. Unknown
grammar and unsupported custody fail closed. No sampled bytes, dirty hints,
zero omission, Merkle replacement or memory-sized comparison cache is involved.

All crossing records, endpoints, arguments, returns and ALL mutable globals
of every instance remain fresh and present. Endpoint memory is always hashed
afresh. The production loader's complete 19 host-part checks are unchanged;
these component fixtures are not a new game/19-part production proof.

## Native correctness

`test/perf-adjacent-endpoint-consumer.cjs` generates fresh binary modules and
compressed multi-segment WARP fixtures. Both actual V8 15.7.57 and
SpiderMonkey JavaScript-C158.0 compare the complete crossing chain, EVERY
crossing state, whole-memory SHA, endpoints and all 786 mutable globals per
instance with the full-memory reference. The small cases also execute the
portable JavaScript SHA reader in each engine and compare the entire proof.
Trap diagnostic text is engine-specific and remains unchanged; equality for
trap controls is against the portable reference within that same engine.

Controls include MEM writes changed and reverted at visible crossings AND
two consecutive MEM writes reverted before any observation, chunked paging,
repeated SNAP, new-instance start writes, reentrant exports, guest stores
between import returns/calls, replay host writes, all four scalar global
types, global785 reset, traps and actual shared/unshared memory growth.
Per-record hash counters require a fresh hash after the reverted-writer
interval, paging, instance/start, every import call/return and every trap;
the positive adjacent interval must actually avoid its hash.

Negative controls reject wrong module/log identity, an added custom section,
the wrong actual loaded module, unknown work, trailing/unexhausted grammar,
caller JSON/forged plans, unmatched actual crossings, result mismatch and
caught uncertainty. No plan is deserialized as authority.
Each final small shared/unshared case passes 37 checks on BOTH engines,
retains all 44 crossings and both endpoints, and uses 19 hashes versus 46:
11 avoided at adjacent boundaries and 16 by the readonly-return proof.

Actual 512 MiB controls run separately with shared and unshared memory, on
BOTH engines. Each retains eight crossing records, two endpoints and all
786 globals in both instances. Full hashes fall from 10 to 4: two avoided
at adjacent boundaries and four by the existing readonly-return proof.
The entire proof is reference-identical. Independent Node crypto SHA values
stream every byte of the real 512 MiB initial/final reference memory.
These are component hash counts, not a game hit rate or CPU measurement.

The optional production `nativeSource` path is also exercised through the
unchanged gzip pipe and qualification adapter on BOTH engines. Its six
segments, 24 crossings, two endpoints and eight globals in each of two
instances match the portable Node reference byte-for-byte, across engines.
It avoids seven hashes: three adjacent-boundary and four readonly-return.
Every endpoint memory/global altered negative is rejected. This separate
fixture has 128 KiB memory and two synthetic host parts.

The existing readonly consumer's 97 checks and the compressed consumer's
focused guards continue to pass. The final absolute Node24 locked build
passes. No interpreter/SHA Wasm variant was created, so no native-disassembly
optimization or performance claim is made.

## Retained Solitaire cost and remaining work

The exact retained Solitaire module is SHA-256
`c162e2845afeded3715f42741f7d843d02279e55214fd460c2f0fb8dad0c0add`.
An independent offline fresh grammar walk of its pinned retained replay finds
90,648 outermost export calls and 90,569 adjacent-before candidates. Combining
those with 74,299 statically readonly returns leaves 50,158 full 512 MiB
hashes per engine: 26,928,371,204,096 bytes. All 215,024 crossings, both
endpoints, all globals and all host checks would remain.

**Actual new native game hashes avoided: zero.** This is static eligibility
arithmetic under hypothetical validated uninterrupted custody, not executed
game reuse. The historical recording remains `sync=heavy`; it is not upgraded
to a new production capture. No predictably oversized full-game attempt was
made. T797's authentic fresh game entry, both-engine full-game proof,
same-live-original projection and quiet repeated CPU measurements remain open.

## Recovery and lifecycle

`source-recovery.json` records exact Git base, relevant tracked binary diffs,
owned new-file patches and byte-checked reconstruction with a private Git
index. Git remains the source archive; no source tree copy or game/media
bundle was created. Unique generated modules, compressed inputs, native
scripts, input identities and stream receipts are retained in the run.
Rebuild into a NEW directory using:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node \
  test/perf-adjacent-endpoint-consumer.cjs --prepare-only --emit=NEW_DIRECTORY
```

Add `--large` for actual 512 MiB controls. Run each generated native script
through `tools/wasm-replay/gzip-native.cjs` with its corresponding fixture log,
under finite `tools/native-supervise.cjs` custody and TWO weighted slots.
The owned controller and reconstruction inputs include exact commands.

The detached controllers survive foreground return and queue for at most
900 seconds with H3 priority and no preemption. Native scripts finish normally;
all children, both pipe EOFs, gzip finish/fsync and slot release are audited.
The first pre-admission queue was cancelled for an offline sticky-invalidation
correction before any native admission; prepared historical inputs remain.
The first complete native pass remains intact. A new small fixture adds the
consecutive-reverted-writer hash-count assertion; the already passing 512 MiB
logic is unchanged. No failed/closed endpoint is reopened. No automatic-review
rejected action or part is retried or modified. No Wine, Python, worker spawn,
worktree, heavy capture, profile or benchmark is used. No box was created;
box ID/state/expiry/create/delete/stop receipt are null. `result.json` is last.
