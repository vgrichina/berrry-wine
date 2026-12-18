# Settlers III zero-transfer investigation, 8496

2026-12-18. **UNREADY; no repair.** One narrow original baseline reproduces `0x7da5e6` and captures two C++ pointer-exception payloads. The instruction observer exhausts its 250,000-step limit in a loader loop before either throw. The FIRST consuming CALL/JMP/RET or pointer, throwing caller, HRESULT, API cause and complete zero lifetime remain **UNKNOWN**. No second original or speculative patch is justified. Gameplay, owned action and normal Quit remain unproved.

Evidence: `scratch/runs/settlers3-zero-transfer-8496-20261218/`; `result.json` is written last. This is Windows 98 emulator compatibility engineering; guest input and inspection identify required emulator behavior. The [8472 POP repair](settlers3-addr16-pop-8472-20261218.md), [8440 import-identity repair](settlers3-copy-source-8440-20261218.md), [8416 investigation](settlers3-zero-producer-8416-20261218.md), earlier JMP, VirtualFree and six decoder/SEH repairs are preserved. No production source, tracked test, guest bytes, HRESULT, return, exception, allocator, foreign WIP/review, donor, recovery map or deployment was changed. No Wine, subworker or external box was used.

## Canonical preparation and controls

Initial strict pull is current at `775904215822594b180fe66e08c2887f560af4ce`. The existing Git-backed read view excludes every uncommitted foreign source/review. Locked canonical build passes on retry: first compiler RSS 417.5 MB exceeds the unchanged 407 MB gate; retry is 390.4 MB. This was a build-resource failure, not a source defect; no gate or source workaround was made. All 162 compiler inputs match pinned Git. Module SHA-256 is `dd16363f227939db799c3de2427723fdc7b53d59b70a08641586849ba266c248`; matching map is `2fb85bf97f356ecf817b7c3e691f8c33ac647ae43dcdcf5092944e19a9715ddd`. The 115 build-process source manifests verify 6,984 unique paths against Git.

All 16 focused invocations pass: addr16 POP (1,069 cases), ALU, ALU immediate, PUSH, invalid Group 5 SEH, raw SEH frame, decode-store fallthrough, self-modifying relative JMP, VirtualFree operation validation, decommit zero/unmapping, unhandled/continued SEH, POP memory-stack addressing, aggregate PE/NE widths and KERNEL32 import identity. There is **no new baselineFAIL/fixedPASS pair**, because no emulator defect was proved or repaired.

The run-local owning-CPU observer passes authored controls in the main process and a real Node Worker before the original runs. Those controls cover installation before instance assignment, an actual CALL into a mapped zero span, the preceding instruction and changed stack, raw/fetch agreement, C++ payload bytes and a completed zero-byte write receipt. They validate the mechanism, not the original transfer or exception semantics. The original's generated `baseline1/guest-worker-trace.js` preserves the exact tested instrumentation.

## Original and captured limits

