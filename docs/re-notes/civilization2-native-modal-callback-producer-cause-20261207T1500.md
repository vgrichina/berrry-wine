# Civilization II MGE: tutorial callback, bitmap producer and suspended consumer

Run `civilization2-native-modal-callback-producer-cause-20261207T1500`,
2026-12-07 UTC. Original executable inspection and authored guest input here
are Windows 98 emulator compatibility engineering. This is an offline
investigation of retained evidence, with authored native contract tests;
no original game, capture, input experiment or new save was admitted.

The remaining blocker is now located at **a suspended guest tutorial consumer**:
the older tutorial's modal pump has called the main window's `WM_CHAR 'b'`
handler, which is still inside the city wait at original EXE VA `0x4d00a1`.
Its pending return chain is `0x4d00b3` → `0x535707` → `0x40a526` →
`0x40ad25` → `0x58cd53` → `0x58b359` → `0x55b5b6` → `0x407a6b` →
`0x565d78` → `0x54bc30`. The native contract fixture passes current published
main. No causal generic emulator defect or production fix is claimed.

The prerequisites are [1456](civilization2-tutorial-modal-render-and-dismiss-cause-20261207T1456.md),
publication `692ba222e`, [1436](civilization2-rome-city-orders-and-turn-20261207T1436.md)
and [1388](civilization2-mge-exact-media-and-current-main-gameplay-20261207T1388.md).
The selected 1456 native tables, stack, trace and disassembly match its retained
artifact manifest. Neither closed original scope nor its endpoints were used.

## The actual callback and its consumer

Older `MSWindowClass` tutorial HWND **65676**, owned by main **65542**,
already existed before First City **65686**. First City's enable/destroy
sequence is established by 1456. The older custom control **65677** uses
guest procedure `0x56a804`, native control class zero, rather than a standard
Button procedure. `GetWindowLongA(hwnd,0)` returns its private state;
state `+4` points to the button object. At release, `0x56aa18` obtains the
object's value through `0x40f420` (`object+4`, **100**) and `0x56aa1c`
calls the thiscall wrapper `0x56b920`. That wrapper invokes
`[object+0x30]` at **`0x56b940`**, pushing one cdecl integer argument and
cleaning it at `0x56b943`. The stored target is **`0x5499f8`**. This path
does not manufacture `WM_COMMAND/IDOK` or destroy the tutorial itself.

The callback uses global current-tutorial pointer `0x62c1ac`. With the retained
object's fields, value 100 becomes index zero, below `+0x30 == 1`; table entry
`+0x2ac == 0` selects case zero. Since `+0x2c == 1`, the path through
`0x549b33` stores **zero** at `+0xd8`. Thus result zero is a valid OK outcome,
not evidence that the callback failed. Choice `+0xdc` remains zero on this
branch. `0x549c12` calls `0x5497fa`, which sets flag **0x400** and calls
`0x565dfb` on `[currentTutorial]+0x48`; the latter clears that receiver's
modal run latch at **+0x8c**. A callback's EAX is not a documented completion
signal here; there is no recorded instruction-entry/return pair proving the
actual callback invocation or return value in 1456.

The retained object identities make the consumer concrete. At batch 3641,
current tutorial is `0x074ff0a4`; its first word is heap object `0x0c2f7cd0`.
HWND 65676's extra offset **12** is that heap object, while offsets 0/4/8
are its embedded receiver **`0x0c2f7d18`** (`heap+0x48`). At 3591 the
receiver's modal latch, `heap+0xd4`, is already **zero**. At 3641 the tutorial
flags are **0x620**, including terminal-request bit 0x400, and result/choice
are zero. The latch was sampled after an earlier OK click, so these values
must not be claimed as a transition caused by the later diagnostic click.

`0x54bc2b` called `0x565ce0` with this embedded receiver. The modal pump
tests receiver `+0x8c`, calls `0x407a60` at `0x565d73`, then returns to
`0x565d78` before its next latch test. The retained stack proves that this
call has not returned: inside it, `0x55b57f` called **PeekMessageA(PM_REMOVE)**,
TranslateMessage and DispatchMessageA; the dispatched record is main HWND
65542, **WM_CHAR 0x102, wParam 98**. The nested city continuation tests city
`+0x15a0/+0x15a4` and global quit, all sampled zero in 1456. Clearing the
outer tutorial's latch cannot unwind that still-active inner city loop.
The tutorial's later return/cleanup path is consequently not reached yet.

This establishes the suspended consumer and its receiver, without asserting
why the guest admitted city founding during that modal pump. Whether owner
enable/focus/input routing or another guest lifecycle decision caused that
reentrancy remains unproved. No forced return, forced callback, guest patch,
alternate UI click or new game route was used to bypass it.

## The actual rendering producer

