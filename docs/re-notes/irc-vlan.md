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

## Fresh remote original startup and registration, 30 December

Owner1063's authorized gameplay offload provided a fresh noEnv, 16 GB box,
`bx_gre6zffr`, named `wine-bench-irc-vlan-202612300652`, with a 30 minute lifetime.
Only selected runtime dependencies, fonts, the passing modules, pinned
Node 24.18.1 and the original IRC files were staged; there was no repository
checkout, clone, compiler or source adoption on the box. All 529 staged files
were authenticated. Tested main was `a78c69a91`, differing only in documents
from the passing merged P0 source `8a9d33711`; the normal module SHA-256 was
`2af1d14d3092ec0869d3c779e0c66a359ddfc7bf1fd318ce8d335090a40c0868`.

Preparatory upload and Node package-metadata failures remain preserved.
The final runtime includes package.json metadata needed to resolve staged
package entry points. An actual native supervisor fixture exited 0 without
leaked children before an original was admitted. Startup 6 GB + 256 MiB reserve,
continuous 6 GB disk guard, 3 GB ongoing RAM floor, seven nonblocking leases and
fixed runtime/cleanup deadlines were retained. No local reserve exception was
applied.

The full API trace first exceeded its unchanged log cap. A later caller also
exposed basic API-name output that needed `--quiet-api`; its host write failure
is retained. A 200 batch observation remained inside the original UPX startup.
With quiet output, all 5,000 deterministic service-clock batches completed but
the program remained in clock calibration. These are failed or incomplete
startup scopes, not proof of an emulator clock defect or a reason to raise
their caps. An incompatible `--real-ticks --frozen` caller was refused before
guest loading; that mistake is retained as well.

The CLI documents wall-clock mode for networked processes. In a separate fresh
supported free-running `--real-ticks` scope, the unchanged original
BewareIRCD 1.6.3 reached its port 6667 listener at batch 627. Diagnostic controller
Quit, process exit 0, actual pipe EOF, gzip completion/fsync and outer exit 0
followed. Controller Quit is distinct from an ordinary daemon Quit.

A fresh three-program caller then launched the original daemon and mIRC 6.03
over the production ProcessHub VLAN. Retained wire data shows Alice's
NICK/USER, the daemon's PING, Alice's PONG, the daemon's 001 welcome and version
1.6.3 identification, and Alice's subsequent USERHOST request/reply. This is
stronger than a TCP handshake: the original server accepted and registered one
original client. It still does not prove a two-client channel exchange.

Alice then stopped at the exact absent `WSAAsyncGetHostByAddr` API, before the
channel/Bob/message assertions. Its retained seven-argument frame supplies an
IPv4 address, destination HWND/message, output buffer and 1024 byte capacity.
The already-implemented synchronous reverse lookup and asynchronous hostname
queue are relevant to the next compatibility fix. No missing API was bypassed
or made to report success. The pair's inherited scope-prose error is retained
with an explicit erratum; it is not used as evidence of new owner approval.

The pair failed, with native exit 1 and no leaked processes; server termination
on cancellation is not ordinary Quit. All supervised identities were absent,
all seven leases were reacquired together, and all 529 staged hashes remained
unchanged. The 342,936 byte evidence archive was retrieved and SHA-256 verified
before the box stopped normally at 07:13:50.819Z. Stop operation
`stop_3b6cb89f66b9ba8d` is completed, nonforced and error-free, with the box
archived. No performance numbers, browser WebRTC result, two-client chat,
ordinary original Quit or public deployment is claimed.

Evidence: `scratch/runs/IRC-remote-admission-20261230/`, including returned raw
logs, wire frames, caller inputs, native receipts and source/module manifests.

### Asynchronous reverse lookup implementation, 30 December

The exact API reached by the original mIRC 6.03 registration now uses the
existing virtual Winsock resolver and asynchronous request pool.
`WSAAsyncGetHostByAddr` is appended to the API table and exported by name and
ordinal 102 through both Winsock DLL paths. Its seven-argument stdcall wrapper
checks startup, address family, length and the full readable address span,
then copies the lookup decision before returning a unique task handle. The
virtual machine's own IPv4 address resolves to its existing `PC` record;
unknown addresses complete with `WSAHOST_NOT_FOUND`. It does not consult host
DNS or claim records outside the existing virtual namespace.

