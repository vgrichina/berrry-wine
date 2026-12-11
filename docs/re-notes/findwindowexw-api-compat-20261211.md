# FindWindowExW public entrypoint

This is guest USER Unicode/window-search compatibility in the Windows 98
emulator, with authored PE fixtures and no real input or Windows/Wine reference
run. Microsoft's [FindWindowExW contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-findwindowexw)
specifies four arguments, case-insensitive optional class/title filters, class
atoms, direct children, and continuation below a direct child in Z order.
NULL parent selects the desktop. The current Microsoft page lists Windows 2000
as its minimum client; it is not evidence for a historical Win98 numeric
LastError rule or a Win16 Unicode bridge. Neither is added here.

The original canonical module returns NULL from public GetProcAddress for
FindWindowExW. Only FindWindowExA was registered. Append API 5024 and generate
both the dispatch table and name/hash table. The new handler passes all four
arguments to find_window_core with wide=1, stores its HWND in EAX, and consumes
the twenty-byte stdcall frame. FindWindowExA and FindWindowW retain their
argument counts and wide flags. Dispatch conventions are unchanged.

The requested valid mapped-string checks exposed a prerequisite in the existing
wide core. On the unchanged baseline, FindWindowW throws
ESHAREDHEAP_LINEAR_ACCESS for an actual HEAP_SHARED class filter, and returns
NULL for a valid UTF-16 class string crossing two committed guest pages with
nonadjacent backing. Normal-string controls pass. The thin FindWindowExW
wrapper alone reproduces the same shared-heap failure after its ordinary
public search checks pass.

find_window_core now borrows read-only spans for wide string filters using
lstr_len and guest_span_in, calls the existing search body, and releases spans
in reverse order. NULL filters and class atoms are untouched. The old search
body is retained as find_window_search, without changes to its walk, atom
handling, conversion, host reconciliation or lifetime rules. This is input
marshalling, not a second search implementation. ANSI inputs retain their
existing path. No class conversion or general resolver code is changed.

test/test-findwindowexw-api-compat.js runs the full production module with a
loader-resolved USER32 FindWindowExW import and GetProcAddress-resolved thunks.
Its 278 public queries use literal HWND oracles, actual registered wide
classes, Latin-1 non-ASCII UTF-16 filters (CaféPane and Résumé), case changes,
NULL filters, built-in/registered atoms, parent/after validity, direct-child
exclusion, hidden/disabled siblings, owned popups, desktop aliases, reordered
children, retired handles and numeric reuse. Real dialog-resource controls
and rendered controls share the order assertions. Two ProcessDesktop clients
exercise foreign parents and interleaved local/foreign top-level order.

Normal, actual HEAP_SHARED and split-page class/title inputs retain their
bytes. Split points include odd-byte WCHAR boundaries and terminators. Every
call checks exact ESP cleanup, preserved EBX/EBP/ESI/EDI, a guest continuation,
stack guards and released spans. Query checks also preserve USER/renderer
state. Existing FindWindowA/W and FindWindowExA remain controls. The optional
--existing-wide-input=shared and =split modes reproduce the prerequisite
independently through FindWindowW.

An initial added native empty-caption assertion failed because that fixture
had no retained title record. The final fixture explicitly sets a non-ASCII
caption through SetWindowTextW before asserting a title match; no runtime
empty-caption behavior was changed. That failed new assertion is retained in
the evidence, separately from the original entrypoint and mapped-input bugs.

Evidence: scratch/runs/findwindowexw-api-compat-20261211T3352/. It contains the
original public absence, independent existing-W failures, thin-wrapper failure,
passing public regressions, disabled-W-hash-entry and wrong-ANSI-flag controls,
focused window/Unicode/lifetime regressions, Node 24 locked builds, exact Git
patches and module/source identities. This establishes emulator compatibility
for the tested strings; it does not claim complete Unicode case folding or
replace the emulator's existing caption encoding policy.
