# Memory Map — wine-assembly vs Windows 98

## Size, regions, and the addresses that are safe to quote

512 MB WASM linear memory — `(import "host" "memory" (memory 8192 32768 shared))`, and the **region map** runs to `0x20000000` exactly, with nothing above it.

The import's maximum is 32768 pages, but **nothing grows at runtime**: `host.js` creates the memory with `initial === maximum`, so it is a fixed size chosen once at launch. Every app gets 8192 pages (512 MB); an app that has been *measured* to exhaust the 288 MB sparse backing pool may set `bigMemory: true` in `lib/apps.js` to be created larger instead, and everything above `0x20000000` becomes `$VIRTUAL_BACKING_EXT`, the second sparse backing window. **32768 is the last safe maximum**, not an arbitrary one: `$virtual_backing_ext_end` is `(i32.shl (memory.size) 16)`, which reads correctly at 2 GB and 3 GB because every comparison it feeds is unsigned, and wraps to 0 — silently reporting "no extension window" — at exactly 65536 pages. That window is deliberately **not** a region — a region has to fit inside the import's initial memory, and this one only exists on a host that chose the larger size — which is why `region-layout.js` still reports the map ending at `0x20000000`. Code asks `memory.size`, never the declaration, before touching a byte up there. A handful of apps opt in (five on 2026-12-02: kkrieger, the Arcanum demo, Pirates! 2004, Morrowind and the Black & White 2 demo; grep `bigMemory` in `lib/apps.js` for the current list); a device that cannot spare the pages falls back to 512 MB with a warning rather than failing to launch.

So "512 MB" is still the right number for nearly every app, and the ceiling is a per-app launch decision, not something a long-running app drifts into. To check what a browser run actually holds, and whether it is growing, use `tools/memory-series.js` — it reports the wasm size and the JS heap as separate series precisely so guest-arena size is never mistaken for a JS leak.

**Most region bases are the ALLOCATOR's output and are not written down anywhere.** `src/00-regions.wat` declares about 300 regions, nearly all of them `region.declare`, which states a *size* and lets the compiler place it. So a base moves whenever any earlier region changes size or a new one is added, and a hex address copied into a note, a comment or a JS file is wrong at the next edit with nothing to say so — `tools/region-census.js --js-copies` is a hard build gate for exactly that. **Do not read a base out of this file. Run `node tools/region-layout.js`**, which asks the compiler where things actually landed, or read `lib/region-map.generated.js`, the one mirror every host loads.

What *is* durable is the handful of addresses that are an ABI rather than a placement — these are the ones pinned in the declarations and the only ones safe to quote (checked against `region-layout.js` on 2026-12-02):

| Base | Region | Why it cannot move |
|---|---|---|
| `0x00012000` | GUEST_BASE (60 MB) | what every `g2w` resolves through |
| `0x03D12000` | GUEST_HEAP_BASE (~3.9 MB) | derived, `g2w 0x04100000` |
| `0x07012000` | GUEST_STACK (1 MB) | derived, `g2w 0x07400000` |
| `0x07112000` | THUNK_BASE (256 KB) | derived, `g2w 0x07500000` |
| `0x08000000` | VIRTUAL_BACKING_BASE (288 MB) | sparse `VirtualAlloc` backing window |
| `0x1A000000` | THREAD_CACHE_BASE (~26 MB) | decoded-code cache, carved from the pool's tail to free the direct window |
| `0x1BC00000` | GUEST_PAGE_TABLE (4 MB) | one packed PTE per 4KB guest page |
| `0x1C000000` | DIB_BACKING_BASE (63 MB) | backing window |
| `0x1FF00000` | THREAD_RPC (1 MB) | backing window |

Plus one span, `$DIRECT_WINDOW` `0x0`–`0x08000000`: a transparent named limit, not a region, and the range `$g2w`'s fast path covers. Inside it, four derived `$GUEST_FIXED_POOL_*` holes at `g2w 0x04000000/0x05000000/0x06000000/0x08000000` are guest memory a program may reserve at exactly those addresses (Crusaders of Might and Magic's level files point into them); they are why the thread cache moved out.

