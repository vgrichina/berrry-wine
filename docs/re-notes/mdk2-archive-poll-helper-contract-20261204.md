# MDK2 archive/poll helper: already established — 2026-12-04

**Stop condition met: original helper `0x4515c0` was already established as
`SleepEx(milliseconds, TRUE)` in the newer
[post-context startup note](mdk2-post-context-startup-static-20261204.md).**
No new entry or instruction was decoded (authorized maximum: one entry,
100 distinct instructions). This note connects retained byte proof to the
[archive input callback](mdk2-archive-input-callback-20261204.md), which had
left that helper unexpanded. The older
[poll-history note](mdk2-poll-history-lifecycle-repair-20261104.md) also names
the wrapper and return. No duplicate investigation or source repair is needed.

This is original-game compatibility engineering for the Windows 98 emulator.
Evidence: `scratch/runs/20261204-mdk2-archive-poll-helper-contract/`.
The requested `docs/re-notes/mdk2.md` does not exist; the actual game index is
[mdk2-demo.md](mdk2-demo.md), read before inspection.

Original: `test/binaries/candidates/mdk2-demo/installed/mdk2demo/mdk2Main.exe`,
761,856 bytes, SHA-256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`.
Addresses are original VAs, image base `0x400000`. No media was copied.

| Original VA and retained bytes | Contract |
| --- | --- |
| `4515c0: 8b442404` | Load the caller's single DWORD argument at entry ESP+4 into EAX. |
| `4515c4: 6a01`, `4515c6: 50` | Push TRUE, then the original argument unchanged. |
| `4515c7: ff1570c04800` | Call `[48c070]`, the original KERNEL32.dll `SleepEx` IAT slot. No conditional branch precedes this call. |
| `4515cd: c3` | Plain return; forwards API EAX unchanged and leaves the helper argument for its caller. Normal stack restoration depends on the imported two-argument stdcall cleanup. |
| `457700: 56`, `457701: 6a00`, `457703: e8b89effff` | Archive input callback saves ESI, calls the helper with 0 before its count/read work: `SleepEx(0,TRUE)`. Retained callback listing later cleans its argument; its result is overwritten rather than interpreted as a read count. |
| `4522d0: 6a0a`, `4522d2: e8e9f2ffff` | Poll calls the helper with 10: `SleepEx(10,TRUE)`. |
| `4522d7: a1d0874b00`, `4522dc: 83c404`, `4522df: c3` | Poll replaces API EAX with completion DWORD `[4b87d0]`, cleans the helper argument, returns completion. It does not complete the request itself. |

`verify.cjs` rechecks the two retained wrapper/poll window hashes and callback
prefix against raw-backed original bytes: 13 reused instructions, zero new
decodes. Import resolution checks just descriptor `48db68`, its KERNEL32.dll
name, OFT RVA `8dc54`, FT RVA `8c038`, selected lookup `48dc8c`, IAT `48c070`,
matching original DWORD `8debe`, and hint/name `48debe` (`SleepEx`). It never
imports a decoder or scans a callgraph. Read/seek/decoder families were not
decoded or reverified. There are no unknown transitive game leaves in this
14-byte wrapper; implementation below the imported API is outside game bytes.

The concrete implementation comparison is already in the post-context note.
Current `$handle_SleepEx` in `src/09a0-handlers-base.wat:4499` first tries
`$io_apc_start(12)` for alertable calls. Otherwise it returns zero, cleans
12 stack bytes and yields; a nonzero duration additionally sets sleep state
and timeout, with alertable resumption bookkeeping. Thus 0 requests a yield
without setting a new duration; 10 uses timed sleep state. The cooperative
scheduler in `lib/thread-manager.js:3947` skips not-yet-due sleepers and at
line 4473 consumes duration into a deadline. This comparison establishes no
defect, exact host timing, priority fairness or actual game worker service.

Maintained coverage pointers: `test/test-queue-user-apc.js:129` asserts
non-alertable exclusion, same-thread alertable zero-delay delivery, return
`0xc0` and balanced frames; line 156 covers parked alertable sleep/resumption,
and line 178 covers no-APC return zero. `test/test-cooperative-deadline-clock.js`
contains synthetic scheduler deadline controls. These are coverage pointers
read here, **not tests executed by this task** and not original-game runtime
proof. No exact MDK2 10ms runtime timing coverage is claimed.

UNKNOWN: whether a selected archive callback or startup poll executed on the
current route; pending APC/I/O completion, returned API value, actual elapsed
sleep, startup occupancy, request progress, hangs, rendering and gameplay.
An alertable API call does not prove a pending callback. The poll's returned
completion word is distinct from SleepEx's result. The closed startup monitor
failure remains UNKNOWN, as stated in the newer note.

Only this note is committed. Production/tests/prior evidence remain read-only,
with hashes, inspection Git anchor, relevant binary diff and owned note patch
retained for recovery. No tests/build, live probes, game/WASM/browser, Wine,
download/media work, timed run, Boat or workers ran. The only verification is
finite byte/hash inspection. Disk remains above 6 GB; the owned board watcher
is retired. Box ID/state/expiry/create/stop receipt are all null. Final
publication and preservation receipts precede ownership release, then
`result.json` is written LAST and this single-task worker stops.
