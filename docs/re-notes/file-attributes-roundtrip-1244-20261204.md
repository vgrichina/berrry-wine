# File attribute round trip, 2026-12-04

No defect reproduced. Production sources stayed read-only; the new test uses one
authored byte in a private, memory-only VirtualFS through compiled public x86 IAT
calls. It never mounts host files or changes host permissions.

Existing coverage was checked first: `test-getfileattrs-shared-input-output.js`
reads fixed NORMAL/directory masks through A/W and linear/shared inputs;
`test-findfirst-shared-output-output.js` sets HIDDEN|ARCHIVE and enumerates it.
`test-vfs.js` checks attribute change notification, and overlay tests check
read-only drives. None exercises this public READONLY/HIDDEN round trip. The
first two existing tests passed before authoring the new test (51 and 17 calls).

The contract comes from Microsoft's
[SetFileAttributesA](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-setfileattributesa),
[GetFileAttributesA](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-getfileattributesa),
and [attribute change example](https://learn.microsoft.com/en-us/windows/win32/fileio/retrieving-and-changing-file-attributes).
Set returns a nonzero BOOL on success; Get returns the attribute mask, or
INVALID_FILE_ATTRIBUTES on failure. READONLY=1, HIDDEN=2, ARCHIVE=32;
NORMAL=128 is valid alone. Callers explicitly include unrelated bits when
changing a mask. These contemporary docs supply the basic contract, not an
independent Windows 98 execution oracle.

`test/test-file-attributes-roundtrip-1244.js` creates one absent name using
CREATE_NEW, writes literal byte 0x57, closes it, and saves its original flags.
It explicitly sets ARCHIVE, then checks literal masks 32, 33, 35, 34, 32 and
restores the saved original mask (128 in this run). Each query checks public
existence and the complete mask, including unrelated bits. Reopening for read
confirms size 1 and byte 0x57. Cleanup restores attributes, deletes the owned
file, queries absence, closes handles and frees guest allocations.

Every API call checks exact stdcall stack cleanup, the complete stack/code/input
allocations, EBX/EBP/ESI/EDI, a separate decoy allocation, output buffer guards,
and released spans. Calls without output buffers must preserve both complete
read/count allocations. ReadFile/WriteFile outputs have literal count/content
checks. There are no additional allocation/encoding matrices.

Validation: the new test passed 25 calls, including a final run after the
required `flock /tmp/wine-build.lock bash tools/build.sh` passed. The build
reported only a wall-time budget warning; its checks passed. The module SHA-256
was `c1abf93ab10944755006926280aa768c1badbd80369b5682df1f55ef56a321d6`
for all runs. Build minimum sampled free disk was 6,290,325,504 bytes, above
the owner's 6,000,000,000-byte floor. Emulator tests acquired one available
global slot each; none held a slot while waiting for the build lock.

Evidence: `scratch/runs/20261204-refill-1244-file-attributes-roundtrip/`.
Logs, commands, hashes, owned patches and contextual foreign source diffs are
retained there, with result.json written last. No module/source/media archive
was copied. Foreign source WIP was neither changed nor committed. Initial module
provenance cannot be reconstructed solely from a source diff captured afterward;
the matching hash and fresh full build/final test are recorded separately.

Limits: ANSI local file attributes only; no assertion about READONLY access
denial, directory attributes, error codes, wide setters, host permissions,
network drives, game progress or Windows reference behavior. No Boat box was
created: box ID/state/expiry/create/stop receipt are all null. No workers,
browser, Wine, deployment or background emulator resources were started.
