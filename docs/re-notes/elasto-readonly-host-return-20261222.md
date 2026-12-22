# Elasto Shareware recorder readonly host return, 2026-12-22

This change qualifies the actual CLI `get_key_down_state` callback for the
recorder observer's existing readonly-return machinery. It removes one
return-side full-memory observation when the exact maintained callback and
every live read dependency have proof. Guest-writing boundaries retain full
scans; every actual global is still read afresh. No consumer, full-state
scanner, hash, coverage grammar, snapshot domain or game-entry gate changes.

This implements emulated Windows 98 guest keyboard queries for the original
game and recorder correctness, never real-user input capture. No game binary,
guest state, protection mechanism or cryptographic algorithm is modified.

Evidence: `scratch/runs/P2-elasto-readonly-host-return-20261222/`.
The [earlier Elasto headroom run](elasto-headroom-play-20261222.md) remains
closed. Its observer-cost log deliberately caps at 64 KiB, last retained
batch 1160; neither that batch nor the early overlapping totals establish
terminal progress or CPU. Nested timing totals are not added together here.

## Exact source and function ownership

The CLI overwrites the message-time callback from `lib/host-window.js` with
its physical async-peek query. The changed wiring in `test/run.js` uses
`createCliKeyDownQuery` in `lib/renderer.js`; its closure has the same body
as the previous CLI closure. Tracing decorators and service-clock wrappers
remain separate functions and do not inherit authority.

Three independent identities are required:

1. A private WeakSet in `renderer.js` contains only completed real
   `Win98Renderer` constructions. A Proxy or an object made from its
   prototype does not qualify.
2. A private WeakMap owns only query functions constructed by the fixed
   factory. There is no exported declaration accepting an arbitrary
   callback. Binding, decorating, forwarding or proxying a query loses
   membership.
3. The actual `peekAsyncKeyState` function definition in
   `renderer-input.js` privately records the local function it constructs,
   before assigning that function to the prototype. Its exported predicate
   only checks membership. The query also requires the original renderer
   method identity: even another installation of the same maintained body
   cannot qualify a replacement.

The maintained peek body performs no writes or callbacks. For an i32 key it
reads `_mouseButtonsMask` unconditionally, then either returns a mouse-button
bit or reads `_asyncKeys` and its selected key. Live eligibility uses data
descriptors for these exact reads. It refuses accessors, Proxy receivers and
prototype links, changed methods, nonnumeric masks, typed memory views,
nonplain key containers and nonboolean key entries. Descriptor inspection
does not execute getters or Proxy traps. Snapshot-decoded ordinary objects
and newly replaced plain boolean maps are checked live; no key state or
empty/nonempty answer is cached.

`perf-original-observer.cjs` maps its own coercing import wrapper back to the
exact underlying callback, as it already does for the maintained empty MIDI
service. It combines that existing decision with the query's live proof.
Both renderer source files are added to its tool identity pins. The consumer
still checks synchronous custody, reentry epoch and buffer identity and
length. Exceptions use full observation. All instance globals are fresh on
both call and return, including a reused memory return.

The ownership map is classified as reconstruction wiring in the existing
snapshot census, like the MIDI ownership map. It stores function ownership,
not guest values or saved authority. No mutable renderer field is omitted
from serialization. The required callback producer review covers both
renderer files.

## Functional validation

`test/test-perf-cli-key-down-readonly.js` is discovered in the unit tier.
Its light mode constructs the real renderer and tests maintained key updates,
mouse masks, snapshot-codec reconstruction, invalid arguments, wrappers,
bindings, proxies, accessors, guest-memory views and method replacement.
Refusal checks do not execute the controlled getters or Proxy traps.

The authored Wasm fixture uses the actual query factory, renderer, host
serializers, original observer and production WARP recorder. Two actual
instances share the complete 512-MiB memory, including zeros. All mutable
globals of the actual authored module, all six actual registered fixture host
parts, input coverage and every crossing are compared with the same execution
with query authority disabled. The six fixture parts are not presented as the
CLI's 21-part canonical profile.

