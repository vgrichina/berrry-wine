# RegQueryValueExA/W allocated shared outputs

Run: `20261204-refill-1005-registry-queryvalue-shared`.

Emulator guest configuration compatibility: public compiled-x86 calls query one
authored `REG_SZ` named `MapName`, containing `Cove`, in a task-owned HKCU key.
The focused test is `node test/test-registry-queryvalue-shared.js`.

Coverage search found host registry/DirectX metadata tests and
`test-reg-query-value-ex-wat.js` (direct WAT handler entries, linear buffers),
but no equivalent public compiled-x86 allocated HEAP_SHARED data/type/size test.

Baseline module SHA-256:
`70cb7c042cdf1cfb0944635576d06be2731d1ffa4676e995628ef65530969d31`.
Both linear A/W controls passed; shared ANSI returned 234 despite exact capacity
5. The query import read the shared size cell through its linear helper, and
its REG_SZ writer also assumed linear memory.

The repair is confined to `lib/storage.js` `reg_query_value`: synchronous guest
metadata reads/writes and bytewise REG_SZ output, with existing host-only
fallbacks. No changes to the completed `reg_enum_value` implementation.

All four A/W linear/shared cases pass, with literal ANSI bytes
`43 6f 76 65 00` and UTF-16LE bytes `43 00 6f 00 76 00 65 00 00 00`.
Exact capacities and returned sizes are 5/10 bytes, type is 1, all surrounding
64-byte-block guards and source inputs survive. Every public call checks
status, full stack/stdcall cleanup, EBX/ESI/EDI/EBP and zero span use/overflow.
The test deletes its value/key, closes its key, frees both shared allocations,
destroys its heap, and frees every guest fixture allocation in finally blocks.

Validation: new 34-call fixture, completed RegEnumValue fixture, original
storage registry suite and DirectX registry metadata suite pass. Mandatory
locked build and final focused rerun are recorded in the run evidence, together
with source patches, hashes and finite native-supervision receipts. No game,
browser, Windows/Wine reference or benchmark box was needed.
