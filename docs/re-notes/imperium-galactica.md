# Imperium Galactica (1997, German DOS edition)

The [two-disc edition](https://archive.org/details/Imperium_Galactica_1997_GT_Interactive_DE)
is a local retail fixture. Keep both images outside Git and deployment.
Place the images in `test/binaries/candidates/imperium-galactica/source/`.
Check SHA-1 with `shasum` before preparing the fixture.

| File | Label | Bytes | SHA-1 |
| --- | --- | ---: | --- |
| disc1.iso | IMP1 | 590348288 | a4994b5507788aba407333e755d76ddda8140b61 |
| disc2.iso | IMP2 | 580911104 | d3b2f3a234d526046a8ed99e2441232dd3652ed6 |

```sh
node tools/fetch-candidate-corpus.js --prepare --id=imperium-galactica
node tools/toyvm-dos-corpus.js --only=imperium-galactica --check
```

Run `20261217-disc-corpus` verified both discs and extracted them separately.
The static scan covers IMP1 only. IMPERIUM.EXE is the DOS launcher.
MAIN.EXE has an NE header and RTM.EXE is present. Check the DOS extender
before drawing conclusions about protected-mode support. Four duplicate
basenames across directories preclude flattening the tree. ToyVM also lacks
MSCDEX. Installation, disc changes and gameplay remain untested.
