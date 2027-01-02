# SimCity: current-source New City and Coal selection, 2027-01-02

Run: `scratch/runs/P1-simcity-current-powered-save-20270102T1112/`.
The requested powered commercial city, advancing simulation, exact earned
Save/export/import/reload, ordinary Exit and awaited normal closure were **not
achieved**. This report records one failed local original attempt, not retained
fixture preparation or a completed gameplay route.

After ROOT's explicit 11:09:38 P0 release, the original ran on source
`8bfc61a9f` with canonical tail module SHA-256
`472a52633ee24583676bb2dbb5be0b1dbd1d31b48e9f247a12ab31e671a588bf`.
The release establishes normal locked FULL and focused checks; no new build or
shared code change is claimed here. All 43 registered original nonmusic assets
passed size/hash verification before and after the run. Music remained disabled
and no music asset was mounted. Ordinary guest input and read-only inspection
serve this Windows emulator's game compatibility; no Wine reference, guest/save
patch, snapshot injection or external box was used.

The maintained frozen CLI/file-queue route reached the title, then ordinary
Start New City. Typed POWER and the ordinary OK click created visible terrain
with funds $20,000 and January 1900. The Edit tools and City Form overview
subsequently appeared. Options showed Sound Effects checked and Music disabled.
Ordinary Speed/Pause and the power tool's Coal popup selection worked: the
visible status changed from `Residential: $100` to `Coal power plant: $3000`.
A subsequent terrain click at (205,221) was dequeued for window `0x10034`,
but the before/after images are byte-identical and funds stayed $20,000. This
does not establish why placement failed or prove an emulator defect.

The next diagnostic request, `input-state`, failed because this task's launcher
omitted its required `--trace-input-dispatch` flag. The maintained driver
correctly closed admission and sent SIGTERM. No further command reached the
closed endpoint, no retry occurred and no guard was weakened. This was an
avoidable caller configuration error; the requested read-only state observation
was not obtained. The following queued-in-client eval was never submitted.

Native supervision ran 11:09:58–11:11:42 UTC. Its actual exit was 1/null,
leaked=false; the guest child returned 0/null **after SIGTERM**, so that zero
does not establish ordinary Exit. Both stdout/stderr reached EOF, gzip finish
and fsync. The 42 completed queue exchanges retain exact archived request/reply
bytes; failed command 42 remains separately retained. Client finish was never
called. The supervisor, queue owner and guest PIDs are absent and slot 1 was
reacquired/released. Minimum sampled disk was 7,013,404,672 bytes and available
memory 3,350,945,792 bytes, above the 6 GB and 2.5 GiB guards. Audio totals are
zero opens/writes and zero PCM bytes; `sound.wav` is only a 44-byte header.
Audible sound is unproved. No performance number is reported.

Selected original captures are `title.png`, `new-city.png`, `city-ready.png`,
`coal-selected.png` and `coal-placed.png`; the last pair deliberately preserves
the unchanged placement result. Build/source pins, empty relevant source diff,
actual queue/native receipts, resource observations and original asset checks
remain in the run directory, with `result.json` written last. Recovery uses the
recorded Git source and original-media fetch/verify recipe. Box ID, state,
expiry and stop receipt are all null. Only this report is published; the
foreign staged observer-cutoff report is untouched.
