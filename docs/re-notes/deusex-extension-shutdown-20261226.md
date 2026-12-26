# Deus Ex extension shutdown: bucket/hash mismatch, 2026-12-26

Evidence: `scratch/runs/P1-P2-deusex-extension-shutdown-20261226/`.
Original guest instructions and Windows APIs were investigated solely for
Windows98 emulator compatibility, not real-user input or security research.

Ordinary shutdown remains **FAILED**. The authenticated main path is
`Core!UObject::ConditionalDestroy → XFlagBase::Destroy → RemoveFlag → FindFlag`.
The fresh bounded observation found the same flag in Destroy bucket 43 while
its lookup/hash field was zero and bucket 0 was empty. At the original
post-FindFlag block, owning EAX was zero. This supplies a concrete explanation
for an unsuccessful lookup under the original instruction semantics. It does
**not** identify the writer or establish an emulator CPU/API defect. No guest
repair, teardown workaround or production correction was made.

## Retained bytes and actual DLL identities

Analysis began with the closed predecessor's raw `owning-reader-1.v8` and both
complete censuses, **0 and 2**, in
`P1-P2-deusex-tty-request-boundary-20261225/prepared-v1/`. Reader SHA256:
`e935b539e1e2f70ec5272e2d3258116eeb8e6dfb388609e4d451f5ad3d897bd9`.
No predecessor endpoint was contacted. `retained-analysis.json` records exact
input hashes, register arithmetic, exports/imports/vtable, original bytes and
both censuses. Original files were authenticated against retained media pins
and actual HTTP served-byte receipts, then authenticated again in the fresh run.

| Original | SHA256 |
| --- | --- |
| extension.dll, 675840 bytes | `0a0185105e75210455054304a62370da480fe4d21e78f4fc46fd8eedcaaceac1` |
| Core.dll | `2de35e0b4cf498e3587c76c0d0d332e5c29e1915986a79fa1521d8124a4c6167` |
| deusex.exe | `2ed115d9dc93582273830d9ae38f92ab4379842459e24eaec11390f312d5af5f` |

Both runs' loader evidence places extension.dll at actual `0x11a00000`, original
preferred base `0x10000000`; the owning shared DLL row 9 has size `0xba000`.
Fresh Core is actual `0x10bca000`, preferred `0x10100000`, exact shared row 1.
The host module registry is empty: names come from exact loader/base joins,
not nearest-base guessing. These are run-specific original guest VAs, never
fixed emulator bases.

## Original path and CPU/API semantics

Original extension exports identify Destroy `0x100239d0`, RemoveFlag
`0x10023a60`, and FindFlag `0x10024f30`. Destroy first calls imported
`Core!UObject::Destroy` through IAT `0x10059080`. It then visits 64 heads at
`this+0x28+4*i`. At `0x10023a07` it loads the current head; if nonnull it pushes
the flag, sets ECX=this, and calls RemoveFlag at `0x10023a12`. Return address
`0x10023a17` jumps back to reload the same bucket. It advances the bucket only
when that head is null.

The predecessor core sample was `0x11a23a0f` (`push eax`); its extended sample
was `0x11a23a92`, original `0x10023a92`: bytes `8d 45 08`,
`lea eax,[ebp+8]`. LEA computes the stack address without reading memory or
changing flags. The register/stack arithmetic supported the nested thiscall,
but the predecessor had no object or stack bytes.

RemoveFlag checks a nonnull flag and `[flag+0x30] == this`. It passes the flag
and an out-link pointer to FindFlag. FindFlag selects `[flag+0x2c] & 63`, walks
`+0x34` next pointers, and compares pointer identity. EAX becomes 1 only when
it finds the flag. It writes the bucket-head/predecessor-next address through
the out-parameter and uses `ret 8`. On success, RemoveFlag replaces that link
with flag.next and clears flag.next and flag.owner (`+0x34`, `+0x30`), then
uses `ret 4`. Failed lookup returns without unlinking. There is no Win32 API
call inside this hot lookup/removal loop.

Fresh saved return words were `0x11a23a17` and **`0x10c1a0c9`**. The latter
maps through the actual Core loader row to original `0x101500c9`, immediately
after `ff 50 24` / `call [eax+0x24]` at `0x101500c6` in authenticated
UObject::ConditionalDestroy. XFlagBase's original vtable slot +0x24 contains
Destroy. These two asynchronously read EBP-linked frames support this actual
caller path; they are not an immutable full call trace. Caller above
ConditionalDestroy remains unobserved. An earlier board hex transcription
`10c1fcc9` was corrected; the raw decimal word is 281125065.

## Fresh ordinary route and bounded observation

ROOT's distinct 00:37:10 handoff admitted one fresh original, sole worker,
with all seven physical leases and current published HEAD
`88bf4389d0845304758ed58b977c4e7ac6b6521e`. The 167 compiler inputs/eight
frontend inputs authenticated the retained clean module SHA256
`bbcd84bf64beb8938bb338f92c37cae93d3d3dea3dca1046f6166e2ea301fa9e`.
Current media pins/full-reader/preflight passed. New real-TTY client
612924/start207159643 persisted its exact nonce/identity before Boot.

