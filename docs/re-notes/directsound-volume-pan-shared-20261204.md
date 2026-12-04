# DirectSound volume/pan allocated shared scalar outputs

Run: `20261204-refill-1005-directsound-volume-pan-shared`.

Guest audio compatibility only: no physical audio or timing oracle. Production
source stayed read-only; no defect was demonstrated.

Coverage search found `test/test-directsound-volume-pan.js` already checks
linear and private sparse page-crossing output through a test dispatch wrapper.
It does not cover public compiled-x86 COM calls into allocated `HEAP_SHARED`
output memory. GetCaps, GetFormat, frequency, shared position and 3D tests cover
different methods and remain unchanged.

`node test/test-directsound-volume-pan-shared.js` loads the ordinary built module
and uses calc.exe only to initialize process memory, without executing the app.
Guest x86 calls DirectSoundCreate and public COM vtable methods to create one
16-byte mono PCM secondary buffer with CTRLVOLUME | CTRLPAN. Exactly one
SetVolume(-2400) / SetPan(-870) pair precedes four getters: both methods into a
linear allocation, then both into a public HeapCreate(HEAP_SHARED)/HeapAlloc
allocation validated with HeapSize and HeapValidate.

The expected LONG bytes are literal `a0 f6 ff ff` and `9a fc ff ff`. After each
getter the complete 40-byte allocation is compared, including prefix, intervening
and suffix guards and the other scalar. Every public call checks HRESULT/return
value, stdcall ESP, stack guard, EBX/EBP/ESI/EDI and empty borrowed-span state.
The test checks unchanged format/descriptor inputs, no opened voice, HeapFree,
HeapDestroy, buffer/device Release, guest allocation cleanup and audio shutdown.
It makes 16 public x86 calls; it never calls Play.

Validation: focused fixture passed before and after the mandatory locked full
build; the original volume/pan test also passed. Baseline module SHA-256:
`70cb7c042cdf1cfb0944635576d06be2731d1ffa4676e995628ef65530969d31`.
The relevant control helpers and public create/get/set handlers were compared
verbatim with committed main and are identical. Foreign GetCaps/GetFormat/3D
and host-audio changes were preserved. Exact source pins, relevant Git diff,
owned new-file patches, logs, module identities and finite supervision receipts
are retained in the run directory, with `result.json` written last.

All emulator fixtures acquire one free weighted emulator flock; the build
acquires only the build flock. No game/browser route, worker, benchmark box,
Wine reference or deployment was used. Box ID/state/expiry/stop receipt: null.