One runtime follows original SETUP → DirectX notice OK → Welcome → unchanged `C:\BlueByte\Settlers3Demo\` destination → original FileConverter → original s3Demo. Chrome is explicitly `/opt/google/chrome/chrome`; normal Auto, Threads, clocks and app-default quality are retained. The wrapper holds all three existing emulator locks in ascending order. Browser admission independently checks at least 2.0 GB disk and 2.5 GB available RAM before HTTP/browser work; native disk guard remains 1.75 GB. Actual admission is 2,143,604,736 bytes and 5,144,896 KiB available RAM. Minimum native disk sample is 2,008,649,728 bytes, with no disk trigger or deadline expiry.

Independent HTTP preflight checks the module/map SHA before launch. All 260 served responses across 116 unique paths match pinned Git, the retained module/map or the declared observer. All 81 originals (57,854,015 bytes) and retained ZIP remain unchanged; archive SHA-256 is `f7a2c2cc25d81cf712e628597114afebf4e3a988d4f5b8d89cd6cb17bbd4f3f4`.

Endpoint 5, TID 1 emits these records:

| Record | Observed fact | Limit |
| --- | --- | --- |
| `baseline1/causal-5-1.json` | Before the first observed original CPU run, the 96 bytes at `0x7da5e6` are zero; raw/fetch agree. | Not a pre-load write history. |
| `baseline1/causal-5-2.json` | Observer arms at repaired-loader block `0x7b570c`; target remains zero with stable direct translation. | No repeat POP acceptance claim. |
| `baseline1/causal-5-3.json` | At step 250,001, EIP `0x7b699c`, target-write epoch 0, overflow 0, invalidation 0. Observer deliberately disarms. | Last ring is a loader loop, **not** the terminal predecessor. Later writes are unobserved. |
| `baseline1/causal-5-4.json`, `-5.json` | Two synchronous C++ throw payloads with magic `0x19930520`, object-variable address `0x074ff3c4`, ThrowInfo `0x00629140`. | No live instruction/API ring reaches these throws. |
| `baseline1/causal-5-6.json` | Actual terminal EIP `0x7da5e6`, ESP `0x074ff867`, EAX `0x074ff074`, 96 zero target bytes, raw/fetch equality. | FIRST transfer and zero producer remain unknown. |

The type diagnostic is `.PAVCHResult@Win32@@` and its bases: **a pointer exception**. The first object-variable DWORD is `0x08806420`, then `0x088069b0` at the second throw. The observer's bounded direct-address reader excludes those pointees, so it captures the pointer storage, **not the CHResult instance or its HRESULT**. A zero DWORD following the pointer is not a proved HRESULT. Stack words `0x00769cb4`, `0x005af760` and `0x0076e00d` are retained raw; without instruction/call correlation they are not certified throwing callers or API returns. The existing printed EIP 0 comes from the host diagnostic context; the synchronous owning CPU reports `0x07500b38`. Neither identifies the original throwing instruction.

The original PE has base `0x400000`, SizeOfImage `0x3b9000`, entry RVA `0x3b1000`; `0x7da5e6` lies outside that extent. The owning CPU's sampled DLL table enumerates zero rows. This establishes neither another image/section owner nor a Windows allocation lifetime: a direct translated address alone does not prove such ownership. Initial/boundary/terminal samples are zero, but writes before arm or after the bounded observer stops are unknown. No architectural decoder contradiction was established, and the zero-entry diagnostic was not suppressed.

Future authorized investigation should preserve this failed baseline. Its observer must avoid spending the instruction budget on the intervening loader loop, retain API history independently of instruction arming, and safely read the **pointed-to** C++ object through the existing read-only sparse translator. Validate that revised observer with actual API/throw controls before another original. This task does not claim that preparation or a corrected original has run.

## Closure, publication and recovery

The first folder, `baseline/`, contains only a failed nonblocking flock admission (42 ms); no browser, HTTP or guest started. A peer acquired locks between observation and acquisition; the earlier board statement that locks were free was corrected. `baseline1/` uses a finite first-lock wait, nonblocking acquisition of the remaining two, and fresh in-browser resource checks. It is the only original runtime. The reserved tested-repair postfix is unused.

Both scopes close native exit 1/no leaks. The actual original closes Chrome exit 0 with both EOFs and profile removed; every tracked, supervisor and independent-watchdog PID is independently absent. Fatal closure has no per-host guest retirement/memory-release receipt; this is explicitly unknown and is not normal Quit. No failed endpoint was contacted again. `cleanup-verification.json` holds the receipts.

Recover from pinned Git, retained module/map/facts and run-local scripts; original input identity is in `source-assets.json` / `source-assets-final.json`. No source-tree or media copies were made. Only this dated note and [UNREADY performance preparation](../perf/recipes/settlers3_demo/zero-transfer-8496/README.md) are published. No performance number, WASNAP or WARP is claimed. External box ID/state/expiry/stop receipt are all null. The worker seals evidence last, releases ownership and stops.
