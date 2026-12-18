# Magic The Gathering — MicroProse Windows duel demo

The [demo](https://www.dosgamesarchive.com/file/magic-the-gathering/mtgdemo)
contains DEMO.EXE and DUEL.EXE. Keep the extracted game directory intact.

```sh
node tools/fetch-candidate-corpus.js --id=magic-the-gathering-demo
node test/test-cli-candidate-corpus.js --id=magic-the-gathering-demo
```

Run `20261217-disc-corpus` stopped at unimplemented SetClipboardViewer
during DEMO.EXE startup. Retest after clipboard viewer support lands.
Neither duels nor the retail Shandalar campaign have been verified.
