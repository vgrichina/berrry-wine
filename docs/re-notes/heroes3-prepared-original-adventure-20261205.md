# Heroes III prepared original startup (2026-12-05)

This is Windows 98 WebAssembly emulator compatibility work. Guest inspection
and input serve only the emulated game. No Wine reference behavior was used.
Evidence: `scratch/runs/heroes3-prepared-original-adventure-20261205T183039/`.
This supplemental note preserves the peer-owned `heroes3-demo.md` WIP.

The original 266 authenticated hosts, Node20, module0408, save044349 and all
24 installed media identities remain exact. All five DLL search directories
were prepared together: two exact existing declarations, three verified
absences, seven separately authenticated DLL pins. The original argv was
restored exactly, including its ordinary save mount; no snapshot was created
or loaded. The original T-797f7d86 perf recipe remains byte-for-byte unchanged.

A source audit found the original ChildObservation also reads the kernel boot
ID, runner and observer bytes; COM startup hashes its original source closure.
Those source reads use authenticated in-memory originals. The boot ID is an
explicitly fresh context observation with its own digest, never a fabricated
historical identity or an unrestricted metadata exception. Fresh context is
counted separately from original hosts. stat/lstat now expose declared metadata
only. The shared-heap `/proc/self/stat` alias resolves only to the current
process's exact numeric path; foreign process reads remain refused.

Before reserving emulator slots, fresh original startup completed its private
desktop authority/client handshake, consumed the fresh boot ID and original
source data, then reached the intentional WebAssembly.Memory fence. No guest
memory, compilation or PE execution occurred in this probe. A persistent
controller independently proved two harmless round trips before admission
and again before game allocation.

The sole game attempt acquired slots1+2 within the 180-second admission bound,
under native supervision with 600-second runtime, 780-second admission/runtime
and bounded cleanup. It reached PE loading, three successful middleware
DllMain returns and one actual ping ACK at batch0. The first step failed:

```
UNPREPARED_TEMP_DIRECTORY
NamedEventAuthority (original lib/named-event-authority.js:146)
cliEventEndpoint (original lib/thread-manager.js:53)
ThreadManager.openEvent -> original test/run.js:5366
```

The maintained entry only allowed the desktop temporary directory and Workers;
the original game's ordinary OpenEvent also needs a private named-event
authority. This is a concrete bridge defect. The entry now supports that
authenticated original authority and its matching clients at a separate fresh
private socket, with exact roles, buffer sizes and options checked. Inherited
event endpoints are cleared and cleanup touches only owned socket paths.
Native fixtures prove create/set/acquire/reset-state consequence and cleanup,
and reject stale tokens, repeated authorities and unexpected Worker options.

The game scope closed and was not retried after this repair. No completed step,
save consumption, menu, adventure map, useful action or visible consequence
was obtained. The named-event repair is fixture-tested preparation only;
later full original runtime and gameplay remain unqualified. The precise
next requirement is a separately authorized fresh original attempt using the
repaired maintained entry. All prior rejected scopes remain untouched and
the earlier1740 outcome remains UNKNOWN. CPU measurements are null.

No benchmark boxes were created: box id/state/expiry/stop receipt are null.
The native receipt establishes exit and no leaked processes; the runtime
receipt establishes both output EOFs and completed writer. Original pins,
recipe and peer note were verified after closure, all recorded run PIDs are
absent, and slots were released. Publication and final focused/build receipts
are retained in the evidence directory.
