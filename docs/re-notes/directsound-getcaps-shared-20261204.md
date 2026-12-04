# Public DirectSoundBuffer GetCaps shared output

Run: `20261204-refill-0953-directsound-getcaps-shared`.

This is guest audio capability compatibility. No physical audio, playback,
clock advancement, timing benchmark, Wine reference or hardware/mixing oracle.

Coverage inspection found `test/test-directsound-buffer-format.js` calling
private GetCaps handlers with linear output and checking primary storage size.
`test/test-directsound-shared-position-output.js` exercises public shared cursor
outputs, but does not call buffer GetCaps. No equivalent public sparse coverage
was found before authoring `test/test-directsound-getcaps-shared.js`.

The new fixture uses the ordinary compiled module and real x86 CALLs through
published DirectSound COM vtables (GetCaps slot 3). The loader PE only initializes
the process; calculator is never executed. It creates one ordinary secondary
buffer: mono PCM, 8000 Hz, 16 bits, block alignment 2, 16 bytes, requested flags
`0x80` (CTRLVOLUME). The output is first an ordinary linear allocation, then a
36-byte allocation obtained through public HeapCreate(HEAP_SHARED)/HeapAlloc.
Public HeapSize and HeapValidate verify the allocation, which has a shared
authority address rather than a linear alias.

[Microsoft's DSBCAPS definition](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee416818(v=vs.85))
has five DWORDs, giving this fixed x86 layout:

| Offset | Field | Assertion |
| --- | --- | --- |
| 0 | dwSize | 20, initialized by caller |
| 4 | dwFlags | Literal `0x80`, excluding location bits `0x0c` |
| 8 | dwBufferBytes | Literal 16 |
| 12 | dwUnlockTransferRate | Compared across authorities only |
| 16 | dwPlayCpuOverhead | Compared across authorities only |

[GetCaps documentation](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708924(v=vs.85))
specifies DS_OK on success and distinguishes requested flags from buffer-location
flags. The fixture deliberately leaves hardware/software location and both cost
values unconstrained. Full 20-byte equality is a same-object authority control,
not an independent capability oracle. Eight-byte prefix and suffix guards,
unchanged descriptor/format, HRESULT, stdcall stack cleanup, stack guard,
EBX/EBP/ESI/EDI, zero borrowed spans and zero span overflows are checked.

Baseline: linear output `[20,128,16,0,0]` passed; shared GetCaps threw
`ESHAREDHEAP_LINEAR_ACCESS` in g2w. Failure cleanup passed. The handler had used
g2w plus linear zero/store operations on caller-owned output. The smallest fix
changes only `handle_IDirectSoundBuffer_GetCaps`: write its five DWORDs with
gs32, preserving the existing values. DS3D, frequency, GetFormat, playback and
host audio logic are untouched by this task.

Every scope is finite and supervised. Fixture scopes take one available
emulator flock; the build takes only the build flock. The fixture frees its
shared allocation, destroys its heap, releases buffer/device and frees every
test-owned guest allocation, then stops the host audio adapter. No Play is called.

Validation: the committed WAT closure plus only this handler replacement passes
all 12 public x86 calls, including both output authorities and full cleanup.
The original buffer-format/cooperative-level/300-round release test and public
shared-position test also pass. The first mandatory locked build stopped before
compilation at a foreign storage callback-census gate; that failure is retained.
After the storage owner supplied its lifetime review, the mandatory locked full
build passed. The new fixture also passed on the retained final build module.

Evidence, module/source identities, exact relevant Git diff, minimal handler
patch, new-file patches, logs and process receipts are retained in the run
directory. The mixed-owner DirectX source and dependent new test remain
uncommitted, as required by the explicit-path commit rule; this note can be
published independently. Apply the retained handler/test patches together.
