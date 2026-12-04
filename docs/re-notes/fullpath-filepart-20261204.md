# GetFullPathName A/W file-part and capacity investigation — 2026-12-04

Equivalent maintained coverage exists in `test/test-full-path-name.js`; no new
`test/test-fullpath-filepart.js` fixture or production change is needed.
Run: `20261204-refill-fullpath-filepart`.

This is Windows API compatibility work for guest game resource paths inside the
emulator. No game binary, media, browser, Wine reference or emulator run was used.

## Primary contract

Microsoft documents [GetFullPathNameA](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-getfullpathnamea)
and [GetFullPathNameW](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-getfullpathnamew):
relative names are combined with the process current directory; the result need
not identify an existing file. Capacities and lengths count TCHARs. Success
returns the string length excluding NUL; insufficient capacity returns the
required capacity including NUL. The optional file-part output receives an
address within the actual output buffer, or zero for a directory result.

The documentation does not specify short-buffer contents or the file-part cell
on insufficient capacity. The existing fixture additionally pins this
implementation's no-write sizing behavior; that assertion is not a claim that
Microsoft guarantees unchanged bytes on that path. Modern documentation was
used for the ordinary public contract, not as evidence for historical or exotic
path edge cases.

## Existing coverage and verification

Read the existing full-path, CRT CWD, executable-drive, asynchronous INI and
app-files INI-edit tests before deciding coverage was equivalent. The maintained
full-path fixture has been tracked since `42aeaa128`, with filename-case coverage
in `64823a6ad`. It calls the filesystem host import used by both public WAT
handlers; it does not exercise x86 dispatch or sparse guest memory translation.

For both ANSI and UTF-16, its 15 path cases cover:

- Relative `report.txt` under `c:\work\`, with literal full-path expectations.
- Trailing directory separators, mixed separators and roots, with zero file part.
- Zero capacity with NULL output and capacity equal to the result length, both
  returning length plus one and preserving output and the file-part sentinel.
- Exact capacity of length plus one, literal output including NUL, and adjacent
  output byte guards. The short case is one TCHAR too small for the terminator.
- Exact file-part pointer offsets into output (two bytes per UTF-16 character),
  then decoding the basename from that returned address; optional NULL file part.
- Case-preserving nonexistent resource names, lookup identity, wildcard
  composition and empty-name rejection.

`node test/test-full-path-name.js` passed unchanged under Node; log, receipt,
input hashes and exact relevant dirty diff are retained in the run directory.
The inspected GetFullPathName resolver/import are unchanged from HEAD; other
workers' directory mutation changes in `lib/filesystem.js` were left untouched.
No concrete defect was demonstrated. No path normalization or filesystem
persistence change was made. A full build is unnecessary for this documentation
only change; no code is committed.

No subprocess remains running, no emulator slot or build lock was acquired, and
no Boat box was created (box ID/state/expiry/stop receipt: null). Disk use stayed
below the 200 MiB reservation with more than 6 GB free on `/home`.
