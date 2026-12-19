'use strict';

// Compatibility entry for extraction fixtures that import the original path.
const test = require('./test-getmessage-hardware-input-filter.js');
if (require.main === module) test.run(process.argv[2]);
module.exports = test;
