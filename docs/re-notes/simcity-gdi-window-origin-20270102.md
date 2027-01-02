# SimCity geometry callers: narrow candidate withdrawn

The strict busy-city window remains **unresolved**. One fresh affected original
reached accepted ACK8032; ctl-193 step1 exceeded the unchanged 30,000ms total ACK
deadline at `2027-01-02T16:12:53.578Z`. Completion is UNKNOWN. No retry, late ACK,
closed endpoint, second original, replay or post-window snapshot was used.
The candidate and its new regression test were retained as patches and removed
normally from the shared tree. A normal absolute-Node24 locked FULL rebuilt the
authenticated baseline before publication. This is diagnostic compatibility work,
not a CPU/FPS claim. Effects-device/Windows8317 remains separate.

Evidence: `scratch/runs/P2-simcity-gdi-caller-20270102T1558/`, especially
`geometry-attribution.json`, `run-audit.json`, `batch-attribution.json`,
`withdrawal.json`, `restored-source-pins.json` and `result.json`.

## Native caller evidence

Actual current-Wasm/public-GDI fixtures preceded source changes. The observer
adds no guest/export calls or writes to guest memory. Baseline observer off/on
results matched all 512MiB memory and all 6,312 mutable globals after 104 public
x86 API calls. The actual original then recorded native Wasm stacks plus HWND,
RECT pointer, authoritative host rectangle and returned RECT, with per-host stream
identities and fsynced rows. `lastObservedMark` is a boundary label, not an exact
in-flight game batch.

All 1,008 observed original calls returned successfully. Every observed import
argument pair was HWND65537 / RECT128878416; every resulting rectangle was
`[0,0,800,539]`. The host published client rectangle was x4/y42/w792/h493.
Compiler identities were mapped from the tested candidate artifact, not inferred
from the import name:

| Native stack prefix, caller first | Calls |
| --- | ---: |
| dimensions16547 → ensure16548 → window_dc_bind16550 | 11 |
| dimensions16547 → ensure16548 → surface_descriptor16576 | 289 |
| screen_x15366 → client_screen_x15368 → recursive screen_x15366 | 170 |
| screen_y15367 → client_screen_y15369 → recursive screen_y15367 | 170 |
| screen_x/y directly beneath descriptor | 340 |
| screen_x/y → client_screen_x/y → protected_impl2480/2481 | 28 |

The 340 direct descriptor-origin calls comprise FillRect36, RectVisible clip-map
x142/y140, and BitBlt22. Descriptor sizing also appears beneath text drawing and
native fills. Recursive origin frames match the source's child-parent walk;
the top-level HWND argument alone does not identify which bound child DC requested
that origin. The exact initiating HDC/child HWND was not separately observed.
`geometry-attribution.json` retains complete frames and exact function indexes,
including Win16 dispatch and native `run` ancestry. This establishes concrete
producers and arguments without asserting an unseen internal menu producer.

## Candidate and focused checks

The candidate changed only `gdi_surface_descriptor` in `src/10f-gdi-dc.wat`:
when the bound HWND equals the backing surface owner, whole-window origins cancel
to zero and client origins use the current nonclient offsets. Authoritative host
size lookup in ensure remained. Child/MDI paths, GL synchronization, repaint and
persistent geometry state were unchanged. It introduced no geometry cache.

On actual public-GDI native fixtures, 24 retained top-level DC pixel operations
fell from240 to48 rectangle queries for both client/whole-window bindings;
child DCs remained240 and bitmap DCs0. The baseline negative test failed the
intended48-query assertion. The new `.js` test was discovered in the unit tier.
Candidate tail and compat passed135 public calls, authoritative host40x31 over
CONTROL_GEOM40x30, resize/destruction and same-HDC host-import reentry. Existing
window-surface, MDI child-resize and GL/GDI composite-order regressions passed.
Two normal locked Node24 FULL builds passed before the original.

The new test also passed full512MiB/all6312-or6314 mutable-global Wasm codec
continuation, restore and manual authored-exception rollback. This does **not**
prove a failing full-registry host snapshot transaction. Initial wrong snapshot
codec argument and an MDI compile racing the author's whitespace edit were
retained, corrected and rerun successfully before allocation. An initial misplaced
source edit was caught and corrected before native compile/FULL.