Name and reverse requests share the existing bounded allocation, deferred
message pump, cancellation and final `WSACleanup` retirement. The pump and
callback ownership boundaries are unchanged. Invalid family/address, short
output buffers, cancellation and protected-page failures retain their actual
error behavior; no guest binary or compatibility gate was changed.

The normal locked FULL build passed. Public name, ordinal and dynamically
resolved thunks passed actual x86 calling-convention, copied-input, deferred
completion, buffer-local hostent, errors, mixed-pool exhaustion, foreign-thread
message ownership, cancellation and cleanup tests. Both tail-call and compat
modules also passed the existing synchronous reverse lookup regression.
Evidence: `scratch/runs/IRC-async-reverse-20261230/`, final build and four
`final-*.log` focused runs. This implementation alone does not establish a
two-client original application exchange; that requires a fresh runtime.

### Channel focus recursion isolated, 30 December

A fresh original run on published `b7a835973` and module `df99d1b7` completed
reverse lookup, sent JOIN, received the daemon's JOIN/353/366 responses, and
created the channel window. It then trapped before Bob started. A separate
fresh diagnostic with selected paint/focus APIs showed that paint callbacks
return normally. The loop is instead in MDI focus default processing:
mIRC's child `WM_SETFOCUS` handler selects its edit descendant, then chains to
`DefMDIChildProcA`. Our default reactivated the already active MDI child,
stole focus back from the edit, and repeated the set/kill notifications until
the unchanged invocation guard trapped.

