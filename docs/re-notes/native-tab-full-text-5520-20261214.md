# Native caller-provided tab text (5520, 2026-12-14)

This repairs emulated Windows guest TCITEM text/buffer/layout semantics. It does
not capture real-system input. No game, browser, Windows reference or Wine run
was used. The [5480 note](native-tab-image-list-5480-20261214.md) explicitly kept
a 14-character ASCII subset; that was emulator capacity, not a Windows limit.

Microsoft's [TCITEMA](https://learn.microsoft.com/en-us/windows/win32/api/commctrl/ns-commctrl-tcitema)
and [TCITEMW](https://learn.microsoft.com/en-us/windows/win32/api/commctrl/ns-commctrl-tcitemw)
contracts select valid members by mask, accept NUL-terminated caller strings,
and define receiving buffer capacity in TCHARs. INSERT/SET ignore cchTextMax.
No historical Windows 98 geometry or Unicode parity is inferred from those
modern contracts.

Public native tabs now own variable-sized UTF-16 text blocks in the existing
shared guest heap. Records retain guest pointers and full code-unit lengths.
A input/output uses the existing process-ACP helpers; W input/output preserves
UTF-16 units. Allocation/copy precedes mutation, including combined text,
image and LPARAM updates. Failure returns FALSE or -1 without losing old
text or publishing other fields; failed record growth frees staged text.
Only owned text is freed on replacement/deletion/destruction. Image lists
and fonts remain caller owned. No generic allocator or hybrid/DLL/WinHelp
inline mirror ownership was rewritten.

GET writes only requested fields, reserves a terminator within positive caller
capacity, and leaves capacity 0 buffers untouched. ACP output does not split a
DBCS character. Shared measurement, painting, item rectangles and hit testing
use stored UTF-16 text and the selected font, with real image-list dimensions.
WM_SETFONT/GETFONT retain a borrowed font handle. Font changes affect natural
width/row height. Client clipping is ordinary clipping; not all Unicode glyphs
are available in bundled fonts. Unsupported orientations/owner-draw styles and
provider text remain outside this repair. LPSTR_TEXTCALLBACK (-1) and NULL
text with TCIF_TEXT fail rather than being dereferenced or acquiring fabricated
provider text. Use an actual empty string to set empty text.

`test/test-tab-full-text.cjs` uses independently authored PE data, checked
load_pe, public APIs/messages, actual initialized TIDs 1..16 and stack/structure/
buffer guards. The SAME A/W long-caption probes reproduced RED on every TID
before production edits. Coverage includes long ASCII, representable non-ASCII
legacy ACP, independently specified CP950 B2 D3 ↔ U+7D30, non-ASCII UTF-16,
surrogate pairs/isolated units, 33,000-unit W text, capacities 0/1/short outputs,
unrequested writable buffers, source overwrite and caller buffer reuse, text/
image/LPARAM masks, callback refusal, selection identity, keyboard selection,
repeated replacement/deletion/destruction and reads through another WASM
instance sharing memory and bound to the same native TID. Known M glyph pixels beyond character 14 and public
font measurements prove actual long text layout/painting. Empty/one-character
captions independently check image-only width and conditional image/text gaps.

A separate test-only module intercepts only tab text allocation and record
reserve calls. It checks text-allocation failure and reserve failure after a
successful staged text copy, including field/count/selection/heap balance.
No production failure hook was added. Exact own-source reversion and semantic
mutants cover the old cap, borrowed pointer, wrong capacity, missing terminator,
lost old text on failure, ignored SET/GET text masks, replacement leaks and the
zero/one layout boundary. Initial GET-mask survival led to the guarded writable
buffer case; it is retained honestly, not counted as a kill.

Evidence is ignored `scratch/runs/native-tab-full-text-20261214T5520/`, with
baseline/fix/reversion/controls/pins/closure/limits and result.json written last.
The authored scheduled PE verifies both retained encodings and LPARAM after
Sleep; actual CLI save/restore and snapshot roundtrip compare memory and host
state. Existing 5480 all-TID 37-item/image-pixel/multiline/notification/veto/
caller-owned-image-list cases are retained. The 5480 browser-helper /dev/shm
deviation remains recorded in its note; that helper was not invoked here.

Initial fixture failures (an unsupported CP1252 euro mapping assumption and an
incorrect count of non-text window allocations at destruction), an admission
miss with no runtime, an invalid direct cross-TID harness send without a scheduler,
the initial surviving mutant, and the corrected zero/one
layout edit remain in evidence. The first pre-edit build module was not copied
or hashed; exact own-source reversion separately preserves a reproducible RED
module. An intermediate fixed module path was overwritten during refinement;
final build modules and relevant variant modules are retained with recipes.

Final verification/publication details follow when sealed. Physical modules
include shared foreign WIP; no clean published module, original-game progress,
Windows parity, complete font coverage, CI or performance claim is made.

Final authored all-16-TID tests, the retained 5480 37-item/image-pixel suite,
test-only allocation/reserve failures, exact own-source reversion and nine
semantic mutants PASS their respective acceptance/control conditions. Final
CLI save at batch 40, restore comparison at 80 and snapshot roundtrip PASS.
Node 24.18.1 PATH-locked full build and check-load-pe-callers PASS. Eight
focused image-list/control/Win32/codepage/snapshot groups PASS. The extra
`test-dispatch-null-message.js` run passed its 38 public full-module cases,
then failed in its separately extracted `.cjs` fixture because `$nsm_enter`
was not supplied after the independent 5508 change. That extraction was not
edited or rerun and is not reported as passing.

The final physical module and compiler-input facts are retained. The module
contains foreign WIP, and some earlier variants have different foreign loader
bytes; own controls hashes are pinned separately. Existing extracted tab
fixtures that assume inline records are not newly qualified by this task.

Publication boundary: earlier local commits' strict normal pulls were blocked
by incoming changes overwriting foreign/frozen `lib/host-imports.js`. That file
and all callback-review freezes remain untouched. This task attempts the
required immediate strict normal pull/push after its own three-path commit;
its observed outcome is recorded in `publication.json` and `result.json` in
the run. No retry, stash/reset, alternate publication or foreign conflict
resolution is authorized by this repair. No remote Boat box was created;
box ID, state, expiry, creation/deletion times and stop receipt are null.
