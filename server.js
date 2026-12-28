'use strict';
// Entry point. All logic lives in src/.
require('dotenv').config({ quiet: true });
require('./src/app').start().catch(err => {
  require('./src/logger').error('boot', err.message);
  process.exit(1);
});
