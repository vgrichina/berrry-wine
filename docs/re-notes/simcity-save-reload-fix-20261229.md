# SimCity Windows 3.0 save/reload directory fix, 2026-12-29

An authored Win16 executable reproduces and fixes a concrete USER.100
`DlgDirList` defect. Original SCWv1.0 browser confirmation is pending a fresh
ROOT remote grant; Save ACK alone remains insufficient proof of a durable city.
This work concerns Windows 98 emulator compatibility, including read-only
inspection of original file API calls, not the separate SimCity 3000 candidate.

## Evidence and falsifiable explanation

The predecessor's new RIVER city, two road tiles, funds 20000→19980, advancing
Jan1900→Mar1902 simulation, Save ACK, typed/list-selected reload failures,
ordinary Exit and normal whole closure are retained in
`P1-simcity-first-state-after-picker-20261229`. Its root-only VFS query omitted
subdirectories. It cannot establish that saving failed or that the file vanished.
An earlier CLI run actually wrote and reopened 27248 bytes at `c:\river.cty`.
The failure screenshot lists both RIVER.CTY and SIMWHERE.CTY with an empty
“City in” path; the latter is mounted in `C:\CITY`, suggesting a directory-state
mismatch rather than an absent saved file. This remains an original-specific
hypothesis until complete VFS and actual I/O paths are observed together.

Read-only NE relocation/disassembly inspection identifies SCW segment20:0799
Save `OpenFile(...,0x1040)` and segment32:07a1/07d9 Load existence/open styles
`0x4040`/`0x2840`. Segment32:012a calls USER.100 with list0x72, static0x71 and
attributes0x4010. No original binary, input, guest memory, save data or clock was
patched. The inspection script and text outputs are recoverable in the run.
No Wine reference was used.

The native USER.100 adapter previously populated the list from a full path but
left the current directory, caller path buffer and static path label unchanged.
The Windows 3.0 SDK requires the function to change the current directory,
update that label and remove the directory prefix from the caller buffer.
[Microsoft Windows 3.0 SDK reference, DlgDirList](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#dlgdirlist).
Consequently a listed `C:\CITY\RIVER.CTY` could fail a subsequent bare-name
`OpenFile("RIVER.CTY")` from `C:\`.

## Change and authored verification

USER.100 now shares the existing bounded native USER.195 path preparation,
current-directory and static-label implementation. Its own native enumeration
continues to supply its established file/drive policy. The Thunder adapter is
unchanged. No API stub, budget, gate, callback table or region was added.

`test/test-win16-save-list-reopen.js` authors a small NE executable with actual
public Win16 KERNEL/USER imports. It creates `C:\CITY\RIVER.CTY`, writes and
closes sixteen known bytes, lists the directory, and performs both typed and
USER.99 list-selected existence/open/read/close sequences using the original's
OpenFile styles. It checks exact bytes, path/label mutation, shared DOS AH3B
current-directory semantics, relative paths, invalid-path atomicity, successful
empty listings, zero control IDs and closed handles. Host instrumentation records
real VFS calls without replacing their behavior. The test reads no run artifacts.
The existing directory-dialog ABI, drive-row, selector, stack, bounds and failure
checks remain active; its USER.100 path-output oracle now follows the SDK contract.

Before the fix, the exact saved bytes exist in `C:\CITY` and the list contains
RIVER.CTY, but cwd remains `c:\`, label remains `seed`, path is unmodified and
both existence/open fail with file-not-found. After the fix, both reopen forms
read the exact sixteen bytes from `c:\city`; cwd, wildcard and label agree.
Eight focused checks pass across the tail and compatibility modules: new
save/list/reopen, directory dialog ABI, DOS LFN chdir and interleaved file copy.
The normal Node24.18.1 flocked full build passed with all gates intact.

Evidence: `scratch/runs/P1-owner1072-simcity-save-reload-fix-20261229/`, notably
`authored-before.json`, `authored-after-final.json`, `focused-results.json` and
`full-build-final.log`. Tail module SHA-256:
`8431564c7ac161f8c9beffaa35cbccfa34752fb457759c084f0685cf4462e0a3`.

## Original and lifecycle limits

The next authorized original must use a fresh ROOT box/handoff, newly bound
source/build and dependency-complete actual-driver initialization. It must first
capture every VFS directory/file metadata row, cwd and bounded actual I/O paths;
then observe Save→known file content→ordinary typed/list-selected reopen→same
city, followed by ordinary Exit, BOTH full RAW16/host7/alias/input censuses before
assertions, actual client.finish awaited once, and normal Chrome/native/desktop/
whole joins with EOF/gzip/fsync. An observed failure closes that process scope.
The 43 pinned nonmusic assets and Music No restriction remain in force.

No original, browser, native supervisor, lease or remote box was run in this
local fix phase. Own box ID/state/expiry/stop receipt are null. No unproved audio,
performance, original reload, supplemental DC-color repair or whole P1 acceptance
is claimed. Closed predecessor scopes and endpoints remain closed.
