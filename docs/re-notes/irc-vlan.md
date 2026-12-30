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
