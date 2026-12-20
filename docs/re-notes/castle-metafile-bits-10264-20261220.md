# Castle of the Winds Part I: Win16 SetMetaFileBits (2026-12-20)

Run: `scratch/runs/castle-metafile-bits-10264-20261220/`. This task implements
Windows compatibility for the original shareware game. Guest API, input and
binary inspection describe the emulated Windows program, with no Wine reference
run, guest patch, seed, replacement media or real-user input capture.

## Contract and implementation

The original Learn Spell dialog reached unimplemented GDI ordinal 160 at
game batch 540, EIP `00113553`, after the independently published USER.101 fix
`8fc2f5761`. That fix and its regression remain intact.

[Windows 3.0 SDK SetMetaFileBits](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setmetafilebits)
defines a global-memory argument, a replacement metafile handle, and NULL on
failure. [Microsoft KB79979](https://legacyupdate.net/kb/article/79979/inf-information-on-setmetafilebits)
clarifies that successful conversion transfers the input: the application must
stop using or freeing its original memory handle. This differs from Win32
SetMetaFileBitsEx, which borrows a pointer.

The new Win16 shim checks that the argument is a live global-allocation head,
including pooled and huge allocations. It rejects aliases, ordinary NE
selectors, interior selectors, freed blocks and non-memory GDI handles. It
validates the bounded WMF header, supported 0x0100/0x0300 versions, record
boundaries and final six-byte EOF. Sizes count WORDs, and trailing allocation
padding is not part of the metafile. Drawing opcodes retain the existing
playback implementation and its explicit unsupported-operation behavior.
See Microsoft's [WMF header specification](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-wmf/d169108a-e3fe-436a-bb44-bea61a46ce56)
and [METAHEADER documentation](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-metaheader).

Conversion copies the declared WMF into the existing owned GDI metafile object,
maps its real handle, then releases the original global allocation. Invalid
input and resource exhaustion return NULL without consuming or modifying the
caller's allocation. Handle-map capacity is checked before invoking the mapper
that normally asserts on exhaustion. DeleteMetaFile releases the returned
object and invalidates its narrow mapping.

## Verification

`test/test-win16-setmetafilebits.js` builds an authored NE with actual imported
KERNEL/GDI far calls and uses the ordinary prebuilt production module. It was
RED on baseline canonical module `2732c00994c993134a9d9b1f69299061b0d17bec240b0f1ce33e851595d3e5fa`
at GDI.160, then GREEN on normal and compatibility modules.

The test proves pixel playback after reusing and overwriting the transferred
storage; deletion, repeated deletion and rejected recording-DC lifetime;
documented WMF types/versions and empty WMF; a valid stream crossing 64 KB;
coalesced huge-block reuse; malformed headers/records; invalid memory handles;
Pascal stack cleanup and nonvolatile registers; pooled global allocations; and
actual GDI object exhaustion preserving the failed caller's bytes and padding
canary. It is discovered in the unit tier and has no scratch dependencies.

The focused suite also passes `test-win16-senddlgitemmessage-custom.js`,
`test-win16-dispatch-null-message.js`, `test-win16-default-stack-heap.js`, and
`test-senddlgitemmessage-custom-routing.js`, each against normal and compatibility
modules (ten supervised test runs). Logs and terminal native receipts are in
`checks/`; all report exit 0 and no leaked processes. The complete Node 24 build
uses `WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`.
No alternate source view, custom module compilation or module copy was used.

## Original game result and remaining exit issue

The ten original files remain at the previously verified 10252 `original/`
directory. A fresh supervised scope on port 20264 used the current canonical
module and current JavaScript. Ordinary clicks created a character and selected
Heal Minor Wounds in Learn Spell. Batch 660 rendered the town with the message
"You learn the spell of Heal Minor Wounds!" (`world-before.png`). Right/Down
keys moved the character to visibly different tiles (`world-right.png`,
`world-down.png`). Entering the building at batch 1060 changed the world view
to Castle Gunnhild's General Store and its inventory (`shop-enter.png`).
This establishes an attributable movement and location consequence; no item
purchase or combat is claimed.

File → Exit → No removed all windows, but after another 200 batches the guest
still waited in its GetMessage loop, with quit false and EIP `00100170`.
Natural guest exit was therefore **not achieved**. Host quit closed the scope;
the native receipt reports exit 0, leaked false, and minimum sampled free disk
1536090112 bytes. The outer launch wrapper ended with signal status 143 during
host teardown; the native receipt is the authoritative guest process result.
No later request contacted that closed endpoint.

Read-only inspection found a guest cleanup path at segment 1 offset 0x2f7
calling USER.6 PostQuitMessage. The Win16 DefWindowProc fallback delegates
WM_CLOSE to the native implementation, whereas Win16 DestroyWindow has a far
notification continuation. Missing delivery of those far destruction callbacks
is a candidate for the next exit investigation, not a proven fix in this change.

## Narrow resource recovery and reproducibility

Before code/build/runtime work, the owner-authorized recovery verified and
retired exactly one idle, processed 10248 session raw with its existing adjacent
gzip, then the exact cold `/var/log/syslog.1` inode 134087, size 44017535,
mtime 2026-12-20T00:00:01.847796346, nlink 1. Both used full GNU and Node
byte/size/SHA/CRC checks, stable-generation checks and two root FD/maps audits.
New durable maps/helpers and parent directories were fsynced before retirement.
All older artifacts remain immutable. The existing session archive's allocated
blocks differ by 4096 bytes from an earlier estimate; the fresh full decoded
bytes match, and actual allocated blocks are recorded independently.

The two retirements recovered 3948544 and 39190528 physical bytes respectively.
The session retirement provided staging space for the new opaque syslog gzip.
Staging remained above the owner's absolute 1500000000-byte floor; it did not
remain continuously above the larger 1504194304-byte runtime safety buffer.
The subsequent sized build/runtime admission enforced that larger buffer, RAM
availability and weighted emulator locks. No active log, auth log, rotation,
service, configuration, reserve, media or cache was changed.

Recovery is private and opaque: run `sudo -n /home/user/.nvm/versions/node/v24.18.1/bin/node
scratch/runs/castle-metafile-bits-10264-20261220/recover.cjs --verify` (or
`recover-session.cjs --verify`). The corresponding `--restore` requires the
historical pathname to be absent and enough free space for the full original
plus margin above the runtime floor. Never restore over a newer rotated file.
The older 10148 syslog archive and this generation used the same historical
pathname; their independent maps must not be conflated. Ownership, mode and
nanosecond timestamps are retained; inode, ctime and birthtime cannot be
recreated. `README.txt` and the new maps in this run contain the exact recipe.

Git is the source archive. The run retains the own-path patch, Git and module
hashes, admission and terminal receipts, selected screenshots, original-media
hash verification and final `result.json`. No box, worker, deployment or browser
was created; box ID/state/expiry/stop receipt are null.
