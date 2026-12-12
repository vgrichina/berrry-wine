// Offline text extraction only; never execute HLP macros or help commands.
const fs = require('fs');
const { HlpParser } = require('../lib/hlp-parser');

const file = process.argv[2] || 'test/binaries/help/sol.hlp';
const hlp = new HlpParser(new Uint8Array(fs.readFileSync(file)));
if (!hlp.parse()) {
  console.error(`HLP parse failed: ${hlp.error || 'unsupported file'}`);
  process.exitCode = 1;
} else {
  console.log(`=== ${hlp.helpTitle || file} ===`);
  for (const [index, topic] of hlp.topics.entries()) {
    console.log(`\n=== Topic ${index}: ${topic.title} ===`);
    console.log(topic.text);
  }
}