[Microsoft's A/W contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-defmdichildproca)
activates the child on WM_SETFOCUS only when it is not already active. The
minimal correction treats that already-active default message as handled
without another focus transfer. Explicit activation and other MDI messages
retain their existing paths. The ANSI/Wide regression reproduces the lost
focus before the fix, checks preservation after an application-selected
descendant, verifies inactive-child activation, and preserves stdcall cleanup.

Both failed offloaded scopes were closed and their raw evidence returned
with verified hashes before normal archival. No two-client chat or ordinary
application Quit was proved by these failures. Evidence:
`scratch/runs/IRC-pair-after-reverse-20261230/` and
`scratch/runs/IRC-channel-paint-diagnostic-20261230/`; fix validation is in
`scratch/runs/IRC-mdi-focus-fix-20261230/`.

The corrected source passed the normal locked FULL build, the extended
ANSI/Wide MDI default-procedure suite and the MDI child resize regression.
The retained pre-fix failure and post-fix passes establish this focus defect;
they do not substitute for the pending fresh original pair run.

### Two-way original chat and modal close defect, 30 December

On published `4af49ae0a` / module `fa535fe1`, the unchanged original daemon
registered both mIRC 6.03 clients. Each joined `#berrry`, sent a unique message,
and received the peer's message. Both original `/savebuf` files contain the
opposite exact short token. An earlier long-token check failed because mIRC
preserves visual wrapping in its saved text; its raw result remains retained.
The daemon accepted its original OPER/DIE commands and called ExitProcess(0).

Complete closure still failed. Neither main-window WM_CLOSE nor the original
`/exit -n` command produced client process exit within the fixed deadline.
Closing the automatic Channels Folder did not fix that. Personally reviewed
captures show the first folder overlay obscuring the channel and a later
blank desktop after folder closure; these are not proof of correct visible
chat rendering. The raw transcripts prove application-level message delivery.

A fresh shutdown diagnostic found the original clients still parked in the
About DialogBox call after their main window was destroyed and PostQuitMessage
ran. Three snapshots have the same continuation EIP, original DialogBox return
address and About HWND, with no remaining renderer windows. The titlebar helper
could synchronously send close and then force-remove an active guest DialogBox
frame without completing its modal invocation. Active cooperative guest
DialogBox closes now use the same ordinary SC_CLOSE input queue and wake path
as Worker-owned dialogs. The guest pump owns deferred completion and teardown;
unrelated modeless and native paths retain their existing handling.

The queue regression fails before this correction and passes afterward,
checking the exact event, preserved frame, no recursive send or forced
cancel/destruction, wake, Worker behavior and unrelated modeless routing.
Actual nested EndDialog lifecycle and modal input-order controls pass. The
first normal FULL correctly stopped at the changed producer review before
compiling; its failure is retained, and the scoped hash-anchored lifetime
review preserves pending ownership and all existing guards.

Evidence: `scratch/runs/IRC-original-pair-after-focus-20261230/` and
`scratch/runs/IRC-modal-titlebar-fix-20261230/`. A fresh original run is still
required to establish corrected visible rendering and normal client exits.

The reviewed normal locked FULL then passed, with all 495 source boundaries
unchanged. This is a host input-routing change; the `fa535fe1` WebAssembly
module bytes remain unchanged. The pending original test must bind the new
renderer source as well as that module.

### Working original pair, 30 December

**BewareIRCD 1.6.3 for Windows plus two mIRC 6.03 clients passed the fresh
application test** on published `04b523b12513b43dbed66db4fd84a930d31f28cd`.
The normal module is `fa535fe1ee82411acc0591c60b2af33f8aae37906bde493feb8c97d92e08c28f`;
the corrected renderer input file is `16e147c596ee9e4aa3797e4a38ea40cdec62509a27cb72bafb9710a36a977418`.
The retained original executables are unchanged.

The supported original mIRC command line `-s10.0.0.1:6667` selects the local
server at startup. The [publisher's command-line reference](https://www.mirc.com/help/html/command_line.html)
describes this server option. Use separate ordinary INI files with Alice/Bob
names and addresses, and virtual IPs 10.0.0.2/10.0.0.3. The original daemon uses
10.0.0.1 and port 6667, with NTservice, DNS lookup and ident disabled in its
configuration. The network is the production ProcessHub virtual LAN, not host
TCP, an external IRC network, or a browser WebRTC room.

The fresh driver uses supported free-running `--real-ticks`, the pinned Node
24.18.1 runtime and 529 authenticated runtime/original-file entries. About
closes through the actual title-bar input path and its DialogBox return is
explicitly awaited. Any Channels Folder uses its live caption geometry and
must also return before proceeding. The original clients then join `#berrry`
and receive each other's messages:

```
<Alice> A2B_CLI_1234
<Bob> B2A_CLI_5678
```

Both original `/savebuf` files contain the opposite exact token. ROOT viewed
both final captures: each shows the channel, Alice/Bob user list and both
messages, without the prior folder overlay or blank desktop. This proves
visible two-way original application chat, beyond successful socket calls or
server forwarding alone.

The original daemon accepts OPER, grants operator status, processes DIE and
calls ExitProcess(0). Each original client then executes its documented
`/exit -n` command and exits 0. All three awaited controlled reports pass with
actual pipe EOF, gzip completion and fsync, no termination attempts and no
signals. The native supervisor exits 0 with no leaked processes. The final
5,129,467 byte evidence archive was retrieved and SHA-256 verified before box
shutdown. An independent audit of both isolated selected-runtime targets found
all 35 supervised process observations absent across 11 scopes, both sets of
529 staged files unchanged, and all seven leases simultaneously free.

The earlier unsupported/configuration-failed scopes remain failures. In
particular, the bare default-startup Options path did not complete channel
creation and remains unqualified; adding only the saved server preference did
not fix it. The working command-line configuration does not establish that
all mIRC options or startup paths work. No capacity expansion, game binary
patch, public deployment, browser WebRTC acceptance or performance result is
claimed.

Reproduction and raw evidence:
`scratch/runs/IRC-original-pair-after-titlebar-20261230/cli-pair.cjs`, its fresh
launch/grant, `cli-outcome-response.json`, `cli-returned/`, all failed-scope
archives and `both-target-closure-response.json`. Earlier partial chat evidence
is retained separately in `IRC-original-pair-after-focus-20261230`; it does not
inherit this final run's successful ordinary exits.

The owned box `bx_t66aewpj` archived normally at 08:08:51.032Z; stop operation
`stop_2e58d774e7573ae5` is completed, nonforced and error-free. Both returned
transcripts, both personally viewed captures, opposite-destination wire data,
three actual successful controlled joins and the native/archival receipts are
cross-checked in `outcome-verified.json`. The original client exit command is
also described in the [publisher's command reference](https://www.mirc.com/help/html/mirc_commands.html).
