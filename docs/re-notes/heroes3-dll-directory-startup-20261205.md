# Heroes III authenticated DLL-directory startup (2026-12-05)

Windows 98 emulator compatibility preparation only. This supplements the
peer-owned `heroes3-demo.md` without editing its existing WIP. Evidence:
`scratch/runs/heroes3-dll-directory-startup-20261205T181957/`.

The maintained bridge now supports explicit exact existing-directory entries
and separately authenticated DLL contents. All five original search locations
were checked together: the EXE directory and test/binaries/dlls exist; EXE/dlls
and both case-distinct Shared_DLLs siblings are verified absent. The existing
shared directory has comctl32.dll, msvcrt.dll, oleaut32.dll and SOURCES.md.
Its three DLL hashes match the inventory in SOURCES.md. All seven enumerated
DLL files across the two directories have fresh size/SHA-256 pins, including
UNINST.DLL; the original24 media pins are unchanged. Metadata declarations
include every actual entry and do not authorize arbitrary content reads.

One fresh attempt acquired slots1+2 immediately under finite180s admission,
600s native and780s admission+runtime limits. The persistent controller had two
inert bidirectional proofs, but actual guest startup produced **zero ACKs**.
The new strict unpinned-read guard rejected the original ChildObservation's
`/proc/1490559/stat` read at test/run.js:3232. This was an introduced bridge
restriction, not evidence of a guest emulator defect or a missing DLL. The
attempt closed before PE initialization/guest allocation; no directory-search
continuation, save consumption, menu, map, useful action or consequence was
observed in that scope. No stale endpoint was contacted and no game retry ran.

The bridge now permits only its own exact kernel stat path as live lifecycle
metadata. A focused native fixture confirms self-start identity reads succeed
and foreign process metadata still fails closed. The final36 fixtures pass
with the original desktop source closure; the locked build passes. Full
original startup and later DLL consumption remain unqualified after this
repair. The next actionable step is a separately authorized fresh original
attempt using these declarations and the corrected self-observation guard.

The266 original hosts, Node20, module0408, save044349 and all24 installed media
were recovered and authenticated. Original recipe fields and pins are preserved;
the supplemental perf endpoint is preparation only, CPU_NULL. Earlier1740
remains UNKNOWN. All historical rejected scopes and peer demo WIP are preserved.
No boxes were created (id/state/expiry/stop receipt null). Native supervision
observed actual close and both output EOFs, the writer completed, temporary
socket root was removed, recorded PIDs are absent and both slots were released.
