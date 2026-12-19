# Rival Ball Start Menu dialog continuation — 2026-12-19

Run: `scratch/runs/unfinished-game-api-9560-20261219/`.
Original intake, complete publisher member manifest and README/licence:
[`rival-ball-demo-8800-20261219.md`](rival-ball-demo-8800-20261219.md).
Earlier unfinished route:
[`rival-ball-installed-first-board-8824-20261219.md`](rival-ball-installed-first-board-8824-20261219.md).

## Concrete cause

The unmodified 6,144,240-byte publisher installer has SHA-256
`451bd58080e4afa7e08fb02116cfd8d303777c3271864e6a876706228d01f5cf`.
It ran in the CLI with ordinary default component, destination and shortcut
choices. The Start Menu controls rendered correctly, but Install could not
finish the page. No game executable had run at this baseline.

The pinned original API trace proves a narrower cause than the earlier
browser observations: the outer dialog receives synchronous
`SendMessageA(hwnd=0x1000d, msg=0x408, wParam=1, lParam=0)` during navigation.
That callback creates the custom Start Menu page and enters its message loop.
The emulator logs `ABANDONED wndproc ... msg=0x408 ... after 64 rounds
(yield_reason=7)`. The later ordinary Install click posts completion `0x69a`
to the custom page, which reads the folder and forwards it to the parent;
the abandoned navigation stack can no longer resume installation.

The public NSIS 3.01 StartMenu/Ui source retained by investigation8848 explains
the custom-page protocol. Its byte equivalence with this publisher's NSIS3.0
plugin is unknown; the decisive evidence above is the original API trace and
production emulator routing, not assumed binary equivalence. No proprietary
disassembly, guest memory inspection or patching was used. This work implements
Windows 98 dialog APIs for the guest installer, not real-system input or
security behavior. No Wine oracle or Windows reference claim is made.

## API repair and focused evidence

[SendMessage](https://learn.microsoft.com/en-us/windows/desktop/api/winuser/nf-winuser-sendmessage)
waits for the window procedure to finish. The
[DLGPROC contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nc-winuser-dlgproc)
uses FALSE for default handling and TRUE with DWL_MSGRESULT for a specific
result; nested messages may replace that result before the final return.

For current-thread custom messages (at least WM_USER) to USER dialog-marker
windows, `handle_SendMessageA` now delegates to the existing DefDlgProc guest
continuation. Both APIs have the same four-argument stdcall frame. The existing
result epilog retains the original API return address, HWND and parameters
beneath the live callback. Cross-thread routing still runs before this branch;
SendMessageW delegates through the same route. No new thunk or shared saved
continuation is introduced.

`test/test-sendmessage-dialog-yield.js` loads an authored PE through the full
production module and creates a real dialog through the public API. The
DLGPROC waits for a filtered queued completion, then calls LoadLibraryA, yielding for host service. The test explicitly
models the unavailable-library host result, then checks that the original
caller resumes once, same-dialog nested A/W sends retain their own result,
TRUE/FALSE obey the dialog convention, and stack guards/nonvolatile registers
survive. This is a declared loader-service seam, not a DLL-loader test or
synthetic gameplay. The initial baseline module `6f05972f…` consumes the DLL yield (0 versus expected 5). The strengthened regression also reproduces the exact message-wait loss on published `7e99aed5…` (0 versus expected 7); the repaired source
passes all four A/W/BOOL combinations. The new test is discovered in the unit
tier.

## Required build and original GREEN route

The full locked build passed on published base `2122f427d` plus this repair.
Normal module SHA-256:
`80e29ca995a494f6bb40da30e0a8217e2c587c93987ba0b59b60202f20b3ad1e`;
compatibility module:
`1e2adce52c37c40affbbaef0a5663c5bdf6f7171d03977db3bc76167fb694377`.
The focused regression passes on both. Neighbor tests pass 70 DispatchMessage
assertions and 76 SendDlgItemMessage cases; the optional authentic RichEdit
extension was skipped because its fixture was not supplied.

A fresh original run with the repaired canonical module followed the same
ordinary default route. Install advanced beyond Start Menu into the real
**Installing** page and selected the original destination output folder.
`green-installing.json` records that visible original UI at batch914264.
It then terminated on **unimplemented `_malloc_crt` during DLL initialization**
(module0xa86000). Native exit1, both output EOFs, and no leaked process are
retained. A cleanup quit request raced the already-closed endpoint and received
ECONNREFUSED; it was not retried. No later inspection contacted that endpoint.
This task fixes the custom-page navigation blocker; it does not claim complete
installation, a playable game, or a full successful original runtime.

Every installer launch armed maintained `--save-vfs` and registry export before
execution, with explicit `--max-batches=20000000 --max-seconds=600` and finite
native supervision. The two clean baseline stops saved the unpacked installer
VFS. The failed final scope exited through the initializer exception before the
normal final export, so those retained files describe the baseline generation,
not a completed repaired installation. No installed-game state or complete
installed manifest is claimed. The original complete publisher member manifest,
README and licence remain retained at parent8800. No borrowed saves, switches,
guest patches, silent installation or external Windows/Wine oracle was used.

All compiler source reads used Git plus explicitly owned source, preserving
foreign WIP. No module copies, media downloads/expansions, filesystem settings,
public deployment, worker or external box were created. Build and runtime disk
receipts record the enforced 1,500,000,000-byte floor. Boxes ID/state/expiry/stop
receipt are all null. Recovery uses the parent8800 intake recipe and the
published source commit; the small run helpers and command records identify
exact arguments, source pins and module hashes.
