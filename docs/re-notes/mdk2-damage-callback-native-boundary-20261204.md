# MDK2 original damage-to-Lua boundary, 2026-12-04

The original producer is **`40e080` → event 3 → `442370`**, called at
**`40e28b`**, returning to **`40e290`**. The five script arguments are available
at `442370` entry, before its stack insertion. The actual Lua interpreter is
`4470f0`; a C callback follows a different branch. These are original PE virtual
addresses, never emulator backing addresses.

This is Windows emulator compatibility engineering: disassembly establishes
guest calling and argument semantics for original gameplay. Static bytes and
**32 authored read-only fixture controls pass**. No original launch/restore,
guest invocation/write, input, browser, engine, endpoint, benchmark, remote box
or additional worker occurred. No production code or shared `mdk2-demo.md` was
changed. Evidence: `scratch/runs/20261204-mdk2-damage-callback-native-boundary/`.

## Correction to the starting helper identification

`4426a0(name)` is a **named global setter**, not a Lua function invocation.
It requires one pending value (`4422a0(1)`), interns the name (`448fc0`), and
calls `446f50`. That helper addresses the interned global TValue at string+16;
when its set-global tag method is nil, it consumes the pending value and calls
`449100`, which copies all three TValue words into that global. Its alternate
tag-method branch can invoke a handler, which does not make this a generic
named-function call. The older `mdk2-demo.md` description is incorrect for this
original executable; it was deliberately left untouched under the task's
shared-file restriction.

## Lookup and function identity

The fixed-width table at `497950` contains `OnUpdate`, `OnCollision`,
`OnDestroy`, **`OnDamage` at `497980`**, each 16 bytes. There is no literal
instruction xref to `497980`; `40da68` computes `497950 + event*16`.
`40da30(gob,event)` loads `[gob+84]` and uses `[aux+44+event*4]` as a reference
cache: -1 triggers lookup, 0 means no handler, positive means cached handler.
For event3 the slot is **`[[gob+84]+50]`**, derived from these instructions.
This is the first native gob field proposed here; it is not guessed from a name.

On a cache miss the function pushes the gob as `OMGOB`, pushes the event name,
and calls `442560` (Lua gettable). The existing Lua3.1 mate/class audit supplies
the underlying field resolution, including native-getter refusal for a passive
reader. `442810` tests Lua function type; `442e60(1)` retains its TValue in the
reference array. `442fc0` resolves that reference using state+e4, count+e8,
16-byte entries and status+12 in {0,1}. `40dad2` accepts only positive cache
values. `40e27b–40e289` retrieves this exact event3 reference with `442e90`.

There is also an explicit setter: registration `4350a5–4350b5` binds the
string `mdkSetLuaEvent` (`4ab93c`) to **C wrapper `43a290`**. Its call at
`43a2ef` reaches `40db20(gob,eventName,functionHandle)`, which stores the field,
unrefs a previous positive cached reference and retains the replacement.
This C wrapper is not `SmallTargetOnDamage`. This investigation does not claim
that every direct Lua property assignment passes through that explicit setter.
The lazy lookup and selected cache consumption above are independently pinned.

Original `level1.lua` lines 2785/2789 assign both named small targets'
`OnDamage` to `l1_r1.SmallTargetOnDamage`; its definition at 3097 has parameters
`(gob, shooter, damage, damagetype, part)`. The preserved
[sniper-target notes](mdk2-sniper-target-reader-20261204.md) establish its
sniper-bit/`TARGET3_HIT` predicate and state18 effects. Here the identity check
is **the actual callable TValue's tag and pointer**, matched against both the
cached reference and the resolved `l1_r1` table's `SmallTargetOnDamage` field.
The pointer union's unused upper DWORD is not part of identity.

No numeric runtime function address follows from that script name. Original-load
provenance and the runtime field/cached-reference identities remain unobserved.
A field match alone cannot detect a jointly replaced field and callback, or
destroy/reallocation at the same address. An owning lifetime admission remains
necessary. The authored decoder takes an already resolved `l1_r1` table and
named-gob identity; it does not supply that admission or replace the prior
[bounded identity reader](mdk2-readonly-tutorial-state-20261204.md).

## Instruction-backed arguments