For two trusted queries the actual scan counts change from 12 to 10.
Forwarding wrappers, proxies, memory writers and replaced methods retain
12 scans in both arms. A writer that reenters another instance and reverts
its write retains 14 in both arms. Endpoint, crossing and input-coverage
proofs and complete host serializer bytes match each control's baseline.
Separate throw controls compare every consumer call/return/throw event and
all actual scalar globals; a replaced implementation writes the final memory
byte and throws, and receives no readonly authority.

The separate actual CLI wiring fixture instruments construction and native
instantiation without wrapping the returned query. `test/run.js` hands native
instantiation the exact factory-created function. A tiny authored PE calls
Sleep, public GetKeyState for a mouse key, then ExitProcess(0). Its fresh
snapshot validates the full memory domain, all actual mutable globals and
the complete current canonical host schema. The build before the required
publication pull has 5,181 mutable globals, one actual instance and 21 parts; the test derives
the lists from the current module and registry rather than hardcoding counts.
The strict pull merged upstream window/API changes. A second normal full
build and fresh native CLI fixture pass on that merged tree with 5,182 mutable
globals and the same 512-MiB, one-instance, 21-part domain. All owned code and
all fourteen held files retain their tested bytes. Both module identities and
the unchanged held-source patch are retained: these are shared-working-tree
builds, not pristine published-module game acceptance. No original game is
launched by this fixture.

Existing observer metadata/cost/scan, atomic-load, readonly recorder,
readonly consumer, empty MIDI, compressed consumer, native-observer-state,
snapshot-phase/refusal and keyboard snapshot regressions are retained.
The normal full command is `flock /tmp/wine-build.lock bash tools/build.sh`,
without a preload, skipped gates or alternate build. The first two builds
reported the new producer review and ownership-holder classification;
those findings were fixed before a complete passing normal build. Final-source
`final-full512`, `final-cli-wiring`, `final-regressions` (all fourteen suites)
and `final-build` each exit 0 with null signal and no leaked processes. The
final full512 run samples 727,785,472 bytes maximum RSS and 4,344,213,504 bytes
minimum available RAM. These receipts describe functional checks, not CPU.

## Resource history and limits

Heavy work starts only after PUBLIC Elasto's 09:40:43 and PUBLIC Diablo's
09:43:20 explicit releases. Every heavy stage holds the heavy lease and all
three emulator slots, checks actual free disk against 8,000,000,000 bytes
plus a 128-MiB stage reserve and available RAM against 2.5 GiB, and uses
Node 24.18.1 with finite native-supervise deadlines. Disk polling and the
scope memory guard run every 250 ms. The latter limits scope RSS to 3,584
MiB and retains a 512-MiB available-RAM floor. Logs and receipts are regular
files, so pipe EOF or gzip completion is not inferred for these scopes.

The first small fixture failed because its authored module omitted the
required presentation-counter getter. That failure is retained, and the
fixture was corrected without changing the observation checks.

The first full512 scope was terminated by its declared RSS guard at
3,841,179,648 bytes, with 747,347,968 available bytes. Native exit records
SIGTERM, no leaked processes and no disk trigger; this is a known guard
termination, unlike the earlier game's UNKNOWN capture. The failed scope
is closed. The fixture had created all contexts in one synchronous JS turn:
WeakRefs keep newly referenced targets live until that turn ends, even
across explicit GC. The corrected fixture yields between arms and calls the
real host teardown. Its new full512 scope passes with sampled maximum RSS
723,562,496 bytes and minimum available RAM 4,151,922,688 bytes, under the
unchanged guards. No original-game endpoint or failed runtime is retried.

## Remaining game-entry limitation

Scan counts and authored correctness fixtures are not final CPU, normal-play
pacing, original-game capture or a release result. No benchmark box is
created: box ID/state/expiry/stop receipt are all null. No public deployment
or game-registry change occurs, and the fourteen held files stay untouched.

Elasto Shareware still needs a separately earned current-main full-200-batch
window, active-100 presentation proof, full512/all-instance/all-global/
canonical-host pre-STEP and endpoint evidence, original plus independent
recording, END and exact replay before a fixed-work entry is accepted.
Diablo has no newly measured result here. Earlier closed scopes and missing
END/replay evidence are not promoted or rewritten. Final CPU/A-B work, if
warranted later, belongs on a quiet benchmark box under the owner policy.
