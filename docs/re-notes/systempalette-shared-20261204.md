# GetSystemPaletteEntries allocated shared output (2026-12-04)

Run: `20261204-refill-1115-systempalette-shared`.
Windows 98 game compatibility engineering; no Wine reference behavior used.

The current shared tree passes the authored public compiled-x86 regression:
the first eight fixed system entries agree with independent documented bytes
in both linear and actual `HeapCreate(HEAP_SHARED)` / `HeapAlloc` allocations.
Production handlers remained read-only throughout this task.

This is a **foreign-WIP-dependent result**, not a clean-HEAD claim. The existing
uncommitted `handle_GetSystemPaletteEntries` change removes the eager `g2w`
and physical preclear before the existing guest-aware writes. It predates this
task and is preserved. The new dependent test remains uncommitted in the shared
tree; its complete creation patch is retained in the run. Only this independent
note is published. No new handler repair or ownership claim was needed.

## Independent contract and existing coverage

The [Microsoft Device Driver Adaptation Guide, sections 3.1.1–3.1.2](https://www.pcjs.org/documents/books/mspl13/win/w3ddkadp/)
specifies the static palette initialization, positions the first half in the
lowest device entries, and gives RGB plus zero flags for those entries. Its
GetPalette contract specifies zero output flags. The historical table supplies
the first eight RGB triples: black, dark red, dark green, dark yellow, dark blue,
dark magenta, dark cyan, and light gray, with component values 0/128/192.
Microsoft's [RGBA palette documentation](https://learn.microsoft.com/en-us/windows/win32/opengl/rgba-mode-and-windows-palette-management)
retains the same ordered standard colors. This is the established Windows
palette convention used for this bounded Win98 compatibility test; no fresh
Windows VM observation or universal device-driver claim is made.

The public [GetSystemPaletteEntries contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getsystempaletteentries)
defines range retrieval into PALETTEENTRY arrays and the retrieved-entry return
count. [PALETTEENTRY](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-paletteentry)
defines byte order as red, green, blue, flags. The test's literal expected bytes
come from these documents, never a runtime palette readback or copied emulator
implementation. It excludes special desktop colors and dynamic entries.

Before authoring, searched existing tests for GetSystemPaletteEntries. The only
existing case, `test/test-gdi-system-palette-span.cjs`, compiles a public guest
and covers direct/sparse VirtualAlloc buffers, but never HeapCreate/HeapAlloc
HEAP_SHARED. Its desktop/palette/render matrices were not repeated here.

## Focused fixture

`test/test-systempalette-shared-output.js` loads an authored PE, resolves public
kernel32/user32/gdi32 exports, and executes x86 PUSH/CALL/RET instructions through
the emulator. It configures a temporary 640×480×8 display through public
ChangeDisplaySettingsA, obtains a display DC and a compatible memory DC, checks
BITSPIXEL, RC_PALETTE, SIZEPALETTE and SYSPAL_STATIC, and queries entries 0–7.

Four readbacks cover the two DCs and independent linear/shared destinations.
Each checks all 80 allocated bytes (32 output bytes and 48 surrounding/inactive
bytes), the entire inactive output and unrelated 73-byte shared allocation,
unchanged DEVMODE input, full 4096-byte stack outside the prescribed call frame,
exact stdcall cleanup, and EBX/EBP/ESI/EDI preservation. Shared allocations are
validated by public HeapSize/HeapValidate. Every call checks released guest spans.
All 49 public x86 calls and all four queries passed in the initial module
`08e28b647fe52aea8e3af8745962a875fd9a1fcdc8af56dee1c0eb0bb5e76231`.

Cleanup deletes/releases the DCs, restores display settings, validates and frees
both shared allocations, destroys the shared heap, unloads both DLLs, frees all
guest fixture allocations and stops harness audio. The finite native supervisor
reports exit 0 and no tracked process leak. Runs use one free global emulator
flock slot; builds hold no emulator slot.

## Build, evidence and publication

The initial mandatory locked build failed on another worker's active
AdjustWindowRectEx `sizeof` syntax. That worker corrected its own code; this
task did not edit it. The failure receipt and log remain in the run.
The final mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed.
The retained final module has SHA-256
`830e6f8a1c7f6166acb5efc3eee93ffa9433e6e2355e7427f7a41c4759d3997d`;
its compiler facts match the artifact and all 152 compiler-input hashes matched
the working tree at capture. The focused fixture passed again on that retained
module: four queries, 49 calls, full guards/ABI checks and complete cleanup.
The target handler and independent expected constants were unchanged by this
task. This adds allocated-shared coverage to the existing sparse-output WIP;
it does not establish a new defect or qualify unrelated concurrent changes.

Evidence is under `scratch/runs/20261204-refill-1115-systempalette-shared/`:
supervision receipts/logs, retained exact tested modules, relevant Git binary
diffs, compiler-input hashes, owned creation patches and publication records.
No source-tree/media copy, game/browser route, worker, benchmark box or deployment
was created. Box ID/state/expiry/create/stop receipt are all null. Disk supervision
enforces at least 6 GiB free; evidence stays below the 200 MiB reservation.
`result.json` is written last, after ownership release and evidence verification.