Let **E** be native ESP at `40e080` entry. Its arguments are
`[E+4]=shooter`, `[E+8]=gob`, `[E+c]=damage`, `[E+10]=damagetype`,
`[E+14]=partIndex`. EBX receives gob at `40e081`. After four saved registers,
`S=E-16`; `40e182` loads damage from `[S+1c]` and requires it >0. A missing
`[gob+84]` exits. `40e19c` pushes event3; a found handler selects the Lua path.
The earlier optional part-side-effect branch is outside this narrow audit;
the callback argument loads refer back to the native arguments.

| Script argument | Producer instructions | Lua representation at the selected entry |
| --- | --- | --- |
| gob | `40e1bf–40e1c4`: EBX through `443bc0` | tag0; union+4 points to userdata header; marker+12=-1, type+16 is the registered OMGOB type, native pointer+20 |
| shooter | `40e1cf–40e1d9`: `[S-16+24]=[E+4]` through `443bc0` | same typed userdata, or tag-6 nil for native NULL |
| damage | `40e1da`: signed `fild dword [S-24+34]=[E+c]`; `fstp qword`, `442980` | tag-1, little-endian IEEE754 double at union+4; signed int32 conversion is exact |
| damagetype | `40e1e9`: signed `fild dword [S-8+28]=[E+10]`; same push | tag-1 double; a negative int32 stays negative, not an inferred uint32 |
| part | `40e1f8`: partIndex=-1 pushes nil; otherwise `40e26b–40e278` | tag-2 interned string, or tag-6 nil |

For a non--1 part index, `45f6b0` gets the gob's resource via `45dbf0`, loads
the resource's +4 array, and returns `array+136*partIndex`. That address is
passed directly as the C string to `442a20`; it is not a native gob field.
`442a20` measures/interns it; `4429d0` pushes tag-2 with intern-header pointer
at +4. The retained layout audit pins header marker+12>=0, length+28 and
bytes+32. Copy the interned bytes at the boundary, not the resource pointer.
No resource-array bounds or concrete runtime part index is asserted here.

## Selected entry, dispatch and normal return

At **`442370` entry**, require `[ESP]=40e290`; `[ESP+4]=h` is a Lua object
handle, not a native function pointer. Let `L=[4b7ce4]`, `B=[L+4]` (Lua stack
allocation base), `c=[L+c]` (Cbase index), `T=[L]` (top). The pinned producer's
shape is:

```text
h = c > 0
callable TValue = B + 12*(h-1)
gob              = B + 12*h
shooter          = B + 12*(h+1)
damage           = B + 12*(h+2)
damagetype       = B + 12*(h+3)
part             = B + 12*(h+4)
T                = B + 12*(h+5)
```

`442e90` reached `442460`: it inserted the referenced function **before** the
five pending arguments, incremented Cbase, and returned that incremented index.
`442370` then inserts another slot with `4445d0` and copies/normalizes the
callable there using `4423e0`. Both insertions can reallocate the Lua stack.
Never retain a physical backing pointer, or assume the Lua arguments remain at
their initial guest addresses through execution.

`4423cc → 444b90 → 444c30 → 444800` dispatches the callable at
`B+12*(argumentIndex-1)` with `argumentIndex=c+1` after the second insertion.
Tag **-4** is a Lua prototype pointer and takes `44489f → 4448e4 → 4470f0`.
Tag **-5** is a C function pointer and takes `4448ae → 444990`, whose indirect
native call is `4449e8`. Tag **-7** points to a closure; its embedded TValue at
closure+12 distinguishes C (-5) from Lua (the decoder requires -4), with
underlying function/prototype at closure+16. Closure pointer and prototype
pointer are distinct identities. Active copies use -9/-10/-8 respectively;
`442410` normalizes these back to -4/-5/-7 when copying an active value.

At **`4470f0` entry**, `[ESP]=4448e9`, `[ESP+4]=closure or0`,
`[ESP+8]=prototype`, `[ESP+c]=argumentIndex`. The actual parameters start at
the current `B+12*argumentIndex`; this interpreter loads constants from
prototype+8 and bytecode from prototype+16. This supplies a second boundary
for confirming Lua execution, without guessing a native callback address.
`4448e9` alone is shared by other script calls and does not identify OnDamage.

