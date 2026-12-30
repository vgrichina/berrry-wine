# Gangsters original demo: WineHQ rendering lead

P4 owner1062/1064 source follow-up,30 December2026. Gangsters: Organized Crime
has a concrete historical DirectDraw rendering lead, but its current Wine bug
status and exact-demo AppDB rating remain **unknown**. This does not qualify
an installed tree, a current failure or a playable addition. P1 runtime work
retains priority when resources recover.

The [existing original-demo source report](gangsters-demo-source-20261227.md)
identifies playable demo1.0 from its1998 readme. The WineHQ evidence below does
not authenticate that exact executable or establish a complete nonmusic payload.
Gangsters2: Vendetta, including its German demo, is a separate target.

| Primary source | Actual evidence | Limit |
| --- | --- | --- |
| [Bug11446 initial description in the archive index](https://list.winehq.org/hyperkitty/list/wine-bugs%40list.winehq.org/2026/4/?count=50&page=38) | Names Wine0.9.51. Reports an intro crash with the OpenGL DirectDraw backend and, after GDI testing, black menu output with missing button labels and incorrect colors. | Historical rendering lead; exact numeric game/demo build is not stated. |
| [Comment4,5 February2008](https://www.winehq.org/pipermail/wine-bugs/2008-February/093406.html) | Adds a log described as Wine0.9.54 output. | The attachment was not fetched; a new log is not a verified fix or a current reproduction. |
| [Comment16,28 May2012](https://www.winehq.org/pipermail/wine-bugs/2012-May/325284.html) | Reports the issue still present on Wine1.5.5, quoting an earlier1.3.25 observation. | Does not bind a numeric demo edition or establish present-day status. Diagnostic mentions alone do not prove their causal role. |
| [Comment19,29 February2016](https://www.winehq.org/pipermail/wine-bugs/2016-February/438602.html) | Supplies a replacement demo-source pointer after the previous URL expired. | This is provenance, not a successful reproduction or a tested Wine version. No payload was downloaded. |

These observations use indexed primary WineHQ text. Direct opens of the2012
and2016 messages were unavailable through the web tool. The
[live bug page](https://bugs.winehq.org/show_bug.cgi?id=11446) returned an
access challenge rather than bug contents; no challenge was solved. No current
resolution, fixing commit or modern tested Wine version was authenticated.
Failure to find a resolution is not proof that the bug remains open.

The archive index labels the initial description1 April2026 while showing
Wine0.9.51; matching old text also appears under inconsistent older index
paths. This screen cannot reconcile those dates. The index label must not be
presented as evidence that somebody reproduced the issue on a current2026
Wine release.

The useful future comparison is specific: on an independently eligible,
unchanged original demo, distinguish intro playback from menu text, palette
and button redraw. Any expected Windows behavior must come from an owner
Windows VM reference, not a Wine ground-truth recording. Neither a graphics
workaround nor an emulator implementation change follows from these reports
alone. The existing selective nonmusic acquisition and installed-manifest
blockers remain unresolved; the closed intake is not retried.

Evidence: `scratch/runs/P4-gangsters-winehq-screen-20261230/`, containing
timestamped source observations and access limitations. No game executable,
archive, attachment, music, emulator, browser, worker or remote box was fetched
or launched. Only this documentation changes; no compiler or broad unchanged
test campaign is required.
