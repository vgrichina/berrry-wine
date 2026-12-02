#!/usr/bin/env node
// tl;dr: tile PNGs into one labelled-by-order contact sheet (each scaled to
// fit a W x H cell, nearest neighbour) so a dozen captures are one image.
//   node montage.js OUT.png COLS CELLW CELLH a.png b.png ...
'use strict';
const fs = require('fs');
const { PNG } = require(require.resolve('pngjs', { paths: [process.cwd(), '/private/tmp/wa-tier'] }));
const [out, cols, cw, ch, ...files] = process.argv.slice(2);
const C = +cols, W = +cw, H = +ch, rows = Math.ceil(files.length / C);
const dst = new PNG({ width: C * W, height: rows * H });
dst.data.fill(40);
files.forEach((f, k) => {
  const src = PNG.sync.read(fs.readFileSync(f));
  const s = Math.min(W / src.width, H / src.height);
  const ox = (k % C) * W, oy = Math.floor(k / C) * H;
  for (let y = 0; y < Math.floor(src.height * s); y++) for (let x = 0; x < Math.floor(src.width * s); x++) {
    const si = (Math.floor(y / s) * src.width + Math.floor(x / s)) * 4, di = ((oy + y) * dst.width + ox + x) * 4;
    src.data.copy(dst.data, di, si, si + 4); dst.data[di + 3] = 255;
  }
  console.log(k, f, `${src.width}x${src.height}`);
});
fs.writeFileSync(out, PNG.sync.write(dst));