At the selected API's **return PC `40e290`**, ESP must equal entry ESP+4,
and **EAX=0** means protected execution returned normally (`444bd9`). EAX=1
also reaches that PC after a caught Lua error (`444c18`); it must not be
classified as callback completion. The native caller itself ignores EAX.
At `40e293`, `442e20` restores the block and truncates Lua top. Arguments,
function identity and strings therefore must be immutable copies made at entry.

A future owning implementation must distinguish unmatched invocations by
thread/lifetime plus an increasing local invocation identity and entry ESP,
retaining ancestry until normal return. A function pointer or return PC alone
cannot distinguish recursive/nested calls, and sequential calls can reuse ESP.
The fixture pairs two nested entries to prove that distinction only; there is
no production hook, delivery/completeness mechanism, or new callback packet
schema in this task. Animation/task-write correlation remains separate work.

The native fallback at `40e29d–40e2d2` tests a mask, selects a type record from
`497a88`, and calls its +14 C pointer at `40e2c9` with native values. It cannot
stand in for the script function above. Its concrete target is intentionally
unresolved; the selected positive Lua branch bypasses it.

## Exact evidence and checks

Original EXE: 761856 bytes, SHA256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`.
The archive hash remains
`cfdae6e7d02b1823a59d0b85aa8eaca2f057dbb27e7b86d9a7199fc069f642d8`.
`audit.cjs` reads both in place, validates the level1 length/CRC/hash, checks
14 exact rel32 calls, and emits **31 small byte windows** with original VA,
PE file offset, length, exact hex and individual SHA256 in `original-pins.json`.
`disassembly.txt` decodes only those selected windows, not the whole executable.
Xref scans are candidate discovery; the relevant instructions were inspected.

For example, VA `40e26b`, file offset `e26b`, length50 is exactly:

```text
5553e83e14050050e8a847030083c40c8b83840000008b505052e8064c030050e8e040030083c408e8884b03005f5e5d5bc3
SHA256 12b4fbc0db98e4eea2a4fde276803cf8c376c09bf736b7d38c2a6cab2a13f53b
```

The corrected helper, VA `4426a0`, file offset `426a0`, length34:

```text
6a01e8f9fbffff6a02e8f21d00008b44240c50e80869000050e89248000083c410c3
SHA256 a1dbcb67e3067f2c8de4a62da63d7c15b007fdd643b6cdcbc63aad1ea9f1b80b
```

Recovery from the repository root:

```sh
node scratch/runs/20261204-mdk2-damage-callback-native-boundary/audit.cjs
node --test scratch/runs/20261204-mdk2-damage-callback-native-boundary/fixtures.test.cjs
```

`decode.cjs` demonstrates only the selected entry layout against a 64KiB
authored byte fixture. Each guest byte is translated through the **owning
exports' `guest_to_wasm`**, rejecting sentinel0xf0/physical OOB and finally
rechecking every mapped byte. `src/13-exports.wat` forwards that export to
`$g2w`; no direct-window formula or fixed emulator region base is substituted.
The fixture deliberately maps adjacent guest bytes non-contiguously, including
high guest addresses and a page boundary. It tests a Lua closure separately,
nullable arguments, exact signed conversion, wrong tags/header/type, wrong
function/cache/caller/stack shape, unreadability, 128-byte string bounds,
terminators, mapping change and nested same-function identity. Positive reads
leave the complete fixture memory unchanged. These are authored layout checks,
not an original-game or production-translator execution test.

One initial negative fixture overwrote the last character instead of the NUL
and correctly failed its expected-throw assertion; its offset was corrected
to the measured string length before the final 32/32 pass. Prior evidence is
retained read-only. Recovery records contain Git/source identities and relevant
binary diffs, plus the owned new-file patch; no media or source tree was copied.

The native boundary and five arguments are pinned. The smallest remaining
runtime edge is **the actual original-loaded `l1_r1.SmallTargetOnDamage` TValue
and event3 reference at an owning selected entry**, followed by that same
invocation's normal return. No runtime heap address, state18 hit, task credit,
physical death, complete event delivery or performance result is established.
Docs-only publication uses the focused audit/fixtures; no build was needed.
Box ID/state/expiry/stop receipt: all null.
