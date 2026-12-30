# P4 The Longest Journey: WineHQ source screen, 2026-12-30

The original English Windows demo remains an intake candidate, with current
Wine rating and current failures unverified. The well-known invisible-character
bug is historically fixed; it must not be presented as a current open Wine bug.
This is the owner1071/1062 light source task, performed while the higher-priority
IRC and P1 runtime startup disk reserve is unavailable.

| Target and report | Evidence and Wine version | Disposition |
| --- | --- | --- |
| Original demo, black characters | [Bug3687, June 2007](https://www.winehq.org/pipermail/wine-bugs/2007-June/058727.html) explicitly identifies demo build161 and reports black figures alongside a TransformVertices diagnostic; that comment does not name its tested Wine version. | Historical symptom and build identity only; English language is not established by this comment. |
| Demo, mostly invisible characters / D3DVIEWPORT2 transformation | [Bug11819 comment75](https://www.winehq.org/pipermail/wine-bugs/2016-October/451367.html) confirms a fix on wine-1.9.20-68-g1cc1d44. [Comment77](https://www.winehq.org/pipermail/wine-bugs/2016-October/451372.html) records RESOLVED/FIXED and commit58b82c67513e31dbb581633633bca936e217f0f9. The [Wine1.9.21 release](https://www.winehq.org/announce/1.9.21) lists11819 among its fixes. | Fixed historically, rather than an eligible current unresolved rendering claim. These notices do not identify a numeric demo build. |
| Demo, grey rectangle instead of exit dialog | [Initial bug30133 report](https://www.winehq.org/pipermail/wine-bugs/2012-March/316290.html) names Wine1.4/Linux x86-64, explicitly says the demo reproduces it, and records an unsupported linear software-blit diagnostic. | Separate historical issue; current resolution, exact demo build and English-language identity remain unknown. Lack of a later indexed result does not prove that it remains open. |
| Build142 rating history | [WWN403](https://www.winehq.org//wwn/403) lists Bronze/Wine1.1.10 to Silver/Wine1.9.21. | Historical build142 row; it does not establish a current rating or identify the requested English demo. |

The evidence above is from indexed primary WineHQ pages. Direct retrieval of
the archived messages, WWN and release-message body was unavailable during this
task. Actual requests to current bugs11819 and30133 returned challenge pages;
the application1937 AppDB page returned Access Denied. No challenge was solved.
Consequently this screen does not authenticate a present-day AppDB rating or
the full current discussion/status of either bug.

Dreamfall: The Longest Journey, GOG retail, build142, and a demo merely described
as build161 are not interchangeable with the requested original English demo.
No installer or game data was downloaded, no music was fetched, no executable
was modified, and no Wine or Wine Assembly game run was performed.

Before a future original intake, establish the exact English demo edition and
unchanged executable/nonmusic asset provenance. A fresh game attempt must
independently check character rendering, exit-dialog visibility, ordinary Quit,
input and sound; the old Wine fix does not prove Wine Assembly implements the
required behavior. Existing failed intake scopes remain closed.

Evidence: `scratch/runs/P4-longest-journey-winehq-screen-20261230/`.
