// Inspect the same parsed topics as hlp-fulltext; no alternate decoder.
const fs = require('fs');
const { HlpParser } = require('../lib/hlp-parser');

const file = process.argv[2] || 'test/binaries/help/freecell.hlp';
const hlp = new HlpParser(new Uint8Array(fs.readFileSync(file)));
if (!hlp.parse()) {
  console.error(`HLP parse failed: ${hlp.error || 'unsupported file'}`);
  process.exitCode = 1;
} else {
  console.log(`Topics: ${hlp.topics.length}`);
  for (const [index, topic] of hlp.topics.entries()) {
    console.log(`\n=== Topic ${index}: ${topic.title} ===`);
    console.log(topic.text);
  }
}
