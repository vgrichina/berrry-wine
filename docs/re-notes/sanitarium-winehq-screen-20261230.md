# P4 Sanitarium: edition and WineHQ screening — 30 December 2026

Sanitarium is **not selected for the immediate Bronze/Garbage intake queue** on this evidence. Its current AppDB rating and an open failure affecting the original English Windows demo remain unverified. Historical retail problems must not be assigned to the demo.

The original developer [postmortem](https://media.gdcvault.com/GD_Mag_Archives/GDM_November_1998.pdf#page=40) identifies the 1998 game as targeting Windows 95. The [ScummVM detection table](https://raw.githubusercontent.com/scummvm/scummvm/master/engines/asylum/detection_tables.h) separately recognizes two English Windows demo data variants:

| Variant | First data file | RES.000 size |
| --- | --- | ---: |
| English Demo | SNTRM.DAT, 326 bytes | 9,022 bytes |
| English Alt Demo | ASYLUM.DAT, 326 bytes | 9,012 bytes |

These are data recognizers, not proof of an original Windows executable, its build, or the contents of a downloadable package. Their recorded fingerprints are in `scratch/runs/P4-sanitarium-winehq-screen-20261230/sources.json`. No executable or game payload was acquired, and no alternative engine was run.

| Wine issue | Version and concrete problem | Supported status |
| --- | --- | --- |
| 6828 | Surface creation failure | Listed fixed in the retrieved [Wine 1.1.21 release announcement](https://raw.githubusercontent.com/wine-mirror/wine/wine-1.1.21/ANNOUNCE). |
| 28625 | Pointer movement intermittently freezes animation | Listed fixed in the retrieved [Wine 1.3.31 release announcement](https://raw.githubusercontent.com/wine-mirror/wine/wine-1.3.31/ANNOUNCE). |
| 30249 | Wine 1.5.0 OpenGL crashes/hangs | The indexed [WineHQ report](https://list.winehq.org/hyperkitty/list/wine-bugs%40list.winehq.org/2014/11/?count=200&page=44) identifies the GOG/2002 DVD release and explicitly says the early first-chapter demo did not reproduce it. An indexed [2012 resolution message](https://www.winehq.org/pipermail/wine-bugs/2012-June/325690.html) reports a fix with Wine >=1.5.4. The live resolution page was inaccessible. |
| 39305 | Wine 1.7.50 fullscreen rendering and pointer-related animation problems | An indexed [WineHQ archive excerpt](https://list.winehq.org/hyperkitty/list/wine-bugs%40list.winehq.org/2021/1/?count=100&page=45) reports an unconfirmed regression. Exact game edition and current resolution remain unverified. |

AppDB returned an Anubis denial and Bugzilla returned a challenge. No challenge was bypassed; search-index excerpts above are explicitly weaker than a retrieved current tracker record. The two retrieved release announcements establish historical fixes, not present-day compatibility or a current rating.

This completes the bounded source screen only. There is no registry addition, runtime, installation, gameplay, audio/input, Quit, performance or release qualification. A future original-demo task needs the original Windows executable with matching data and a fresh runtime scope; the current Tier A queue keeps priority.
