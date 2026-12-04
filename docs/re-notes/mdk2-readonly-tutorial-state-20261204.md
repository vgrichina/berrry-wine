# MDK2 bounded read-only tutorial reader, 2026-12-04

Task **MDK2-STARTUP-CONTROL-20261202** now has an executable scratch reader:
`scratch/runs/20261204-mdk2-readonly-tutorial-state/reader.cjs`. Its original
layout audit and **48 authored controls pass**. No original launch, restore,
guest function invocation, guest state write, larger memory, benchmark, remote
payload or box occurred. This is Windows 98 emulator compatibility engineering.
Foreign production WIP, including `src/10-helpers.wat`, was not adopted or edited.
The established script predicates and S4853 compatibility investigation were
read as authorities and were not repeated.

The original executable remains SHA256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`.
`layout-audit.cjs` recovers 14 exact instruction windows from that file, checks
its full hash, and writes `layout.json` and `layout-disassembly.txt`. The reader
checks those same instruction bytes through the current instance's mapping API.
These are original PE virtual addresses, not copied emulator region bases.

| Original byte-backed path | Layout used |
| --- | --- |
| `443460–4434af`, `448790–4487cd` | Lua 3.1 tables: nodes pointer +8, count +12, tag +20; default table tag -3. Each node is a 12-byte key followed by a 12-byte value. |
| `448e00–448e3f`, `448e94–448ebf` | `[4b7ce4]` is the Lua state; state+d4 points to 61 intern buckets, selected by first character modulo61. Bucket count +0, pointer array +8, stride12. Intern string marker +12 is nonnegative, global TValue +16, length +28, bytes +32. |
| `442ad0–442b2d`, `442920–442945`, `448db0–448df7` | Gob TValue tag0 contains a userdata-header pointer at +4. Header marker +12=-1, type +16, native gob pointer +20. The OMGOB type is read from `[4b7ca8]`, never hardcoded. |
| `442fc0–442ffa` | State+e4 reference array, state+e8 count, stride16; reference status +12 must be 0 or1. |
| `4496d0–449700`, `449710–449745`, `449eb0–449f20` | `.tolua_mate` reference `[4b7d04]` maps raw native-pointer userdata/type0 to the instance field table. `.tolua_class` reference `[4b7cec]` maps numeric gob type to class table. Original reads try the instance field before class fallback. |
| `449c70–449d8c`, `449fc0–44a02f` | Class lookup tries raw field, then `.get[field]`, then `.base`. Instance stores create/update the mate table. The reader implements the lookup in JS and rejects any needed native getter; it invokes neither engine path. |

The reader resolves `l1_r1.statename`, `TutFuncs[statename].tasks` and
`statetasks`, `l1_r1.holdstate`, and one explicit `dummy1` or `dummy2` with its
userdata/native identity, `hitcount` and `dead`. `observe(null)` reads the stage
without requiring a dummy to exist yet, useful at state2. A requested missing
dummy, missing required stage/table/counter, missing class data, unsupported
accessor or malformed layout yields `UNKNOWN`. A verified nil after the complete
bounded mate/class lookup is returned as `null`; it is not guessed to be zero.
Lua numeric zero is truthy: `holdstate:0` still means held; only verified nil
means false here. This reader does not identify state18 sniper targets or their
accepted hit-part callbacks.

All guest bytes go through the owning exports' `guest_to_wasm`, individually,
including strings, doubles and cross-page reads. Sentinel `0xf0`, physical OOB,
invalid pointers/tags, duplicate keys/intern entries, NaNs, cyclic tutorial
tables or class chains, and changed code pins fail closed. Bounds are 128-byte
ASCII strings, 8192 bucket slots, 16384 nodes/table, 65536 total scanned nodes,
16 class ancestors and 2,000,000 byte translations plus a final finite recheck
of every distinct mapped byte. Reads use no guest execution or memory setters.

Call `attach(getContext)` once in an admitted owning main Worker or CLI runtime
between synchronous slices. The context supplies the actual `exports`,
`quiescent:true`, workerSlot0, unchanged observation `epoch`, strictly advancing
boundary `ordinal`, and admitted original EXE/module hashes. The reader checks
main thread1/image base400000 and retains exports/memory/buffer/module/epoch,
Lua-state, room and each requested named target identities. Replacement,
stale ordinal, changed boundary/mapping/data, or any failure permanently closes
that reader. Subsequent calls return `UNKNOWN`; create a new reader only in a
separately admitted new scope. Context assertions are caller obligations, not
authentication supplied by this scratch module. Pointer equality cannot detect
an intervening destroy/reallocate at the same address; the owner must invalidate
the epoch on lifecycle replacement. This synchronous reader is not an atomic
observer for concurrently executing guests. It has not been integrated into or
tested on a running original in this task.

Recovery and verification from repository root:

```sh
node scratch/runs/20261204-mdk2-readonly-tutorial-state/layout-audit.cjs
node --test scratch/runs/20261204-mdk2-readonly-tutorial-state/reader.test.cjs
```

The 128KiB authored fixture supplies mapped, non-image-relative guest pages,
including sparse high pointers. The actual reader passes stages2/4/18, distinct
dummy identities, verified nil, class inheritance and a same-target numeric
hit delta. Negative controls cover malformed tags/headers, invalid counts,
duplicate/cyclic/OOB/unmapped entries, missing fields, native getters, changed
bytes, stale boundaries, replacement exports/memory/buffer/epoch/module and
named target replacement. Complete fixture memory is byte-equal before/after
positive observations. These controls test reader behavior against authored
layout data; they are not original-game runtime or production-translator tests.
`recovery.json` records exact Git/source identities and patches; compact authored
inputs remain in this run. No game media, module, memory dump or save was copied.

The next single ordinary target-hit observation remains conditional on a fresh
authorized runtime with admitted pairing and finite release/retirement. First
read the actual stage and review the current frame. State2 calls for the normal
center-arrow gate; it authorizes no blind fire. At state4, identify one visible
named dummy and retain a KNOWN before tuple, reviewed aim, same lifecycle epoch
and actual native mouse-poll evidence. Send one balanced ordinary WM+DI left
pulse, one held batch, release both paths, one released batch, then retain the
same target's after tuple and selected frames. A numeric hitcount increase on
that same target supports the script hit predicate; verified nil-to1 can support
its first hit only with the original callback's initialization contract retained.
Report `dead` and stage tasks separately; one hit is not death or stage completion.
Any UNKNOWN or failed release/poll closes that process scope without repeat,
extension or stale endpoint contact. A state18 observation needs its own named
sniper-target/callback observer; this dummy reader supplies no such acceptance.

The existing perf entry is unchanged and unqualified for a new target-hit route.
No new gameplay or CPU claim follows. Runtime evidence and the existing full
replay/acceptance obligations, followed by quiet V8/SpiderMonkey CPU evidence,
remain prerequisites. Box ID/state/expiry/stop receipt are all null.
