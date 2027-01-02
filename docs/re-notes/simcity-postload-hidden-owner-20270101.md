# SimCity post-Load hidden focus investigation, 2027-01-01

Run: `scratch/runs/P1-simcity-postload-hidden-owner-20270101T2330/`.
This is emulated Windows compatibility and input engineering. Game disassembly
is used only to identify the guest API calls the emulator must support. No Wine
reference run was used.

## Retained predecessor and exact refusal

The interrupted `P1-simcity-observer-cutoff-gameplay-20270101T2240` author's
draft is not adopted or published by this task. Root retained its complete
251-file, 6,950,003-byte runtime custody and final 608 pins/60 absent remote
PIDs/all seven free locks. Original 18806 was author-cancelled (143/SIGTERM),
not normally exited: Root DELETE count was zero, kernel sender remains unknown,
and neither Quit nor finish occurred.

The full retained startup trace (3,843 words/388 decoded records), ordinary
POWER.CTY Load trace (1,109 words/97 records), all six hidden-owner observations,
and all sixteen review inspectors were read and pinned in
`retained-analysis.json`, with complete decoded traces alongside it. The startup
installer and trace cutoff correction worked. The Load read 27,248 bytes and
closed the file. This establishes that the ordinary Load path was taken; it
does not establish a rendered or playable city.

Across all six post-Load observations, focus was 65550 (generation 14), whose
parent 65549 (generation 13) was a hidden child of main 65537. Parent 65549 had
style `0x44000000`, owner zero and control ID 3235. Focus 65550 was control 1904,
class 1, style `0x5003000b`. Main remained visible and foreground. The actual
Load dialog 65580 (generation 44, owned by title 65576) was retired and the
modal HWND was zero. The hidden toolbar parent existed before Load.

This is a live hidden ancestor, not a stale/reused HWND, a popup-owner mix-up,
or a surviving Load modal. Inspector 0010 is still the Load dialog; inspectors
0011–0016 are the post-Load state. The fresh controls use 0016.

## Guest caller evidence and correction

SCW segment 45, offsets `1318..133a`, checks the toolbar stored at DGROUP
`0x1836`, obtains child `0x770` (1904) with GetDlgItem, and calls RMTOOLS ordinal
122 (`RMSETTOOLBOXFOCUS`). RMTOOLS segment 25, offsets `1b60..1bf1`, checks that
child and calls USER ordinal 22 (SetFocus) at `1bd7`, returning at `1bdc`.
The actual Load trace twice contains GetDlgItem(toolbar,1904) followed by
USER22 with narrow HWND `0x15f`, then focus messages. Thus the guest explicitly
selects the hidden toolbar's child. A destruction fallback bug is not evidenced.

No production focus or visibility implementation change is justified by that
evidence. Hidden and stale input rejection remains intact. The corrected caller
adds a synchronous read-only boundary probe to the existing ordinary Load
collector. At complete selected USER22/41/42/47/49/53/91/110 trace frames it
records actual window generations/styles/parent/owner/control IDs, focus/main/
modal HWNDs, registers and bounded SCW DGROUP words. It never writes guest
memory or authorizes review/input. It permits at most 256 records within the
unchanged eight-second/120,000-word trace; errors and overflow fail closed.
There are still six hidden observations, five scheduled-work waits, and the
unchanged qualification deadline. No additional unchanged retry is introduced.

The actual produced collector passed seven controls: visible positive, hidden
(including stale-generation rejection by the unchanged input gate), missing
getter, out-of-bounds DGROUP, retired window, changing generation, and failed
guest. Negative probe failures are retained and rejected by the trace checker;
guest-byte hashes are unchanged. The actual Load handler's ten existing
controls and fresh binding/context controls passed with separately awaited
Node 24 child exit/close, EOF and fsync receipts. Unchanged test inventories and
immutable fixtures were reused, rather than rerun or copied. Local preparation
caught and corrected an old guard-context path and stale historical receipt
pins; those failures/corrections are retained. The first local stage wrapper
invocation also rejected non-TTY stdin before any API or remote allocation;
its receipt is retained separately from the corrected invocation.

## Fresh authorized observation

Root granted one fresh original on existing host `bx_n6z9m3hv`, boot
`0ebb57f9-8ebf-48b8-8481-8a32d4810915`, namespace `/home/user/sc-hidden-2330`.
The host remains Root-owned, expires `2027-01-02T01:40:47.990Z`, and was neither
created nor stopped by this author (author stop receipt: null). Current P0
`P0-after-apps-upstream-20270101T1905` FULL53/focused9 and its unchanged runtime
were authenticated: tail module
`85a7f90ed9a6860cf00eaf607431248415f05674bee1f16aebdb29e9b22e36bd`.
Source HEAD was `d2dda8552a3badaf5ae2870955cd0524cdb0fd70`; 169 compiler,
196 canonical and 2,602 extended files were checked. No maintained code changed.

