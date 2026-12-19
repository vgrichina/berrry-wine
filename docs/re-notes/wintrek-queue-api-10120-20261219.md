# WinTrek USER334 queue-status adapter — 2026-12-19

Task evidence: `scratch/runs/wintrek-queue-api-10120-20261219/`.
Adopts the released implementation fragment and imported-NE regression from
[10116](wintrek-real-next-api-10116-20261219.md). All guest queue/input/stack
inspection is solely Windows 98 emulator API compatibility engineering.
No Wine reference, security investigation or real-user capture is involved.

The original executable already reached USER334 GetQueueStatus with flags
`007f` at batch 1167, return `0017:063a`, after File/New and Star Fleet
Command. That earlier process trapped and closed; its endpoints are retired.

## Contract and reviewed implementation

Microsoft's [C 6.0 calling convention reference](https://www.pcjs.org/documents/books/mspl13/c/cadvprg/)
documents left-to-right Pascal arguments, callee cleanup and the four-byte far
return address. Section 12.8.7 Table 12.3 places the high word of a long in DX
and the low word in AX. USER334 therefore reads one WORD at SP+4 and returns
past six bytes total. This is a DWORD value, not a far pointer conversion.

The [GetQueueStatus contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getqueuestatus)
places current categories in the high word and newly added, still-pending
categories in the low word. The reviewed fragment calls exactly the production
Win32 path's `input_idle_queue_created`, `msgwait_probe_input`,
`user_queue_status(mask)` and `user_queue_check_new(mask)`, then splits the
result into DX:AX and calls `win16_api_return(2)`. No queue item or payload is
removed. Selective masks acknowledge only the selected observations; the
native helpers retain FIFO and hardware-input state for subsequent retrieval.

`test/test-win16-queue-status.js` imports actual NE USER334, PostMessage and
PeekMessage. Its fourteen queries cover empty, zero, selective and full-WORD
masks, repeated/new observations, retained current status and exact FIFO
payloads, DX:AX, Pascal SP, nonvolatile registers, selectors and caller/MSG
guards. This task adds PUSHF snapshots on both sides with alternating flag
patterns, checking CPU flags explicitly. The unit tier discovers the `.js`
test. The earlier unmodified fragment passed fourteen calls in each mode and
82,155 native queue neighbor checks in each mode; those are inherited evidence,
not fresh canonical-module results for this task.

## Installation and verification

WINROIDS10100 explicitly released its source and coordinator transferred the
reviewed MCI dependency paths. Removing the USER334 additions reproduced the
pre-handoff source exactly. Its MCI changes and regression were reviewed and
adopted; foreign WIP remains untouched.

External space recovery finally admitted the ordinary build at 22:36 UTC.
The required WINE_SKIP_COMBINED_WAT=1 locked full build passed all normal
gates. The first attempt exposed five shifted union-gate source positions;
updating those positions by two lines preserved the exact reviewed sites.
Normal module SHA-256: e1d91c42e57532fc7caa6ae1849a5100ef6ba6f4eea04341970b68ecf8e1da4d.
Compat: a8e74408696a7455433643d2d40ab65b3e65d4f9e8c1e0f511f610d42e51366b.

Fresh current-source normal and actual compatibility modules passed fourteen
USER334 calls including flags preservation and 31 MMSYSTEM702 calls each.
Canonical bytes matched the RAM-tested bytes. Native queue checks passed
82,155 assertions per mode. Input-name/mapping neighbors and six host MCI/MIDI
tests passed. All seventeen public DispatchMessage NE cases passed; its older
extracted-closure subfixture failed because existing helper dependencies were
absent. An attempted whitelist repair exposed another dependency and was
fully reverted. This unrelated fixture remains a recorded limitation; the
focused queue/Win16/MCI suite passed without weakening assertions.

The original five-file WinTrek package ran in place under native supervision
and weighted locks. File/New, Star Fleet Command and the continue click reached
batch 1310, beyond the former USER334 failure at 1167. No next unsupported API
was observed. Subsequent control stdin was closed, preventing further screen
or gameplay evidence. The verified owned process group was retired with
SIGTERM, exit zero and no leaked process; this is not guest Quit.

A fresh original WinRoids options/File-Quit route tested the adopted MCI
implementation: ExitProcess(0), batch 3805, final syncDepth=0, eip=0, yield=2,
quit=0, clean supervisor receipt and no leaked process.

Evidence includes exact patches, source/module hashes, build and test logs,
controls and supervision receipts. No box was created; box ID/state/expiry/
stop receipt are null. Final publication and release receipts are in the
ignored run result.
