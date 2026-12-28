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

আপডেট পাঠানো (Suga নিজে deploy করবে)
  git add .
  git commit -m "কী বদলালেন"
  git push

Suga (ওয়েবসাইট থেকে, কমান্ড লাগে না)
  লগ দেখা        service → Logs
  variable বদল   Variables → Save changes → Deploy
  আগের version    History → Restore as draft → Deploy
  বিস্তারিত       SUGA.md

Telegram: /help লিখুন, বা নিচের বাটন ব্যবহার করুন।
`);
