# Current P0 scheduler and performance-tooling build, 2027-01-02

A normal pinned Node24.18.1 `flock /tmp/wine-build.lock bash tools/build.sh` passed on source `7e70100d4c891fcff6284c6281b036aa4503573e`, with actual native exit0, no termination and no leaked process. All normal gates remain unchanged. The new `test/test-perf-release-report.js` also passed. Evidence: `scratch/runs/P0-perf-tooling-import-20270102T1110/`.

The preceding author's normal locked build and five focused clock/IOCP/GL tests passed on `ce7fa085a`; that author published report `74c0c85a4` and merge `7e70100d4` with strict pull/push0. Its launcher was subsequently terminated by coordinator SIGTERM before author closeout, so its worker final/result is not claimed normal. The publication imported performance-tooling/test changes without runtime/src/lib changes. ROOT therefore ran the fresh current normal build and new report test above. The five earlier focused passes are retained on verified unchanged runtime source, not claimed rerun.

All 168 compiler-facts input hashes match the physical current source. Physical canonical hashes:

| Artifact | SHA-256 |
| --- | --- |
| Tail module | `472a52633ee24583676bb2dbb5be0b1dbd1d31b48e9f247a12ab31e671a588bf` |
| Compatibility module | `aa89f56e497de76d414d939f3f7042b0c067e108124b9f3f6d19f202a155d520` |
| Compiler facts | `f24b21b358b0fa1cae8bd7ee24763b0e940e59c925919d18657459cb8817551e` |

The normal build used46 subprocesses,237.8MB compiler peak,48.027 source passes and17.4s wall time. This establishes the current build prerequisite for fresh P1 gameplay, not any new game or performance outcome. The historical owner1091 WarcraftIII null measurement remains bound to older `c1efda8ea/eb13`; it does not qualify this new scheduler module. No source fix, gate change, browser, emulator or box ran in this ROOT supplement. The separately staged foreign SimCity document is preserved.
