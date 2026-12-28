'use strict';
console.log(`
TechFix কমান্ড
──────────────────────────────────────────────
লোকাল
  npm install                 প্রথমবার লাইব্রেরি নামানো
  npm run doctor              সেটিং ঠিক আছে কিনা পরীক্ষা
  npm start                   চালানো
  npm run dev                 কোড বদলালে নিজে restart
  npm test                    স্বয়ংক্রিয় পরীক্ষা
  npm run encode-key -- serviceAccountKey.json
                              Firebase key → base64

আপডেট পাঠানো (Northflank নিজে deploy করবে)
  git add .
  git commit -m "কী বদলালেন"
  git push

Northflank CLI (ঐচ্ছিক)
  npm i -g @northflank/cli
  northflank login
  northflank context use project
  northflank context use service
  northflank get service logs --tail      লাইভ লগ
  northflank restart service              restart
  northflank start service build          আবার build
  northflank pause service                সাময়িক বন্ধ
  northflank resume service               আবার চালু

Telegram: /help লিখুন, বা নিচের বাটন ব্যবহার করুন।
`);