Original PE imports resolve the indirect calls, including IsIconic,
IsWindowVisible, BeginPaint, EndPaint, StretchBlt, BitBlt and PeekMessageA.
The `MSWindowClass` procedure **`0x58141f`** reads extra offset **12**.
Its message switch maps WM_PAINT to `0x581466`. The non-iconic visible
branch starts BeginPaint at `0x581625`, copies PAINTSTRUCT.rcPaint to a local
rectangle, passes `heap+0x48` and two rectangle pointers to thiscall
**`0x5604a9`**, then ends paint at `0x581682`.

`0x5604a9` requires `heap+0x40` (the source bitmap descriptor), prepares its
destination through `0x560842`, then calls **`0x55c741`**. That helper emits
**BitBlt/SRCCOPY (0x00cc0020)** at **`0x55c7ad`**: source HDC is the source
descriptor's `+4`, destination HDC is the destination descriptor's `+8`, and
the source/destination rectangle coordinates supply the copy dimensions.
The retained source descriptor pointer is **24011476**; its HDC and pixels
were not sampled. This WM_PAINT path copies an already-produced guest bitmap;
it does not itself generate tutorial text. Absence of TextOut in 1456's
bounded trace therefore cannot establish a text-rendering API defect.

1456 traced no BeginPaint for older HWND 65676 during 3391–3521, after that
window already existed. It observed a black canonical body later. Those facts
leave the **earlier bitmap content producer and paint/invalidation lifetime**
unresolved; successful city/control BitBlt calls do not qualify the older
tutorial's bitmap. The retained window is already too late to identify its
initial paint/content-producing call. Repeating the same OK capture would
not fill that gap.

## Authored native contract and evidence limits

The first work product was an offline authored x86 contract fixture, tested
with the relevant published-main implementation. Source pin:
**`87eb1262d794eb3b64feca8a604c5eb4046a5fe9`**; Node **24.22.1**. The scoped
Git loader reads authenticated blobs without a resident source-tree copy or
mutable-source fallback. Descriptor and empty-environment/empty-execArgv
Worker checks pass, as does the loader's focused regression test. All **155**
retained earning compiler-input hashes still match this current-main source
inventory. Foreign working-tree changes are excluded and preserved as a diff.

The authored fixture creates custom class-zero window-table entries with an
owned top-level window and custom child, stores private pointers at extra
offsets 0 and 12, and verifies GWL_USERDATA stays zero. It checks ordered,
balanced down/up delivery, cdecl callback argument **100**, one callback,
zero LRESULT, capture release, stack restoration, nested paint completion and
window lifetime. The nested guest painter performs BeginPaint, BitBlt from
an authored memory bitmap and EndPaint; GetPixel reads canonical COLORREF
**0x00336699**. Only explicit DestroyWindow removes the window and child;
bitmap/DC cleanup succeeds. Both public GetMessageA/DispatchMessageA and the
game's PeekMessageA(PM_REMOVE)/DispatchMessageA producer paths pass with the
exact dequeued tuples and final queue zero. This is an
authored test of emulator components, not execution of the game's callback.
The fixture module SHA-256 is
`9691eb110b370f5b97c44e3910c19aa91714491849f665e2ce155d3a16b59b1c`.

The unchanged 1388 BEST remains recommended: batch **3351**, **5,729,230**
bytes, SHA-256
`cf86d25627a2da25a141f2ffba1adc2d8280da1c81f387407304bd2f7ee4e863`.
Its hash is rechecked offline. This task makes **no fresh restore or +40
claim**. The full 512 MiB/zero-page, 2×4415 globals, all-19 canonical
JSON/blob checks after all serializers and before STEP, followed by exact
+40, belong to the authenticated 1388/1456 retained evidence. Their earning
modules remain `54a1a1a1…` / `9d8b3a94…`; no module or snapshot is reminted.
All 160 media/source/frozen receipts remain untouched; no media is fetched.

No production code changed, so there is no new locked-build or runtime-fix
validation claim. The gameplay goal remains unmet: city order, later year
and healthy new checkpoint are unproved. CPU/FPS are **null**. No heavy
capture, WARP, timed benchmark, box, public deployment or worker spawn was
used. Box ID/state/expiry/create/delete/stop receipt are all **null**.
Native fixtures have finite weighted-slot admission honoring latest Heroes
priority, disk monitoring above 1.5 GB, process-group supervision and joined
EOF/gzip/fsync receipts. Foreign WIP and automatic-review rejected actions
**and parts**, including LF20320 and Disciples1380 closeout, are untouched.

Evidence, executable/trace seals, import mapping, bounded disassembly,
authored fixture and native receipts are in the named run. Git is the source
archive. The per-app entry is
`scratch/perf-suite/civ2_mge/native-modal-callback-producer-cause-20261207T1500.json`;
`result.json` is written last.
