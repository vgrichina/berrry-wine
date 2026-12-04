# Public dialog radio range selection — 2026-12-04

This checks Windows 98 emulator API compatibility for guest programs. Production
was read only. Both public handlers already exist; no API generation was needed.

`test/test-dialog-radio-group-1307.js` authors a PE process and executes x86
push/call/ret instructions against exports resolved with LoadLibraryA and
GetProcAddress. A registered parent owns three BS_RADIOBUTTON siblings with IDs
13071–13073 and a BS_CHECKBOX sibling with ID 13079. All windows are created
through CreateWindowExA, and GetParent/GetDlgItem confirm their public identities.

Public queries first return `[0,0,0,0]`. CheckDlgButton seeds `[1,0,1,1]`.
CheckRadioButton(parent,13071,13073,13072) succeeds, and IsDlgButtonChecked
returns `[0,1,0,1]`: both endpoint radios clear, the middle becomes checked,
and the outside-range checkbox stays checked. Public SendMessageA/BM_GETCHECK
agrees at all three checkpoints. No private control state is read or written.

The contract follows Microsoft's [CheckRadioButton documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-checkradiobutton)
(inclusive identifier range, outside-range controls unaffected) and
[IsDlgButtonChecked documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-isdlgbuttonchecked)
(check-state query). No native Windows or Wine reference run was used.

Inspected nearby coverage: test-radio-mutex exercises automatic mouse selection
on two Find-dialog radios; test-mspaint-flip-radio-groups checks original-app
clicks; test-win16-dialog checks original Solitaire dialog rendering. None
asserts this authored public Win32 range transition and checkbox isolation.

The focused run passed 67 public calls and 12 IsDlgButtonChecked queries.
Every call checks exact stdcall ESP, EBX/EBP/ESI/EDI, and no retained/overflowed
guest spans. The range setter and all queries check all 4096 stack bytes,
including the expected pushed arguments/return address, plus an entire unrelated
83-byte allocation. CreateWindowExA/DestroyWindow legitimately use the lower
stack for callbacks, so their stack guard covers only the upper 2048 bytes.
These APIs have no caller output buffers. Cleanup destroys all five windows,
confirms IsWindow becomes false, unregisters the class, unloads user32, frees
guest allocations, and stops harness audio in finally blocks.

Both the prerequisite and final `flock /tmp/wine-build.lock bash tools/build.sh`
completed successfully; the focused test passed again on the final module
SHA-256 `687e671f72ba66b822e40570d1146457ec0787bc96510153cd5b41486b76cfd7`.
The repository-wide evidence checker exceeded its bounded output buffer
(ENOBUFS/SIGTERM), so that checker is not a pass. Local artifact existence,
containment and size are separately checked when writing this run's result.

Evidence: `scratch/runs/20261204-refill-1307-dialog-radio-group/`. No defect was
reproduced. This is a bounded synchronous manual-radio test, not a claim about
automatic selection, rendering, subclass callbacks, invalid IDs, or native
Windows behavior. Shared working-tree edits belong to other workers; a captured
diff records the observed state but cannot prove atomic source provenance while
other workers edit. No module, media, or source-tree copy was retained.
