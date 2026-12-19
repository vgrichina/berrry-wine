# WinRoids KEYBOARD.133 GetKeyNameText — 2026-12-19, worker 10040

Implemented the far Pascal adapter in `src/09e-win16-api.wat`, reusing the
existing fixed-layout GetKeyNameTextA renderer. All five original WinRoids
Options key labels now populate: Z, X, M, Space and L. The next actual blocker
is USER.195 DlgDirListComboBox, batch 3624, return 0013:0703. Options does not
complete. WinTrek's separate USER.451 blocker was not investigated.

Microsoft Windows 3.1 SDK Programmer's Reference Volume 2 (April 1992), printed
pages 389–390, specifies LONG, far LPSTR, a word-sized int limit/result, scan
bits 16–23, extended bit 24 and don't-care bit 25. Crucially, cbMaxKey excludes
the terminating NUL and should be one less than the buffer size. The adapter
therefore adds one for the shared Win32 capacity. Windows 3.0's reference calls
the limit WORD and has incorrect flag-bit text corrected by the 3.1 manual.
The Pascal frame is IP/CS, size, offset/selector, LONG low/high; cleanup removes
ten argument bytes plus the far return. AX supplies the copied character count;
DX and the caller's other registers, selectors and flags survive.

Primary manual:
https://bitsavers.trailing-edge.com/pdf/microsoft/windows_3.1/Microsoft_Windows_3.1_SDK_1992/PC28916-0492_Programmers_Reference_Volume_2_199204.pdf
Pascal/short-return conventions also follow the Windows SDK Calling Convention
and Microsoft C 6 Advanced Programming Techniques sections 12.8.6–12.8.7.
The manual was streamed through pdftotext; no large PDF copy was retained.

Zero length and null selector return zero without writing as explicit emulator
policy. Unknown scans retain the shared renderer's question-mark fallback;
these are not claimed measured historical Windows error results. Existing
Ctrl/Shift/Alt names already coalesce sides, including don't-care calls, while
bit 24 still distinguishes navigation keys from keypad twins. No host layout,
new names, Win16 GetLastError guarantee, Wine reference or other-layout parity
is introduced. Guest keyboard/input and binary inspection solely implement
Windows 98 game compatibility, with no real user input capture.

`test/test-win16-getkeynametext.js` is in the unit tier and generates an NE image
with a real imported KEYBOARD.133 ordinal relocation and far call. Published
3cbf5a57f traps before the original Options-form continuation in both modes.
The candidate passes 269 calls in each canonical normal/compat module, including
SS:480a/max20, independent literal names, extended/don't-care/irrelevant bits,
WORD 0xffff, short limits, exact truncation/NUL/guards, null/no-write policy,
full registers/selectors/flags, exact Pascal SP and unknown-ordinal fail-fast.
Six canonical public API/mapping/OEM runs and sixteen in-memory keyboard/Win16
neighbor runs passed. The required locked full build passed all gates.
Six effective normal/compat mutations independently remove the extra NUL byte,
misread the LONG word position, or corrupt Pascal cleanup; each is rejected.
The first exploratory mutation edited an unused VFS alias and did not apply;
its original log is retained separately from the six corrected controls.

Actual compiler inputs and runtime reads were pinned to published
3cbf5a57f9eb8eb5e824409dd7f5c1b2c451b9e1 plus the owned adapter; all 163 inputs
match the full-build facts. Normal SHA-256 is
f0ce160e631d73923f2becd7b500a8a397f9a0e9895f4318b068098babd64824;
compat is 708d332b7f3347690329de55832ce3660d6418edad7b1bc57eb062a0c25f7a8a.
Compact binary deltas independently decode to those complete hashes in RAM;
the retained helper rebuilds them from the published baseline without module
copies. Redundant owned XOR evidence was retired only after cold verification.

The already verified five original files (499934 bytes total) were reused in
place, unchanged. The ordinary Options scope exited 1 at USER.195 and closed.
A separate fresh New Game scope accepted Space/Up/Z down/up and exited 0 through
File → Quit at batch 3780. Its batch-3623 starting image exactly matches a fresh
idle control. At batch 3778 the action image shows a circle around the rotated
ship and a partial green/red bar; idle shows no circle and a full green bar.
Both scores remain zero and both guest Quit paths exit 0. This establishes an
input-dependent visible consequence, not a hit or full playability.

The initial non-PTY harness had closed stdin at batch zero. Its supervisor was
explicitly terminated; the guest shut down orderly with no leaks. That scope
is not counted as guest Quit. All later scopes used real PTYs, finite native
supervision and emulator-slot locks; all closed without leaks or stale endpoint
contacts. Disk preflight admitted the sequential atomic build peak only after
coordinator headroom restoration and RIVAL10036's explicit final handoff.
No module copies, downloads, manifests, desktop registrations, deployment,
workers or test boxes were created. Foreign WIP, Rival's note/exports, archives,
proofs, donors, recovery maps/helpers and holds were preserved.

Evidence and final Git receipt:
`scratch/runs/winroids-key-name-text-10040-20261219/`.
