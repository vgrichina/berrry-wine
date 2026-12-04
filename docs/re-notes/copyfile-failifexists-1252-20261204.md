# CopyFileA/W existing-destination flag, 2026-12-04

Scope: one Windows 98 emulator compatibility check, using authored x86 calls
through the loader-patched public KERNEL32 IAT. Production remained read-only.
No game binaries, host mounts, media, Wine reference, browser or bench box.

Inspected existing tests first. `test-vfs.js` covers copying onto read-only
media; `test-vfs-lazy-entry.js` and `test-vfs-overlay.js` cover provider and
overlay copying; `test-duplicate-handle.js` covers copied metadata. None is an
equivalent public A/W existing-destination refusal/overwrite byte test.
The MiniPe helper, built module and both public exports were present.

The [CopyFileA contract](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-copyfilea)
and [CopyFileW contract](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-copyfilew)
specify failure when TRUE meets an existing destination, and successful
overwrite when FALSE meets that destination. Success is nonzero, failure zero;
the three parameters are inputs. These current documents do not establish
native Windows 98 wide-API availability; this test checks the emulator's
exposed A/W compatibility contract.

`test/test-copyfile-failifexists-1252.js` creates exactly two writable VFS files
through public CreateFileA/WriteFile calls. The source is seven distinct
authored bytes including NUL and high bytes; the destination is eleven
different bytes. Before each A/W pair the destination is freshly authored.
Public ReadFile calls establish initial content, then verify both files after
refusal and overwrite. Requesting 32 bytes also detects an incorrect retained
destination tail: successful overwrite must yield exactly seven source bytes.

Every call checks bounded return, no yield, stdcall argument/return stack
cleanup, EBX/EBP/ESI/EDI preservation, and a zero span cursor. Every path and
authored input is checked in full, including guards. ReadFile count DWORDs,
payloads, unused buffer capacity and surrounding guards are checked in full.
CopyFile itself must leave those inactive output buffers unchanged. All opened
handles are closed, both files deleted, live handle count restored, guest
allocations freed, and host disk/audio resources stopped.

Evidence: `scratch/runs/20261204-refill-1252-copyfile-failifexists/`.
The first process failed a harness cleanup assertion that counted retained
closed handle records as live resources. Its log is retained, with no PASS
claim. The assertion now counts live records and a fresh process passes:
51 public calls, four CopyFile calls and twelve complete file readbacks.
No production defect was reproduced.

Required `flock /tmp/wine-build.lock bash tools/build.sh` passed. A final fresh
focused run and the existing `test-win32-file-seek-write-gap.js` both passed
after that build (51 and 18 public calls respectively), under one global
emulator slot. Tested module SHA-256:
`246b27744b4f20b91693d3de70e1dd9f14fe39e3428fdf64db9a46439aa49ddb`.

Limitations: ASCII path spellings encoded separately as ANSI and UTF-16LE;
ordinary linear guest inputs only; no non-ASCII/path-length matrix, sparse
mapping, metadata, read-only destination, missing source, same-path behavior,
GetLastError oracle, native Windows 98 reference or performance claim.
Foreign source WIP is recorded as a binary diff; no module or source copies.
The test regenerates its tiny PE deterministically from the committed fixture.
