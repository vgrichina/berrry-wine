# Theme Hospital original Windows demo: WineHQ screen

P4 owner1062/1064/1071 follow-up, 30 December 2026.
Run: `scratch/runs/P4-theme-hospital-winehq-screen-20261230/`.
The historical mouse issue is a **FIXED lead**, not an established current
unresolved Wine defect. Current original-demo rating, exact build and live
bug state remain unknown. No game payload, music, emulator, browser, worker
or benchmark box was acquired or launched.

WineHQ's indexed [initial bug 1064 report](https://www.winehq.org/pipermail/wine-bugs/2002-October/002885.html),
dated 6 October 2002, explicitly includes the demo. It names Wine CVS on
Linux: the cursor repeatedly returns to the upper-left, preventing left/up
movement. It links the historical publisher path
`ftp://ftp.ea.com/pub/archive/bullfrog/demos/t_hospital/hospital.zip`.
That URL is a provenance lead only. This screen did not retrieve the package,
inspect a PE, establish a numeric demo version or compute a payload hash.

The indexed [14 December 2006 resolution notice](https://www.winehq.org/pipermail/wine-bugs/2006-December/044046.html)
changes the bug from NEW to RESOLVED/FIXED and reports a committed patch,
requesting retesting if problems remain. This is historical resolution
metadata; it does not identify a released Wine version containing the change
or prove present-day behavior. Both direct bugmail opens were inaccessible
through the research tool, so these observations rely on indexed primary
text rather than fetched complete messages.

The actual [live bug-page request](https://bugs.winehq.org/show_bug.cgi?id=1064)
returned an Anubis challenge instead of the bug record. No challenge was
solved. Current state and later reopening therefore remain unverified.

WineHQ's indexed [WWN 403 rating table](https://www.winehq.org//wwn/403)
separately lists the **GOG edition** improving from Bronze on Wine 1.5.19
to Platinum on Wine 1.6.2. The direct full-page open was inaccessible.
That historical, different-edition row establishes neither a current rating
nor compatibility of the original Windows demo. It supplies no emulator
rendering, input, audio, Quit or performance proof.

Do not promote bug 1064 or the old GOG Bronze row into a current
Bronze/Garbage original-demo claim. First-play intake still requires the
original eligible nonmusic files; a new emulator defect must be observed in
an actual fresh run. The higher-priority IRC and P1 runtime queue remains
waiting for its unchanged disk startup reserve.
