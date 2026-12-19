# Settlers III bitmap startup boundary, 8688

2026-12-19 (task dated 2026-12-18). **Actual failing bitmap API captured;
no production repair proved. Gameplay remains UNREADY.** One unchanged
original reaches the title and clean demo-information screen, then reports
`80070716`, `hbm != NULL`, `DirectX\Ddraw.cpp` line 907. The failing operation
is the **file fallback** for `gfx\Siedler3_72.f8007e01f.dat`, rather than the
preceding resource lookup alone. The reserved second original is unused and
remains repair-only; no additional diagnostic original was run.

Evidence: `scratch/runs/settlers3-bitmap-startup-8688-20261218/`; `result.json`
is written last. This is original Windows 98 emulator compatibility work.
Guest input and bounded owning-CPU argument observation identify required
emulator behavior, with no real-system target. The
[8640 DSOUND repair](settlers3-dsound-exports-8640-20261218.md) is preserved.
No guest patch, forced handle/error/return, extracted-bitmap fallback,
replacement media/configuration, ignored exception, acquisition, Wine,
subworker or deployment is used. Frozen 5216 resource helpers/fixtures,
4696 GetProcAddress work and Moto 8552 actions remain untouched.

## Actual calls and source boundary

Existing `set_api_log`, `log` and `log_api_exit` hooks record arguments and
returns synchronously on the actual CPU Worker. A bounded run-local wrapper
replaces the parent's completed DSOUND instruction observer; it does not
invoke resource lookups or write guest memory. It retains endpoint, slot,
guest TID, registers, return address, copied name, module headers/resource
root, LastError, and the existing read-only resource size/RVA getters.
Its checked reader preserves the parent's shared-authority refusal. The
synthetic wrapper control checks forwarding, raw arguments, owning TID,
NULL/error and resource getters; this is not a new actual-Worker regression.

All six calls below are on **endpoint 8, slot 2, guest TID 3**. Each retained
entry/exit pair has the same TID and an ESP increase of 28 bytes. The name is
the full installed path `c:\bluebyte\settlers3demo\gfx\Siedler3_NN.f8007e01f.dat`.
There is no integer resource ID. Every request has `IMAGE_BITMAP=0` and
requested dimensions `cx=0, cy=0`.

| NN | hmodule | flags | returned handle | LastError |
|---|---:|---:|---:|---:|
| 70 | `0x400000` | `0x2000` | NULL | 1814 |
| 70 | NULL | `0x2010` | `0x410006` | 1814 |
| 71 | `0x400000` | `0x2000` | NULL | 1814 |
| 71 | NULL | `0x2010` | `0x410007` | 1814 |
| 72 | `0x400000` | `0x2000` | NULL | 1814 |
| 72 | NULL | `0x2010` | **NULL** | 1814 |

`0x2000` is LR_CREATEDIBSECTION; `0x2010` adds LR_LOADFROMFILE. The decisive
pair is `baseline1/bitmap-8-30.json` / `bitmap-8-31.json`, return PC
`0x568451`. The preceding resource pair is records 28/29. The dialog follows
these calls in the retained event log and is personally reviewed in
`05-demo-info-continue.png`. It is not gameplay.

The captured module has a valid PE signature, matching image base `0x400000`, resource
RVA `0x3af000` and resource-directory size 6120 bytes. The copied root has
zero named entries and five type IDs: **1, 3, 12, 14, 16**; RT_BITMAP=2 is
absent. Thus resource failure is supported by actual directory bytes, not
inferred from HRESULT. The resource-size getter is zero after these calls;
6120 is the directory size, not a loaded bitmap's size. The failed file's
actual byte length/header is **UNKNOWN**. No dimensions are invented for it.

In canonical `5760eceb0`, `src/09a7-handlers-dispatch.wat`:

- `$handle_LoadImageA` sends the resource attempt through
  `$gdi_native_load_bitmap` / `$gdi_bitmap_load_resource` with RT_BITMAP=2;
  a miss sets LastError 1814 and returns NULL.
- With LR_LOADFROMFILE, it instead calls `$load_image_bitmap_file`, which
  opens the exact VFS path for reading with OPEN_EXISTING, validates size and
  BMP/DIB data, and creates the bitmap. Failure returns NULL. This helper
  does not replace the previous WAT LastError on its failure paths. The same
  1814 also survives the two successful file loads above, so it cannot locate
  the failing internal file-load branch.

The complete 81-file source manifest contains bitmap files 70, 71 and 80–85,
but no file 72. Its exact original 70/71 files have BMP signatures and are
481078 bytes each. The unchanged local launch manifest covers all 81 files.
This establishes **source-media absence**, not installed-VFS absence: the
installer/converter could create additional files. This run did not capture
the actual file-open result, installed VFS entry or DIB header for 72, nor the
guest branch choosing that name. Missing installed data, a loader failure and
an earlier filename-selection defect therefore remain alternatives. No
general API correction, public baselineFAIL/fixedPASS pair or new bitmap
semantics is justified by this evidence. Changing the carried error alone
would not make the bitmap load succeed.

The next investigation must explain the exact file fallback and why the
original selects image 72, without synthesizing it from 70/71/80–85 or
changing installation/configuration. If reference behavior is needed, use an
owner-provided real Windows VM with this exact original package; no Wine
reference or reference result is supplied here. No frozen resource-family
continuation is needed or authorized by this diagnosis.

## Identity, bounds and closure

Main was pulled first, selecting `5760eceb0fdc1f712ab27b6ba5b09ee9843e8fef`.
All 162 parent compiler-input hashes match that Git version, so the tested
DSOUND-fixed module is reused: SHA-256
`5d68788249b1f83fce4cc6ccdeccc3ad165f421ae647b83b6d178c54923af8d9`.
The existing Git-backed source reader excludes foreign WIP; HTTP/module/map
and source-read audits are retained. The wrapper's final forwarding/getter
control passes. No production code or tracked test changes, new full build
or repaired original are claimed; the parent's locked build is parent evidence.

The one 600-second queue starts 2026-12-18 23:58:25 UTC and admits at
2026-12-19 00:04:50.619 UTC: disk **2045505536 bytes**, available RAM
**5510432 KiB**, all three existing locks ascending/nonblocking. No extension,
waiver, peer abort or foreign cleanup occurs. Runtime minimum is
**1864146944 bytes**; the 1750000000-byte guard does not trigger and the
1500000000-byte owner floor is preserved.

The normal original SETUP route uses the DirectX notice, Welcome, unchanged
default destination, FileConverter and s3Demo in explicit
`/opt/google/chrome/chrome`, with normal Auto/Threads/clocks/quality. Two
ordinary balanced mouse clicks continue title and demo information. On the
observed error, an owned stop closes the scope; no stale endpoint is reused.
Native exit0/no leaks and Chrome exit0/both EOFs are captured, the profile is
removed, and all four host memories are released. The game stop reports
`forced:true`; this is not normal Quit. An explicit complete render/audio
retirement acknowledgement is not captured. The independent watchdog observes
closure. The separate input poller exits143 and is absent; its three setup
inputs completed. All recorded runtime PIDs are checked absent.

The original 81 files/package are rehashed after closure. Recovery uses Git,
the retained parent module/map/facts and this run's exact observer/recipes;
no source-tree snapshot, media copy, installed-state export, WASNAP or WARP
is created. [Performance preparation](../perf/recipes/settlers3_demo/bitmap-startup-8688/README.md)
remains zero runnable measurements and one UNREADY entry. External box ID,
state, expiry and stop receipt are null.
