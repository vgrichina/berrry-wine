# IRC client/server compatibility

Owner request, 2026-12-30: find an original Windows IRC server/client pair
that exchanges messages inside the emulator's virtual LAN, trying mIRC first.
Public Internet IRC is a separate capability: `vsock_connect` admits room
addresses and rejects external destinations with WSAENETUNREACH. No gateway
or public deployment was added.

## First candidates and startup finding

Run: `scratch/runs/owner1083-1085-irc-vlan-20261230/`.

- [Beware IRCd 1.6.3](https://www.bircd.org/ircd/download.html), original
  Win32 ZIP, 188,533 bytes, SHA-256
  `e5ae7a8dae63358392394abc02aa60e5ddc79342797bf334fe7e6076fbba4552`.
  The publisher's [requirements](https://www.bircd.org/ircd/required.html)
  list Windows 95. Use the daemon, not the separate IRC services package.
  Its documented INI switches disable DNS and ident lookups for this isolated
  room; the test config uses `irc.vlan.test` and client port 6667.
- mIRC 6.35, original executable extracted without running installers from
  the historical TG007 archive. The archive has an outer NSIS container and
  a nested installer; exact outer, inner and executable hashes are retained
  in `acquisition.json`. The bundled readme identifies version 6.35.
  The current publisher's old-version link returned HTML, which was retained
  as failed acquisition evidence and never executed. No music was acquired.

On source `a6db8532794921b701d059e4b9aa738f0bb44082` with the December 30
P0 module, the original UPX-packed daemon exited normally at batch 337
without listening. The complete fresh API trace establishes the immediate
boundary: `GetProcAddress("GetSystemTimeAdjustment")` returned zero and the
loader immediately called `ExitProcess(0)`. This is a startup compatibility
failure, not evidence that the VLAN TCP implementation failed.

## Clock query implementation

`GetSystemTimeAdjustment` now reports the emulator's existing unslewed,
millisecond-resolution virtual calendar: adjustment and increment 10,000
100-nanosecond units, adjustment-disabled TRUE. The query does not read or
change the host's clock. All three outputs are required; NULL fails with
ERROR_INVALID_PARAMETER before any output is written. Successful queries
preserve last error. Guest DWORD stores handle sparse page boundaries.
The API is appended to the stable API table and exported by the generated
KERNEL32 image.

Contract: [Microsoft GetSystemTimeAdjustment](https://learn.microsoft.com/en-us/windows/win32/api/sysinfoapi/nf-sysinfoapi-getsystemtimeadjustment).
No programmable clock-slew setter is claimed.

Focused regression: `node test/test-system-time-adjustment.js` exercises
actual WAT outputs, sparse DWORD crossings, canaries, NULL failures without
partial publication, last error, stdcall cleanup and overlapping outputs.
The normal unit-tier collector discovers the test.

An IRC chat is **not yet qualified**. Required follow-up: fresh original
daemon startup, two original clients on distinct room IPs, channel join,
bidirectional unique message receipt, and bounded normal cleanup. A listener,
source compatibility, or a successful clock API test alone is insufficient.

## mIRC icon capacity

The clock fix is published in `3f4fca6e9`. A fresh daemon trace confirms that
the loader resolves that export and next stops at missing `EnumCalendarInfoA`.

mIRC 6.35's first complete startup trace separately shows 32 distinct resource
icon handles, followed by 19 fallback loads. The 32-slot resource icon table
was exhausted; the tree control's subsequent 16x16 `CopyImage` failed on an
opaque fallback, and mIRC destroyed its main window and exited. This was
ordinary UI initialization, after its executable read, not an integrity-check
bypass.

The bounded table now holds 256 eight-byte records (2 KiB). The standard region
mirror is regenerated; existing handle encoding and ownership stay intact.
`test/test-icon-resource-capacity.js` covers 96 distinct module/resource keys,
private-copy destruction without losing the shared resource, full-table refusal,
duplicate lookup while full, and guard bytes beyond the table. The existing
`test/test-cursor-icon-indirect.js` also passes all 29 image/lifetime checks.

The normal locked FULL build passes. A fresh original mIRC run then reaches
batch 10,001 with its main window, status pane, toolbar/tree icons and normal
30-day evaluation dialog rendered (`mirc-after-icons.png`). The diagnostic
controller quits and joins with complete output; this is startup evidence,
not an IRC connection or an ordinary application Quit qualification.

## Gregorian calendar enumeration

Both published daemon versions (1.6.3 and 0.7.08) require
`EnumCalendarInfoA` during their original loader import resolution. The API
now enumerates the one installed en-US Gregorian calendar, using the existing
date/day/month strings and the existing `system_string_enum_a` SYS1 callback
frame. That frame owns and frees the callback string; callback producer code
and the 495-boundary ownership census are unchanged. General retained-context
ownership remains pending, as before.

Supported locale aliases match `IsValidLocale`: en-US, user default and system
default. Calendar 1 and ENUM_ALL_CALENDARS select the installed Gregorian
calendar. Unsupported locales/calendars, NULL callbacks and invalid CALTYPE
flags fail explicitly; CAL_RETURN_NUMBER is not an LPSTR enumeration mode.
The focused `test/test-enum-calendar-info.js` executes real x86 callbacks,
checks representative calendar fields, FALSE stopping, error paths and the
complete callback/API stack cleanup. The literals need 64 additional bytes
in the existing string-pool region; no compiler or resource gate is bypassed.

Contract: [Microsoft EnumCalendarInfoA](https://learn.microsoft.com/en-us/windows/win32/api/winnls/nf-winnls-enumcalendarinfoa).

## Daemon GUI candidate and guest keyboard layout

After the calendar fix, 1.6.3's original loader next requires
`StartServiceCtrlDispatcherA`. The publisher's older 0.7.08 package also
contains `bircdgui.exe`, which avoids that service-manager import. Its next
missing export was `ActivateKeyboardLayout`.

The latter now selects the sole installed US guest layout consistently with
LoadKeyboardLayoutA/GetKeyboardLayout: HKL_NEXT, HKL_PREV and the installed
handle return the previous US handle. Reorder and process-selection flags
preserve that one-item installation; other activation modes and unloaded
handles fail explicitly. This implements the guest Windows API and never
reads or changes the real user's input layout. `test/test-activate-keyboard-layout.js`
checks selection, errors, last error, unchanged layout and stdcall cleanup;
the normal FULL build passes.

Contract: [Microsoft ActivateKeyboardLayout](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-activatekeyboardlayout).

## Original mIRC 6.03 and first VLAN registration

After the ordinary Continue action, mIRC 6.35 reaches a separate nested
RichEdit/focus/paint invocation-depth failure. The 63-frame guard stays
unchanged; no binary or callback-ownership bypass was made. Its startup
screenshot is not a working-client claim.

The next original client is mIRC 6.03 from the historical
[TG007 archive](https://www.tg007.net/cms/uploads/files/mircversions/mirc603.exe).
The 1,216,000-byte installer SHA-256 is
`3305aeb11cda26a1789da6db72dc3a0500bab01ec3fe08d7dc2ade73138f4067`.
Its own installer ran through Welcome, license acceptance, the default folder,
Install and Finish inside the emulator. The complete original installation
exited normally with joined controller/native output in `mirc603-install-auto`.
The installed 1,790,464-byte mIRC executable SHA-256 is
`22bdb2606020b82349a629248b599b64235c91e8b450e355a245ef09ece57e1d`.
No custom installer payload was decrypted or rewritten.

The server candidate is the publisher's original
[Beware IRCd 0.7.08](https://www.bircd.org/ircd/bewareircd_old.zip),
265,242 bytes, archive SHA-256
`cce157880a7db0f3ac82da709b37484d6bf9ae5e1f329ec476c041a8597d1e91`.
Use `bircd.exe` for the daemon; `bircdgui.exe` is its separate control panel.

The fresh `vlan-chat603-default-clock` scope connects original mIRC 6.03
(10.0.0.2) to that daemon (10.0.0.1:6667) through the production ProcessHub
virtual-LAN transport. Original socket calls and retained VLAN frames prove
the TCP handshake and the client's actual `NICK Alice` and `USER` lines.
No server welcome or chat message was received. The timeout aborts and joins
the scope; this failed run is retained unchanged. Browser WebRTC is untested.

The client commands were delivered as guest WM_CHAR and Enter messages to
its actual standard Edit HWND, after normal About-dialog dismissal. Generic
renderer keypress routing had left the edit empty in an earlier preserved
failed scope. This is Win32 emulator input, not host keyboard capture, and
does not yet qualify browser input routing.

The full daemon startup trace establishes 335 window creation attempts and
only 256 allocated. The hidden XSocketWindowClass pool exhausts the emulator
window table, and the listener later calls WSAAsyncSelect with HWND zero.
It never accepts the incoming connection.

Static inspection then corrected the proposed configuration workaround.
The publisher's current INI documents MaxClients, but the original 0.7.08
option table contains no such setting. Its initialization at 0x0044f32f
unconditionally constructs 33 sockets, then another fixed 33-by-9 pool at
0x0044f3b1: 330 hidden socket windows before the listener. Those are guest
code addresses in this exact original version, not emulator region bases.
An analysis-only copy was decompressed with the official UPX 5.3.1 release
solely to inspect the compatibility prerequisite; it was never executed.
The packed original remains unchanged. Exact hashes and disassembly are in
`legacy-pool-correction.json` and `bircd0708-fixed-pool-{a,b}.txt`.

The two prepared MaxClients=16 scopes were refused during finite startup
disk admission and allocated no runtime. Their proposed setting would not
change this legacy fixed pool; both callers are obsolete and must not run.
The next server needs a supported original configuration or another original
Win32 daemon. Actual welcome, two joins, bidirectional peer transcripts and
normal application shutdown remain required.

## Window storage limit and restored experiment

A complete bounded-window capacity increase was attempted in the two owned
source files: window records, all identified parallel per-slot regions, bitmaps
and retirement generations together. The standard region compiler refused
both 512 and 384 entries: the enlarged fixed canonical update-rectangle
storage leaves TEXT_DX_SCRATCH without space before the pinned THREAD_RPC
region in the existing fixed 512 MB map. Memory limits and allocator guards
were not changed. The attempted patch is retained in
`window-capacity-layout-refused.patch`; this is not a committed implementation.

Both source files were immediately restored byte-exact to published main.
The generated region mirror never changed.
`source-after-capacity-restore.json` rehashes all 167 actual compiler inputs
and finds zero mismatches against the last passing FULL build. No new FULL
or original run is claimed for the refused experiment. A true larger-window
implementation needs a separate storage design; simply raising MAX_WINDOWS
is insufficient.

Alternative screening has not yet produced a runnable replacement daemon.
The author's [IRCDSS page](https://www.colinjs.com/software.htm) targets
Windows 7 or later, so that package was not downloaded for this Win98 test.
The historical DALnet WinIRCd download endpoint timed out. The developer's
[old UnrealIRCd SourceForge directories](https://sourceforge.net/projects/unrealircd/files/)
currently establish source archives, not an acquired Windows executable.
These discovery results do not qualify another server or an IRC pair.

## Newer daemon: explicit unsupported import entries

The original 1.6.3 PE imports eight absent service functions, eleven absent
automation functions and WSAIoctl. Its upstream ordinary NTservice=0 branch
avoids the service dispatcher; however, the packed loader resolves every
linked import before entering that branch. The exact static list is retained
in `bircd163-imports.txt`; the analysis-only unpacked copy is not a runtime
substitute for the original packed executable.

Those twenty names now have append-only API identities and their x86 stdcall
argument footprints. Each explicitly dispatches to the existing named
unimplemented-API failure path. This adds import resolution, **not service,
automation conversion or WSAIoctl support**. Any actual call still stops;
there are no invented handles, outputs, success results or normal returns.
The SDK's by-value DATE and CY occupy two x86 argument cells each.

`test/test-optional-import-fail-fast.js` checks all twenty through actual
LoadLibraryA/GetProcAddress thunks, distinct generated API identities,
argument-byte metadata and actual failing dispatch, with unchanged outputs,
parent ESP, EAX and last error. Unknown names retain the existing unresolved
sentinel. The first test incorrectly expected -1 instead of the existing
0xffff sentinel; that oracle was corrected and the failed log retained.

The first normal FULL refused a duplicated failure body. The final handler
reuses the existing fallback body instead; the duplicate gate is unchanged.
The focused suite and normal Node24 locked FULL pass, including the new
dispatch-table page crossing at API 5120. Evidence logs:
`optional-import-focused-4.log` and `optional-import-2-full-build.log`.
No fresh original-daemon runtime or IRC chat is claimed by these tests.
