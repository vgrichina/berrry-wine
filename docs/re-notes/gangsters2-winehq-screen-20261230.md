# Gangsters2 German demo: historical Wine fixes

P4 owner1062/1064 follow-up,30 December2026. Three concrete German-demo
issues have historical fixed/closed evidence. They are **not established
current Wine failures**. The exact-demo AppDB rating, modern compatibility and
tested executable identity remain unknown. P1 retains its earlier runtime
turns when resource guards permit them.

The [source scout](gangsters2-demo-source-20261227.md) distinguishes the English
demo1.00 from German1.0(D), both documented in2001. The Wine reports below
explicitly concern the German demo, but do not authenticate matching bytes or
a numeric executable build. They do not describe the first Gangsters game's
[separate rendering issue](gangsters-winehq-screen-20261230.md).

| Issue | Historical evidence | Disposition |
| --- | --- | --- |
|27142: unusable main-menu mouse from Wine1.3.19 | An initial resolution was [reopened in comment9](https://www.winehq.org/pipermail/wine-bugs/2011-May/277958.html). [Comment15,24 June2011](https://www.winehq.org/pipermail/wine-bugs/2011-June/281099.html) subsequently closes it with the fixes included in1.3.23. | Historically fixed/closed. The earlier reopening must not be presented as the last known disposition. |
|28491: video test does not run | [Comment20,14 January2012](https://www.winehq.org/pipermail/wine-bugs/2012-January/307122.html) reports it fixed as of1.3.37 and describes only partial playability. [Comment21](https://www.winehq.org/pipermail/wine-bugs/2012-January/307137.html) records RESOLVED/FIXED and commit`afb64506ba0eb958af72d8535d8c5473f7fcc06e`. | Historical fix for this video-test issue; not proof that the entire game worked. |
|28577: timing errors on Wine1.3.29 | The [archived initial description](https://list.winehq.org/hyperkitty/list/wine-bugs%40list.winehq.org/2012/7/?page=884) reports overly fast mission-intro camera transitions and adviser blinking. The [official1.5.8 release mail](https://www.winehq.org/pipermail/wine-releases/2012-July/000321.html), dated3 July2012, includes28577 in its fixed-bug list. | Historically fixed by the1.5.8 release, rather than a demonstrated current timing failure. No timer implementation or performance conclusion for this emulator follows. |

These observations use indexed primary WineHQ text. A
[specific1.5.8 announcement thread](https://list.winehq.org/hyperkitty/list/wine-announce%40list.winehq.org/thread/S2ODAKOYNUYSF32LGAKAZ524JRBIRH5A/)
also identifies the release. A multi-release archive index alone would be
insufficient to attribute a bug to a particular fixing release. Direct opens
of the three release-announcement URLs were unavailable through the web tool;
the indexed release mail supplies the specific timing-fix attribution.

The [current28577 page](https://bugs.winehq.org/show_bug.cgi?id=28577) returned
an access challenge. It was not solved, so no current issue fields, later
regression or current AppDB rating were verified. Historical closure does not
prove present-day playability, just as an old regression report does not prove
a present-day failure.

This screen does not promote the title as a confirmed Bronze/Garbage candidate
or retry the closed selective-media intake. Its existing installed-manifest
and nonmusic recovery blockers remain unchanged. No demo, attachment, archive,
music, Wine process, emulator, browser, worker or remote box was acquired or
launched. No production source changed. Evidence and timestamped source
observations are retained in
`scratch/runs/P4-gangsters2-winehq-screen-20261230/`.
