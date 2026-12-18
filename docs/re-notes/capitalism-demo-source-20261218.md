# Capitalism (1995): original demo source

Owner request 1027 asked for the original 1995 PC game on Internet Archive. The [original game listing](https://archive.org/details/msdos_Capitalism_1995) identifies Enlight Software / Interactive Magic, 1995, with DOSBox emulation. Its metadata marks it stream-only/access-restricted; no full retail payload was downloaded. Plus (1996) and Capitalism II are separate items.

The [1995 demo item](https://archive.org/details/Capitalism_1020) supplies the public CAP.ZIP. Its original README.DOC identifies Capitalism 1.0 Demo Version, Interactive Magic as publisher and Enlight Software as developer. It describes DOS CONFIG.SYS/VESA requirements and 10 MB disk space. CAP.EXE is DOS MZ with DOS/4G text and no valid PE new-header pointer; this is a DOS compatibility target. No executable was run.

Retained evidence: scratch/runs/coordinator-capitalism-lookup-1027-20261218/. Keep CAP.ZIP as the verified demo fixture. Recovery URL:

https://archive.org/download/Capitalism_1020/CAP.ZIP

- File length:4,249,016 bytes.
- Published MD5: f645ca6c01905ac34c3ce8ce939e37f0.
- Published SHA-1: 6a4648e061c8e9c3bba286f693fc1e0d5ad55d18.
- Cold local SHA-256: dbb03f717bbe3e20a01ecc96eefd5100975cfa4fd69b5a08c7bd4bc5014e7463.

The complete ZIP has 132 entries totaling 9,548,850 uncompressed bytes. Static in-memory CAP.EXE inspection and README extraction verified each inspected member length/CRC. CAP.EXE: 919,937 bytes, SHA-256 703e1810b6ad133605c98685455d4415816f5d4220a3ea9c3f427e89fee86bf4. Only metadata/text were written separately; game assets remain in the ZIP. Archive API responses, directory/header facts, acquisition hashes and the exact original README text are retained in the run. The downloaded Archive title-screen picture is a reference image, not a Wine Assembly capture.

This establishes source identity/acquisition only. Installation, DOS-emulator support, playability, corpus/perf-suite qualification and timing remain untested. No application registry or deployment list changed.
