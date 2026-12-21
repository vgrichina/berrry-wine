# Bermuda task-window enumeration — 2026-12-20

Worker BERMUDA-10280, fresh single task starting 03:37:35 UTC, bounded to
04:17:35 UTC. Guest API, input and binary inspection serves Windows 98 emulator
compatibility only. No Wine, guest patches, manual guest disassembly, real-user
capture, worker, box, browser, deployment or performance changes.

## Public contract and implementation

The [Microsoft Windows 3.0 SDK reference](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#enumtaskwindows)
documents a specified task handle, an unchanged DWORD callback argument, a
BOOL FAR PASCAL callback, stopping on FALSE and a nonzero API result on full
completion. Microsoft's [Q92528 Windows SDK article](https://jeffpar.github.io/kbarchive/kb/092/Q92528/)
identifies EnumTaskWindows as top-level enumeration; its callback separately
checks GW_OWNER. Hidden owned top-level popups therefore remain candidates;
WS_CHILD windows do not.

USER.225 now enumerates windows of the actual emulated task. Loader setup
publishes each live task's existing DGROUP task handle and creator thread in
the shared hidden task page; DOS termination retires that association before
releasing the module/start record. GetCurrentTask remains stable when DS
temporarily names another segment. GetWindowTask resolves the window's creator
through that association, rather than returning the caller's DS or inferring
ownership from HINSTANCE, WNDPROC or the current task.

Each invocation stores its callback, DWORD, target, cursor, original segments
and bounded window/generation snapshot on the guest SS stack. The far-return
continuation supports reentry, uses all sixteen AX bits for BOOL, supplies the
callback data selector in AX, restores DS/ES and performs Pascal cleanup. No
callback executes under the window-table lock. Destroyed/reused windows and
retired tasks are revalidated before delivery. USER.54 EnumWindows remains a
separate implementation. No heap allocation survives an abandoned invocation.

The public references do not establish native order under window creation or
reparenting, or historical error values for invalid tasks/null callbacks. The
implementation safely refuses invalid input and snapshots candidates; tests of
mutation assert bounded emulator lifetime behavior, not undocumented native
parity. Any requirement for exact native mutation order needs an owner-provided
real Windows VM run; no such reference was substituted here.

The next original failure proved GDI.480 SetViewportOrgEx was missing. Its
Win16 bridge now delegates to the existing DC engine, validates live DC state,
sign-extends both coordinates and optionally returns the previous origin as
exactly two signed WORDs. Unlike window placement, -32768 is a coordinate,
not CW_USEDEFAULT. The [Microsoft API reference](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setviewportorgex)
defines the previous-origin output, optional NULL pointer and BOOL result.
No shared Win32 setter or foreign source was changed.

## Actual ordinary installation progress

The [10272 route](bermuda-normal-install-10272-20261220.md) previously stopped
at USER.225, batch 62. After Castle's explicit source/module/runtime handoff
of ee2228a76, a fresh ordinary INSTALL scope on port 20280 passed USER.225
twice and reached **batch 73**, then failed at **GDI.480 SetViewportOrgEx**.
The native receipt records exit 1, no signal/supervisor termination and
leaked:false. The failed control was marked UNKNOWN; its endpoint was never
contacted again. No host Quit was sent. Native failure is not natural guest
Quit.

That launch used the unchanged complete original media, ordinary
c:\joydemos\bermuda\install.exe route, full VFS, child-process support,
default clock/rendering and no settings/save/registry seed or payload bypass.
All three weighted emulator slots and native supervision bounded the run.
Admission retained 1,537,133,228 bytes for the full installer/output budget,
2,621,440 KiB available RAM and the 1,504,194,304-byte runtime disk guard.
Actual initial disk was 1,540,022,272 bytes; sampled minimum 1,539,584,000.

After the GDI.480 fix passed authored tests, the separate fresh 20281 scope
was **refused before process creation**: free 1,528,393,728 bytes was below
the unchanged 1,537,133,228-byte admission requirement; RAM passed. No retry,
capacity polling, foreign cleanup, threshold waiver or reserve change followed.
Consequently the fixed GDI.480 has public-NE verification but no original-game
after-run yet. No subsequent original API blocker is known. Installer terms,
ordinary default setup completion, installed game, player/world consequence
and natural guest Quit were not reached or claimed.

## Tests and retained evidence

The authored public-NE USER.225 regression is RED at the original missing
ordinal and GREEN with normal and compatibility modules. Two actual WinExec
tasks with independent DGROUPs and the same module exercise task selection,
DS decoys, hidden owned popups, child/foreign exclusion, FALSE stop with DX
nonzero, AX=0100 continuation, nested foreign enumeration, callback destruction
and creation, empty live tasks and real child DOS exit. Public MakeProcInstance
and FreeProcInstance surround the callbacks; tests verify the callback AX data
prologue, unchanged DWORD, nonvolatile registers and Pascal stack restoration.
USER.54 separately sees both tasks.

The authored public-NE GDI.480 regression is RED at the missing ordinal and
GREEN for signed coordinates including -32768, previous POINT16/canaries,
optional output, SaveDC/RestoreDC, invalid/deleted DCs and ABI preservation.
Both new test-*.js entries are discovered in the unit tier. Final focused
checks cover both modules for these tests, NE ITERATED loading, GDI.470,
Castle's default close and GDI.160, shared viewport origins and DC-origin
pixels: sixteen passing runs, plus all **2,945** canonical NE-loader checks.

The full Node v24.18.1 build passes with
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`.
Final canonical module is 2,939,719 bytes, SHA-256
`47441a424663964112c2bbe2d51fc4865d09a05dba5e80d35bc68bbe7abba460`;
all 163 compiler inputs match. No source views, custom compilation or module
copies were used. Existing NE ITERATED/GDI.470 and Castle DWP-close changes
remain intact. The five union-gate changes only move existing line anchors;
the callback review records the new stack-owned continuation and unchanged
producer ownership limitations.

Evidence: `scratch/runs/bermuda-enumtaskwindows-10280-20261220/`. Fresh in-place
verification passed all 264 files and 21 directories, file types/lengths/CRC32s/
SHA-256s and unzip -t. Original retained ZIP is 13,706,765 bytes, SHA-256
`13ea47f92e2cea02c8d90ffe62ae1906bac30b4332c12c3b63edb8056bd9130d`.
No download, re-extraction or duplicate staging. The original trace is retained
losslessly as installer/stdout.log.gz with an uncompressed hash/length receipt.
Initial fixture mistakes, expected review-gate failures and the caught signed
coordinate error remain in dated RED/build logs; corrected GREEN logs are
separate. A final runner's misspelled compatibility-module path was caught;
its failed logs remain and the corrected runner verified all seventeen exit
statuses before publication. No automatic review rejection occurred.

Git archives the source and tests; own binary diff/new-file patches and the
unchanged foreign diff provide the recovery recipe with the published commit.
Retain the 10228 original-media recovery and all protected 10264 archives,
maps and helpers. All owned native processes are closed and absent; no bench
box exists (ID/state/expiry/stop receipt null). Publication, brief Telegram,
release and result.json LAST finish this task; no continuation worker is owed.