The PE loads at its preferred `image_base` (typically `0x400000`). `g2w(guest) = guest - image_base + GUEST_BASE` is now the **direct-window case only** — when that result falls outside `$DIRECT_WINDOW`, `$g2w` tries the DIB range (guest `0x50000000`, backed by DIB_BACKING_BASE) and then the selected sparse translator: the experimental flat page table or the record-walked affine map backed by VIRTUAL_BACKING_BASE. A miss returns the NULL sentinel at `0xF0`; packed-mode misses are authoritative and never fall through to the record walk.

Two things that used to be in this list and are gone: **CACHE_INDEX no longer exists as a region at all**, and the threaded-code cache is `$THREAD_CACHE_BASE`, pinned above the direct window (main's 15 MB plus fifteen worker partitions) — `$THREAD_BASE` survives only as a per-thread cursor global, so the cache size is a partition limit, never a separate region.

Why the map is allocated rather than hand-placed: [watx-region-safety-design.md](watx-region-safety-design.md).

**The software D3D renderer's arena is deliberately not a region** (`src/09ai1-d3d-render-arena.wat`, 2026-12-10). Each instance that renders through the software executor (headless: main's; in the browser: the render Worker's) maps a 32 MB slot from the sparse backing pool on its first draw, plus page-backed overflow chunks (at least 4 MB each, at most 63) once its resident textures outgrow the slot's pool half. Each is a `$virtual_alloc_committed` range registered in `$MAPPED_VIEW_TABLE`, the same as the Device's render targets, so a guest `VirtualFree` refuses it. Draw-transient blocks live on a stack at the slot's top; resident textures and the fixed-function cache in a first-fit pool at its bottom and in the chunks. Nothing rendering allocates comes from the guest heap any more. `d3d_render_retire_heap` unmaps the slot and every chunk. A fixed region was tried first: a 48 MB and then a 32 MB carve from the pool's tail. Neither held GTA III's resident set, which is 30 MB+ at its menu. The 32 MB carve also left a 256 MB pool, which refuses Black & White 2's HeapReAlloc growth series (`test-heap-arena-release`). And every app would have paid for it, rendering or not.

## WASM Linear Memory Layout (512 MB)

The shared memory is fixed at 8192 WebAssembly pages. This diagram shows the
major regions. Only the pinned bases in the table above are exact; any other
address in the diagram is illustrative and has probably moved, so ask
`node tools/region-layout.js`.

```
0x20000000 ┌────────────────────────┐  End of shared linear memory
           │  DIB pixel arena (63MB)│  Fixed CreateDIBSection backing
0x1C000000 ├────────────────────────┤
           │ Flat guest PTEs (4MB)  │  One packed entry per 4KB guest page
0x1BC00000 ├────────────────────────┤
           │ Thread cache (~26MB)   │  Decoded code, pinned out of the direct window
0x1A000000 ├────────────────────────┤
           │                        │
           │  VirtualAlloc backing │  288MB for sparse high guest maps
           │  pool (288MB)          │
           │                        │
0x08000000 ├────────────────────────┤  End of direct g2w window
           │  High private tables   │  API hashes, regions, COM/DX state
0x07E00000 ├────────────────────────┤
           │  File mapping zone     │  MapViewOfFile allocations
0x07992400 ├────────────────────────┤
           │  DLL metadata          │  DLL and resource tables
0x07992000 ├────────────────────────┤
           │  PE staging (8MB)      │  Temporary PE/DLL load buffer
0x07192000 ├────────────────────────┤
           │  (free, 256KB)         │  was CACHE_INDEX_BASE; pages replaced it
0x07152000 ├────────────────────────┤
           │  IAT thunk zone (256KB)│  API import trampolines
0x07112000 ├────────────────────────┤
           │  Main stack (1MB)      │  Guest ESP starts at 0x07112000
0x07012000 ├────────────────────────┤
           │  Allocator-placed WAT  │  uop thread arenas, message queues, GDI
           │  regions               │  caches, ... (the thread cache moved to
           ├────────────────────────┤  0x1A000000); query region-layout.js
           │  Heap (1MB initial)    │  Reusing HeapAlloc/malloc arena
0x03D12000 ├────────────────────────┤
           │  Guest address space   │  PE sections and large image data
           │  (60MB)                │
0x00012000 ├────────────────────────┤  GUEST_BASE
           │  WAT-owned state       │  Window, control, and helper tables
0x00001000 ├────────────────────────┤
           │  Decoder scratch       │  ModRM result area
0x000000F0 ├────────────────────────┤
           │  NULL_SENTINEL (4B)    │  Sink for invalid guest pointers
0x00000000 └────────────────────────┘
```

## Real Windows 98 Memory Map (4 GB virtual)

```
0xFFFFFFFF ┌────────────────────────┐
           │  Kernel / VxD space    │  Ring-0 only, hardware enforced
           │  Page tables, VMM      │  (but Win9x famously had holes)
0xC0000000 ├────────────────────────┤
           │  Shared system DLLs    │  kernel32, user32, gdi32
           │  Memory-mapped files   │  Shared across all processes
0x80000000 ├────────────────────────┤
           │  Per-process user      │  App DLLs, memory maps,
           │  mappings              │  thread stacks, heaps
0x00400000 ├────────────────────────┤  <- typical PE ImageBase
           │  64KB null guard page  │  Unmapped, catches NULL derefs
0x00010000 ├────────────────────────┤
           │  DOS/BIOS legacy area  │
0x00000000 └────────────────────────┘
```

## Address Translation

All guest (x86) memory access goes through `g2w`. It tries three translation
classes in order:

```
1. direct: guest_addr - image_base + GUEST_BASE, when result < 0x08000000
           and outside the oversized-image hole (see below)
2. DIB:    0x50000000..0x53FFFFFF -> 0x1C000000..0x1FFFFFFF
3. sparse: one packed PTE load from GUEST_PAGE_TABLE ($guest_page_translate);
           a missing entry is authoritative (VIRTUAL_MAP_TABLE is allocation
           and VirtualQuery metadata, never consulted to translate)
```

An address that matches none of these returns the `NULL_SENTINEL` sink. The
128 MB limit applies only to the hot direct image-relative translation, not to
the total 512 MB memory or to the DIB/sparse mappings.

Important translation classes are:

| Guest address | WASM address | Purpose |
|---|---|---|
| `image_base` | `0x00012000` | PE image start |
| image-relative direct window | `< 0x08000000` | PE, heap, stack, DLLs, and thunks |
| `0x50000000..0x53FFFFFF` | `0x1C000000..0x1FFFFFFF` | DIB section pixels |
| sparse reservation | `0x08000000..0x1BFFFFFF` allocation | VirtualAlloc backing |
| invalid/uncommitted | `0x000000F0` | zeroed read/write sink |

### Images larger than GUEST_BASE

`GUEST_BASE` holds `SizeOfImage` up to its region size (`RegionMap.SIZE.GUEST_BASE`,
60 MB); the regions the compiler places right after it are emulator tables.
An EXE larger than that (the Neverwinter Nights demo's `nwmain.exe`,
`SizeOfImage` 0x5da2000, is 33.6 MB past it; `node tools/pe-image-extent.js`
lists the corpus) still loads at its preferred `image_base`, but only its head
is direct:

- **head**, RVA `< GUEST_BASE size`: `GUEST_BASE + rva`, as for every image;
- **tail**, the rest up to `SizeOfImage` rounded to a page: one committed
  `VIRTUAL_BACKING` record made by `$pe_image_tail_map` inside `$load_pe`,
  right after the sparse map is reset, with its PTEs published. `g2w` reaches
  it through the page table.

The direct window therefore has a **hole**: linear
`[$g2w_direct_end, $g2w_hole_end)` (GUEST_BASE's end to GUEST_BASE's end plus
the tail size) is the range the tail would have overlaid. The `g2w-fast` macro,
`gl32`/`gs32` and every span check (`$g2w_direct_span`, `$g2w_affine_span`)
treat it as not-direct and go through the PTE; above the hole (guest stack,
thunks, fixed pools) is direct again. For a normal image both globals equal
the `DIRECT_WINDOW` end and nothing changes. Threads, render workers and the
NE loader re-derive the hole from the map record
(`$g2w_direct_end_sync`); snapshots carry the globals.

Rules that follow:

- The stack bound (`load_pe` -9) still applies: the stack, thunks and fixed
  pools share the direct window, so an image must end below the guest stack.
  `-10` means the tail could not be page-backed (pool exhausted).
- The image is not one linear run: guest bytes on either side of RVA
  `GUEST_BASE size` are not adjacent in Wasm memory. Use `g2w` per access or a
  span check; never `g2w(start) + len` across that edge.
- An import directory in the tail is refused (`-5`); static TLS and resources
  read through `g2w`.
- The host stager (`lib/process-boot.js`) writes section bytes past the staging
  prefix at `GUEST_BASE + rva` only for the head; tail bytes are written after
  `load_pe` returns, through the translated tail base.
- The guest heap's low reserve and DLL placement already spill to the sparse
  pool when the image ends past the heap window.
- `lib/mem-utils.js` (`g2w`, `g2wSpan`) applies the same hole from the page
  table, so host readers agree with the module.

`test/test-pe-large-image-backing.js` loads a synthetic image 16 MB past the
region and checks that no emulator byte changes, that every page translates
into image-owned memory, and that interpreted stores split correctly at the
edge.

## What's Private vs What's Not

### Win98: hardware-enforced rings

| Region | Access from user code |
|---|---|
| 0x00000000-0x0000FFFF | Unmapped -- access violation |
| 0x00010000-0x7FFFFFFF | User space -- full read/write/execute |
| 0x80000000-0xBFFFFFFF | Shared DLLs -- readable, mostly not writable |
| 0xC0000000-0xFFFFFFFF | Kernel -- GP fault from ring 3 (in theory; Win9x had known holes) |

### wine-assembly: no privilege rings

**Everything below GUEST_BASE (0x0 - 0x12000)** -- emulator window, control,
timer, and helper state. The guest *can* reach these by forming pointers below
its ImageBase. This is not protected by hardware and is only safe by convention.
The `0x00005200..0x000061FF` range is a 256-entry window-extra table with four
independent LONG slots per HWND. It backs positive `Get/SetWindowLong` indices
without aliasing application `GWL_USERDATA`; WinHelp's toolbar relies on
separate offsets 4, 8, and 12 for width, row, and layout state.

**Guest address space (0x12000 - 0x3C12000)** -- PE sections and large data.
The main stack, heap, thunks, DLLs, and decoded-thread regions occupy the
additional direct-window ranges shown above.

**Above guest space** -- thread cache, main stack, thunk zone, block indexes,
PE staging, DLL metadata, and WAT-private tables. Some are reachable through
image-relative pointers; this emulator does not implement hardware privilege
separation.

**High WAT-private tables near 0x07E00000** -- close to the edge of the direct
window. Guest APIs receive translated wrapper pointers where necessary; these
tables are emulator state rather than general guest allocations.

The software-GDI migration reserves `0x07E1C000..0x07EEBFFF` for 256 region
slots of 208 canonical band rectangles each, followed by four 3.25KB work
buffers at `0x07EEC000..0x07EEF3FF`. The preceding
`0x07E10000..0x07E1BFFF` range stores the DIB arena allocation bitmap and run
lengths. It tracks ownership/reuse only, never write dirtiness. Sized WAT
globals and `test/test-wat-memory-map.js` enforce that these regions do not
overlap other emulator tables.

Explicit HDC clip ownership uses `0x07EF0000..0x07EF07FF`, a 256-entry table
mapping synthetic HDC values to private canonical HRGNs.

TreeView item links/state use `0x07F00000..0x07F003FF`. Their image and
selected-image indexes are kept separately at `0x07F01100..0x07F011FF` as 32
eight-byte records. The adjacent `0x07F01200..0x07F012FF` range is a bounded
32-entry `{hwnd, mirror-state}` table for registered COMCTL32 tabs. Keeping
the paint mirror separate prevents WAT chrome from aliasing the control's
private window state; both tables sit between paint flags and synchronization.

Closed GDI path ownership uses `0x07F0F000..0x07F0FFFF`, a 256-entry table of
`{HDC, HRGN, state, reserved}` records. Each closed path owns a canonical HRGN
copy independently of the selected clip so `SelectClipPath` can apply any RGN
combine mode without transferring or aliasing caller-owned region state.

Per-HDC raster state uses `0x07EF0800..0x07EF0FFF` for 256 `{HDC, ROP2}`
entries. A fixed 80-byte line-descriptor scratch record begins at `0x07EF1000`.
Two adjacent 80-byte blit descriptors occupy `0x07EF1100..0x07EF119F` for
destination/source surface resolution without per-pixel host calls.
Extended per-DC state occupies `0x07EFC800..0x07EFE7FF` as 256 32-byte
records for arc direction, brush origin, mapper flags, and text spacing.
The 48-byte canonical GDI object records in `0x07EF7800..0x07EFA7FF`
also own dynamic font handles and LOGFONT fields. Each dynamic font keeps a
bounded 32-byte face name in a normal guest-heap allocation referenced from
record offset `+28`; record offset `+24` points to an optional installed FNT
strike. Canvas has no font-object allocation or authoritative font table.

The provider-neutral DrawText layout uses `0x07993000..0x079B3FFF` for a
65,540-WCHAR presentation buffer and `0x079B4000..0x079C4FFF` for parallel
mnemonic-prefix flags. Keeping the flags separate preserves the full UTF-16
code unit while `.FON` and scalable providers share prefix removal, tabs,
wrapping, and ellipsis policy.

The Win16/Win9x bitmap-font backend uses `0x07F0A420..0x07F0A46F` for its
file-I/O counter and 80-byte surface descriptor. Its bundled-font VFS paths,
shared install states, and Win9x UI/fixed face names occupy
`0x07F0A490..0x07F0A558`, followed by
`0x07F0A800..0x07F0ABFF` for sixteen 64-byte installed-strike records. The
validated FNT byte payloads themselves are owned allocations in the DIB arena;
the static table stores their WAT backing addresses and parsed metrics.

The scalable-face substitution table occupies `0x07F0B400..0x07F0BBFF`: a flat
blob of NUL-terminated strings, five per record, mapping each Win98 face name
to the regular/bold/italic/bold-italic file real GDI would have opened. It is
constant data, so it needs no size counter or state word. A second table with
the same record format sits at `0x07F0BC00..0x07F0BEFF` for the faces Win98
shipped that we substitute for but deliberately do not advertise, and
`0x07F0BF00` holds the one face name that a name nobody knows falls back to.
Between them they let the text path promise that every face resolves to a file
we ship — and therefore have no host-font path underneath it at all. Everything else the
TrueType layer owns — resident font files, the face table, the glyph cache, and
the raster scratch — is heap-allocated and reached through mutable globals,
because the working set depends entirely on which faces a guest names.

### Comparison

| Concept | Win98 | wine-assembly |
|---|---|---|
| Kernel/user boundary | Ring 0/3 hardware enforcement | None -- convention only |
| NULL dereference | Unmapped page -> access violation | `NULL_SENTINEL` at 0xF0 returns zeros |
| Syscall gate | `INT 2E` / `SYSENTER` | Thunk zone EIP detection |
| Page protection (R/W/X) | Per-page via page tables | SMC detection in `$gs32` only (invalidates code cache) |
| Shared system DLLs | 0x80000000+ memory-mapped | DLLs loaded directly into guest space |
| Per-process isolation | Separate page tables per process | Single flat space, one "process" |
| Stack guard | Guard pages, auto-grow | Fixed 1MB main stack, no guard |
| Heap | Demand-paged, growable | Reusing direct-arena allocator plus sparse VirtualAlloc mappings |

## The Thunk Zone as Syscall Boundary

The thunk zone is the closest analogy to a kernel entry point. When the guest calls a Win32 API:

```
Guest:  CALL [IAT_entry]        ;  IAT points to thunk zone address
        |
        v
EIP lands in thunk zone (0x07112000 - 0x07152000 WASM)
        |
        v
Emulator detects: eip >= thunk_guest_base && eip < thunk_guest_end
        |
        v
$win32_dispatch(thunk_idx)      ;  reads api_id from thunk slot
        |
        v
br_table dispatch -> $handle_CreateWindowExA (or whichever)
        |
        v
WAT handler executes, adjusts ESP, sets EAX return value
        |
        v
Execution resumes at guest return address
```

This is analogous to how `INT 2E` (Win9x) or `SYSENTER` (NT) transitions from user mode to kernel mode. The difference: in Win98 the CPU changes privilege levels. Here the emulator just checks an address range.

## Why It Mostly Works

Win32 executables are well-behaved by convention:

1. They allocate via `HeapAlloc`/`VirtualAlloc` (mapped to our bump allocator), not by computing arbitrary addresses
2. They access DLL functions via IAT indirection (mapped to thunks), not by probing system memory
3. They don't write below their ImageBase
4. Stack access stays within the allocated stack region

A malicious program could deliberately form translated pointers to reachable
emulator state and corrupt it. Normal Win98 applications do not do that, and
Win98 itself relied heavily on similar process conventions.
