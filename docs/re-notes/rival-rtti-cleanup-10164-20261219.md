# Rival Ball CRT typeinfo unload cleanup — 2026-12-19, 10164

Evidence: `scratch/runs/rival-rtti-cleanup-10164-20261219/`.
Guest RTTI, C++, heap and binary inspection serves Windows 98 emulator
compatibility only. Pointer encoding is outside this change. No Wine,
guest patch, resource alias, fabricated catch or throw suppression is used.

## Contract and implementation

Microsoft-authored CRT [typeinfo](https://raw.githubusercontent.com/shihyu/learn_c/master/vc_lib_src/src/typeinfo)
defines the old cache sentinel/node as `{void *memPtr; __type_info_node *next;}`:
on x86 the fields are at offsets zero and four. The type descriptor's cached
name follows its vtable pointer. This is **not** an `SLIST_HEADER`.
The existing SList initializer therefore cannot implement this cleanup.

Microsoft-authored [ti_inst.cpp](https://raw.githubusercontent.com/shihyu/learn_c/master/vc_lib_src/src/ti_inst.cpp)
shows separate allocations for each node and cached name, and the cleanup
walk at DLL unload: start at sentinel.next, save next, free the name, free the
node. Its managed-build lock scaffolding is not a native ABI reference;
its cache layout/ownership and teardown algorithm are explicit. Native
calling convention is independently confirmed by the unchanged Games.dll:
at preferred VA `0x10007856` it pushes the root `0x1000c4f0`, calls the import,
then pops the argument and returns. The implementation is void, one-argument
cdecl. These are source/caller-derived facts, not Windows-oracle results.

Append-only API5057 implements this walk with the existing CRT `heap_free`.
It neither frees the sentinel nor treats sentinel.memPtr as an owned name.
There is no guest callback or yield during the walk. It leaves guest return
registers alone and advances ESP by the return-address word only.

The Microsoft implementation does **not** reset sentinel.next or descriptor
cache fields. Cleanup ends the module-cache lifetime; a repeated call on an
old nonempty dangling chain is not promised. The regression explicitly
resets the root and descriptor cache before testing another lifetime, and
checks repeated calls on an empty root. No invalid-input or concurrent
post-unload use contract is invented.

## Public regression and validation

The authored PE `test/test-crt-typeinfo-cleanup.js` reproduces the missing
import on the pre-fix canonical normal module. On each final canonical
module it passes64 public import calls. It covers image and heap sentinels,
empty lists, two separately allocated nodes/names per lifetime, exact free
count, malloc reuse of every released allocation, unrelated/sentinel-owned
storage retention, descriptor/raw-name retention, explicit new-lifetime
reset, cdecl argument/ESP responsibility, nonvolatile registers and stack
canaries. Allocations and releases use the public CRT imports, not a mock.
The new `.js` test is discovered in the normal unit tier and reads no runs.

Both required generators ran. The required full command
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
passes all ordinary gates. Ten focused executions pass: cleanup,
InitializeSListHead, _malloc_crt, FH3 and C++ throw on normal and compatibility
modules. The adjacent tests include9 SList import/export calls,32 allocator
calls,34 FH3 cases and10 throw cases per module.

Normal module SHA256:
`c1fd8ce63e0aece7f6d181a2cf75d3e94e97e56fe3f3ca23fce2c0789a8a0244`;
compatibility:
`d46010cafd413ead13791581571f27213c50b0c623ae494153de25ee754792ad`.
All163 current compiler input hashes were verified after the full build.

## Original route and custody

WINTREK10160 explicitly handed off source/build/module/runtime at23:27:23,
then Git at23:28:59, after closing its native scopes. This worker preserved
09e and all foreign WIP. Before the new original run, all98 retained Rival
paths matched10036's ORIGINAL hashes/sizes, private nlink1 guards remained,
and the four10156 restoration inode generations were retained. No restore
helper was blindly rerun; historical inode identities are not claimed.

The input is unchanged8800 original installer,6144240 bytes, SHA256
`451bd58080e4afa7e08fb02116cfd8d303777c3271864e6a876706228d01f5cf`.
9560 VFS/registry are prearmed outputs only, never installed inputs. The
controller reuses10156's actual wizard/GDF-OK route, native supervisor,
weighted emulator locks and build lock. Its existing allowance includes
12107776 bytes for partial-export restoration. There are no bulk source,
module or media copies, workers, bench boxes or public deployments.

The first scope is honestly **UNKNOWN**: the added read-only observer used
an unavailable dynamic-plugin module-map entry, and its assertion closed the
scope before GDF OK. No later endpoint contact occurred. Its native scope
closed with no tracked leaks. This diagnostic error was not an emulator trap.

A separate fresh ordinary scope derived the actual image base from the
observed Games.dll DllMain entry and its verified PE entry RVA. Before the
ordinary GDF OK at batch440500, the real guest root at `0xa924f0` contained
`memPtr=0,next=0`; the image MZ check passed. The original then completed
Games.dll detach with DllMain returning1, and proceeded to execute the real
`ShFolder.exe /Q` installer child. This proves advancement beyond cleanup.
It does not replace the nonempty allocator regression with an empty-list claim.

The next actual failure is in that child at batch747: bad opcode `0x6f`,
EIP `0x012d409a` (`w95inf32+0x0040309a`), previous EIPs
`0x012d4064/0x012d4063`. Current compiler facts identify wasm function676 as
`$th_bad_opcode`. This is a new failure, not a missing cleanup API. The
scope closed immediately; an already in-flight request failed during closure,
with no endpoint retry. Supervisor termination is not normal guest Quit.
Installation/Finish, first board, controls and game Quit remain **UNPROVED**.
No installer bypass or unearned installed-game launch was attempted.

Two changed partial outputs (iospecial.ini and registry) have small reversible,
verified gzip XOR deltas and were restored to their original bytes on their
current private inodes. One newly generated222-byte desktop shortcut remains
identified as an incomplete output, not installed input. All98 original
hashes/sizes/private links and68 protected publisher/archive/helper identities
pass final verification. Native receipts report no tracked leaks for either
original scope and both test scopes. Their sampled free-space minima stay
above1.5GB; this is not a continuous-between-samples claim.

Exact own-file patches and relevant binary Git differences are retained in the
run, with the module hashes and recovery recipe. Git remains the source
archive. No external box exists: ID/state/expiry/stop receipt are all null.
The worker tests and publishes this change itself, releases its ownership,
and stops. Final publication/Telegram receipts are in result.json, written last.