The affected original still encountered recursive child-origin paths that the
candidate deliberately left intact. Its failure does not validate this candidate
as the repair. `candidate-owned.patch`, `candidate-new-test.patch` and all three
tested modules are retained; runtime source and test are withdrawn.

## One affected original and deadline scope

Actual admission was16:08:17Z with4,524,023,808 available RAM bytes and
7,767,625,728 disk bytes, nonblocking heavy/slot2 locks, real TTY and absolute
Node24/native-zstd controls. Runtime15min, cleanup5min and task45min stayed fixed.
The maintained fresh1530 caller/observer was reused with presteps≤100,
record steps exactly1, window8000..8050, four scanners and ACK30s. All full-memory,
mutable-global, crossing, END/hash and presentation requirements stayed strict.
The fresh route used the correct VFS city path from launch, so historical batch
numbers are not an exact A/B workload comparison.

Ordinary supported import/export preserved the genuine27,248B city SHA256
`3f44904652e38455df77d29543c7dc2c4baf144ab7e42dcded2e20cfd3ad02fd`.
The selected `03-pre-window-city.png` at7207 was personally reviewed: developed
city, August1906, funds16063, coal/CRI. Earlier filenames overstate their content:
`01-title.png` is teal startup; `02-loaded-city.png` is the title splash.
All43 nonmusic assets and MusicNo were reverified after closure.

Independent progress retained24,574 durable samples through sequence127518.
Two lost events30251..30252 and five unavailable samples are explicit; the
failed-batch observed interval has no missing sequence. MARK8032 exists;
MARK8033 never completed. Through termination that interval has1,996 searches,
1,952 beneath the still-incomplete `run`:969 around rectangle crossings,
982 service-flush searches and one run-entry search. These are an incomplete
interval census, not the prior baseline's complete MARK8013..8014 count2,181.
The current complete MARK8013..8014 has197 searches and is a different guest-work
interval. Prior menu candidates remain withdrawn; no new menu attribution follows.

At deadline minus3ms, sample sequence124918 is a service-flush scan wait nested
inside a rectangle import/native run. At plus8ms, sequence124928 is the enclosing
rectangle import's scan wait. The11ms bracket changes stage: exact-instant
substage remains UNKNOWN. Actual scanner threads3/4/5/6 have lane and online
identities spanning all8192 64KiB chunks; normal exit/join proof is absent.

The persisted WARP is only a structurally inspected truncated prefix, with no
END or persisted MARK, not a complete replayable window. Normal guest Quit,
finish, final presentation, full END/hash and strict replay are unproved.
The failed queue closed via TERM then KILL after3s; CLI null/SIGKILL, supervisor1,
no leak. All four launch/native PIDs disappeared; stdout/stderr EOF, gzip finish
and fsync receipts and free heavy/slot2 locks were verified. Sampled resource
minima remained3,338,358,784 RAM /7,632,670,720 disk bytes. No box was created;
box ID/state/expiry/create/stop receipt are null.

## Source disposition and recovery

Source freeze was respected until actual Claw closure/release. Baseline168
compiler inputs and472a/aa89 modules were authenticated, not assumed from HEAD.
Original source was HEAD`06657a26b` plus the one owned WAT patch; tested tail was
`416dd54d1dfa0e181c4ca3fff4dcc3b20585c18f192aa1d2580c11b84e173a3f`.
After withdrawal, normal locked FULL regenerated tail
`472a52633ee24583676bb2dbb5be0b1dbd1d31b48e9f247a12ab31e671a588bf`
and compat`aa89f56e497de76d414d939f3f7042b0c067e108124b9f3f6d19f202a155d520`,
with all168 inputs equal to Git and no runtime source delta. Foreign staged
`simcity-observer-cutoff-gameplay-20270101.md` stage and bytes were preserved.

Git is the source archive. Recover baseline source at06657a26b, authenticate
`module-source-pins.json`, then apply the two retained own patches only in a
newly authorized shared-tree task; run the regression with absolute Node24 and
normal locked FULL. The retained candidate modules and exact hashes remove any
need to overwrite the restored shared build merely to inspect this failed run.
No continuation snapshot exists; no successful recording or repair is claimed.
