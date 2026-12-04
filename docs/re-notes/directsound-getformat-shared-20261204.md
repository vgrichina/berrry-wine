# DirectSound GetFormat shared output (2026-12-04)

Run: `20261204-refill-0954-directsound-getformat-shared`.

This is emulator guest compatibility for original Windows games. No physical
audio device, playback, timing benchmark, Wine reference, game route or browser
is involved.

Coverage inspection found `test-directsound-buffer-format.js` calling private
handlers with linear output, `test-directsound-frequency.js` checking the
original sample rate through direct dispatch, and
`test-directsound-frequency-original.js` making a public COM GetFormat call
with linear output and no count cell. The public shared-position test covers
cursor cells. None covers public GetFormat output into allocated HEAP_SHARED
WAVEFORMATEX and bytes-written cells.

`test/test-directsound-getformat-shared.js` loads the calculator PE only to
initialize the emulator process and never executes calculator code. Generated
x86 calls published DirectSound thunks and COM vtables to create one 16-byte
mono PCM secondary buffer. The literal format is PCM tag 1, one channel,
8000 Hz, 16000 bytes/sec, block alignment 2, 16 bits, cbSize 0.

Four sufficient-buffer queries cover linear/linear, linear/shared,
shared/linear and shared/shared format/count combinations. Each offers 24
format bytes and expects precisely 18 literal bytes and a DWORD count of 18.
Whole-allocation comparisons guard prefixes, suffixes, the six unused offered
bytes, and inactive allocations. HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize
and HeapValidate establish allocation ownership. Every public call checks its
return value, stdcall stack cleanup, stack guard, EBX/EBP/ESI/EDI preservation,
bounded guest return and zero retained guest spans. Input structures remain
unchanged. Finally blocks release the buffer and DirectSound object, free both
shared allocations, destroy their heap, free test guest allocations, and stop
audio resources. No Play call occurs.

The retained baseline passes both linear-format cases, including a shared
count cell, then throws `ESHAREDHEAP_LINEAR_ACCESS` for the shared format.
Cleanup passes and the finite supervised process exits 1 with no tracked leak.
`handle_IDirectSoundBuffer_GetFormat` translates the format through `g2w` and
uses linear stores, while its count already uses guest-authority `gs32`.

The narrow repair changes only that handler's format writes to `gs16`/`gs32`,
including an explicit zero cbSize. It removes the linear translation and
zero-fill; all 18 output bytes are assigned. Validation, HRESULTs, count and
ABI remain unchanged. Other audio timing, frequency, DS3D, GetCaps and
DirectDraw work belongs to other owners and is preserved.

The source file contains foreign changes. The handler repair and dependent
new test remain uncommitted under the explicit-path commit rule; the run keeps
the exact relevant Git diff, minimal handler patch and new-test patch.
This standalone note records the demonstrated defect independently.

Validation: the committed DirectX source at the recorded baseline commit plus
only the GetFormat handler repair passes all four cases (18 public x86 calls).
Other source files are the current shared checkout, with their input hashes
retained. The original buffer-format test passes, including primary-buffer
cooperative-level behavior and 300 repeated 2 MB buffer releases. The original
frequency-original public test passes its 20-call PCM/cursor sequence using
the isolated DirectX module. Initial helper path/maxBuffer errors and the
foreign storage callback-census build failure are retained separately; their
process scopes are closed rather than relabeled as passing runs.

The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes after
the storage owner repairs the census gate. The new focused fixture also passes
all four cases on the retained final module, SHA-256
`1fa3f6f662a7b6e8eb39efd6f349dbbac92159ab40045667630edfdc86c48cd1`.
Its artifact hash and DirectX source hash match the retained compiler facts.

## Completion (17:57 successor)

Run: `20261204-refill-1757-directsound-format-repair`.
The successor search found the released 10:03 repair and no later GetFormat
owner. Adopted that exact handler repair without changing other DirectX or
host-audio functions. The existing fixture now also queries linear and shared
formats with a null optional byte-count pointer. All six queries retain the
literal 18-byte PCM expectation and whole-allocation guard comparisons; the
four count-bearing queries still require the literal DWORD 18.

The mandatory locked build passes. Canonical and compatibility modules each
pass six queries / 20 public x86 calls, including cleanup. The original
frequency-original public 20-call PCM/cursor control, frequency test, and
buffer-format/cooperative-level test including 300 repeated 2 MB releases all
pass. These are shared-checkout builds; no isolated-commit or audible gameplay
claim is made. The exact GetFormat handler, dependent fixture and this note
are published together through a private index containing only these owned
paths/hunks. The default index and foreign source edits are preserved.
