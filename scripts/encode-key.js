'use strict';
const fs = require('node:fs');
const path = process.argv[2] || 'serviceAccountKey.json';
try {
  const raw = fs.readFileSync(path, 'utf8');
  const key = JSON.parse(raw);
  if (!key.private_key || !key.client_email) throw new Error('এটা service-account key ফাইল নয়');
  process.stdout.write(Buffer.from(raw).toString('base64') + '\n');
} catch (e) {
  console.error(`❌ ${path}: ${e.code === 'ENOENT' ? 'ফাইল পাওয়া যায়নি' : 'ফাইলটি সঠিক service-account JSON নয়'}`);
  process.exit(1);
}