The maintained visible picker launched Deus Ex Demo. Personally reviewed
screens show the main menu, ordinary Training selection, the Training hall,
and forward movement after balanced W for 800 ms. Audio time advanced with
nonzero peak/RMS (hall: time112.9883, peak0.09967, RMS0.05467; movement:
time126.0844, peak0.01736, RMS0.00984). Escape opened the pause menu; Up selected
Exit; Enter opened the reviewed Yes confirmation. Automatic getters stopped
and drained before final Enter. The game window disappeared after settling,
but the process remained active. Selected named screenshots are retained.

The fixed short `owning-diagnostic` request produced `owning-reader-2.v8`;
the new fixed short `flag-diagnostic` request produced `flag-fields-3.v8`.
Actual wire lines were 31 and 29 bytes including newline. The qualified
reader/census/persistence and original named read dispatcher remained byte
identical. Complete raw Runtime.evaluate responses were persisted before
validation, including original error fields. No external expression crossed
the short named diagnostic wire.

The flag capsule used eight owning register probes, 25 individually owning
word reads, two object samples and two caller frames per sample. **Words are
asynchronous; register/object/stack fields are not one coherent snapshot.**
No stepping, guest-state/clock edit, retry or unbounded traversal occurred.

| Both object samples | Observed value |
| --- | --- |
| XFlagBase / flag | `0x19c49b00` / `0x1a2363b0` |
| flag +0x2c, used for hash selection | 0 |
| flag.owner +0x30 / flag.next +0x34 | `0x19c49b00` / 0 |
| base bucket 0 head | 0 |
| saved Destroy ESI / EDI | same base / 43 |
| base bucket 43 head | same flag |
| first / second saved return | `0x11a23a17` / `0x10c1a0c9` |

Probe 5 naturally sampled original post-CALL `0x10023a9c` with EAX=0, Win32
ID1 and yield0. This is an owning register group at that block, without a
paired-call token. The later EBP+8 word contained the flag pointer rather than
a paired FindFlag out-link. Another iteration may replace that argument slot
before the asynchronous word command; this is **not proof of a failed out-link
store**. The original FindFlag branch logic is consistent with the observed
empty bucket 0 and zero return. A CPU lookup failure is not established.

Main remained scheduler0/Win32ID1 active, yield0, thread_returned0. Pending
CRT count2 does not prove callback ownership or completed main exit. Tid1 had
already exited; fresh tid2 and tid3 were active. Their state does not justify
all-thread teardown or a fabricated wait/ExitThread cause.

## Failed finish, closure and remaining blocker

Fresh complete raw censuses **0, 1, 4 and 5** enumerate all three input aliases,
16 host fields and seven aliases. All show empty windows, retained 512 MiB
input aliases, running=true, stopped=false and runtimeRetired=false. Physical
keys were released and the input queue was empty. Actual `client.finish()`
was submitted and reached guarded quit `ctl-63`. Both final censuses and final
state were saved before assertions. The handler failed with
`retained alias capability: wasm`; ordinary retirement and successful finish
are unearned. This process scope is permanently closed, without endpoint
queries or another original after failure.

The actual tool12964 returned1; native supervision exited1/leaked=false;
client joined0; the controller was killed after its failed finish. Workspace
cleanup succeeded. Independent postclose audit found all **370** recorded
runtime PIDs absent and simultaneously reacquired/released all seven leases.
It verified frozen 7842 source entries, 135 actual source reads, 315 HTTP
responses, 110 media pins, compiler167+8, 62 frozen caller scripts and the
unchanged foreign binary diff. Controller pipes and passive telemetry gzip
finished, were fsynced and decoded successfully. Resource guards did not fire.
SOURCEFREEZE/heavy ownership released after that audit at 00:49:42.

**Harness limitation:** this author invoked `launch.cjs` directly instead of
the complete `whole.cjs` TTY wrapper. Outer raw-pipe EOF evidence is unavailable.
The separately started finite watchdog's tool53378 returned143 and produced
no normal completion receipt; signal source is unavailable. Chrome's own
normal close/join receipt is unavailable after controller termination. No
normal whole joins, successful watchdog completion or substitute receipts
are claimed. Independent PID absence/resource closure does not erase these
limits. Do not copy this direct invocation for a later task.

The necessary next observation is the **original producer/last writer** of
flag+0x2c and its relation to AddFlag's insertion bucket, owner/next and the
ConditionalDestroy ordering. Use a bounded existing owning trace to record
the actual original instruction/caller and any Windows API/CPU result that
supplies that write. This distinguishes legitimate guest cleanup ordering
from an established emulator defect. Do not patch the guest hash, skip
Destroy, force retirement, guess a CPU fix, or reopen this closed scope.

Offline retained/fresh analyzers pass. The new capsule has 15 field/error/
identity controls and seven actual named-dispatch/raw-persistence controls;
affected admission9/constructor16/guardian7/runtimegate5/Deus25/readerintegration7
controls pass, with 62 scripts/134 expressions parsed. Qualified native69,
fleet44, startup12, reader18 and census3 proofs were reused by source equality;
no repeated native fixture campaign occurred. Exploratory filename, VA,
missing registration and automatic registry-size comparison errors are retained.
No production code/tracked test changed; no FULL build, fix, performance,
Wine reference, deployment or worker spawning is claimed. Exact Git, foreign
binary diff, owned report patch and recovery recipes are retained. No box was
created: box ID/state/expiry/stop receipt are all null.