Actual file stage 34270 exited 0/null. The author verified Root's complete RAW
postflight, 357 manifest files, 364 stage/proof rows plus two historical import
rows, recorded PID absence and all seven free locks. Historical native 23572
was explicitly an import, not fresh native qualification. Distinct actual
original and all four entry grants were checked by the complete caller:
six capture controls and fourteen runtime-launch controls, followed by five
initial resource samples and final admission samples. The original was 35668;
Boot 35744 and the prearmed caller completed normally with EOF/fsync receipts.
Root independently verified file readiness before the first Boot.

The author personally inspected full desktop, title, Load dialog, exact
`C:\POWER.CTY` filename and post-Load images. Ordinary title Load, text and Load
button inputs completed. The fresh Load trace has 2,783 words/244 decoded
records and **156 valid read-only boundary observations**, with no probe error,
overflow, partial frame or trace-restoration failure. `fresh-boundary-analysis.json`
retains all eight changes of observed state; `fresh-load-decoded.json` retains
the complete decoded trace. In particular:

- Load/title children retire from 40 to 32 to 28 census rows. No surviving
  Load modal is observed.
- DGROUP `0x1024` and `0x0fe8` both change from zero to one by sequence 2133,
  consistent with the successful loader tail at SCW20:`0716/0719`.
- The title handle at `0x1842` becomes zero by sequence 3808.
- RMTOOLS25:`1bdc` SetFocus selects child 65550 by sequence 4539, while its
  live parent 65549 remains hidden. The same selection occurs again later.
- `0x1024` becomes zero again by sequence 5684, consistent with SCW8:`1a0f`
  entering its update cycle; `0x0fe8` remains one. This is progress past the
  loader, not proof that the city map rendered.
- The selected numeric trace contains no USER41 CreateWindow or USER42
  ShowWindow entry during this Load window. None of the observed boundaries
  shows a visibility change of ancestor 65549. This does not claim that every
  possible visibility-changing API was traced.

The full post-Load image is still an entirely gray SimCity client. Exactly six
bounded observations again exhaust hidden ancestor 65549 and refuse review and
input. No extra capture/retry, hidden input, longer deadline, or production
focus change follows. The caller correction produced the intended new evidence;
it did not earn city/commercial growth. The gray client producer remains
unresolved, and this result does not justify an emulator focus implementation fix.

The author explicitly cancelled original 35668; the awaited retained stop entry
exited 0/null and its actual remote response records 143/SIGTERM. The runtime
scope is closed, with no further guest endpoint contact or retry. This is a
bounded failure, not normal Quit: neither of the two complete retirement/finish
RAW host/alias/input censuses nor an actual finish exists. Save/reload, audio,
city input and commercial development remain unqualified.

Root delivered all 243 unique nonmanifest files (10,940,260 bytes), including all
five PNGs. The author verified the actual 37-command RAW archive chain,
identical before/after inventories, every file's bytes/SHA/readback and all four
gzip members through EOF. `closed-files-author-verification-hidden.json` records
the check. Actual whole child 35680 exited 1, its watchdog was SIGTERM, and
browser 35757 was SIGTERM; actual waits/EOF and desktop cleanup are retained,
with no invented normal join.

Final physical delivery and author verification cover all 600 source/evidence
pins and 61 current remote PIDs, all absent. All seven actual locks were free
together; namespace, workspace and owned X1 paths were removed after cache
readback verification. Source freeze and runtime authority are released. Root
watcher/observer identities are absent; their detached joins remain UNKNOWN.
The retained platform API ancestor is separately classified.
`final-physical-author-verification.json` authenticates the delivered RAW/status
chain and Root additions without presenting those additions as remote RAW data.

Root retains host `bx_n6z9m3hv`, state `idle`, expiry
`2027-01-02T01:40:47.990Z`, with verified cache
`/home/user/root-cache-simcity-hidden-2330`. This author created no box and has
no box stop receipt (`null`). Root sent no duplicate stop; the author-requested
original cancellation was accepted, while the native kernel signal sender
remains UNKNOWN.

Automatic approval review rejected a local recovery-metadata/cleanup composite
before execution because `rm -f` commands are disallowed. The command was not
retried, rephrased, split or reached by another route; the temporary doc-read
file remains in place. The earlier tested caller patch is retained.
