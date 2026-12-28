# TechFix — Telegram Admin Bridge

TechFix ওয়েবসাইটের Firestore ডেটা (লাইভ চ্যাট, contact মেসেজ, অ্যাপয়েন্টমেন্ট) Telegram থেকে পরিচালনার বট।
ওয়েবসাইট আলাদাভাবে Netlify-তে চলে; দুটোর যোগাযোগ শুধু Firestore দিয়ে।

- **Deploy:** [SUGA.md](SUGA.md) (বিকল্প: [NORTHFLANK.md](NORTHFLANK.md))
- **কমান্ড ভুলে গেলে:** টার্মিনালে `npm run help`, Telegram-এ `/help`

## দ্রুত শুরু (Node 22+)
```bash
npm install
cp .env.example .env    # মানগুলো বসান (Windows: copy .env.example .env)
npm run doctor
npm start
```

## যা করে
- নতুন contact / appointment / chat → Telegram নোটিফিকেশন
- Reply দিয়ে ইমেইল বা ভিজিটরকে মেসেজ
- অ্যাপয়েন্টমেন্টে বাটন চেপে status বদল → কাস্টমার ইমেইল পায়
- ৫ দিন অ্যাকশন না হলে auto-cancel; ৩০ দিনের পুরোনো ডেটা মুছে যায়

## গঠন
```
server.js            শুরু এখান থেকে
src/app.js           সব অংশ জোড়া, health check, shutdown
src/handlers.js      Telegram কমান্ড ও বাটন
src/watchers.js      Firestore listener → নোটিফিকেশন
src/maintenance.js   auto-cancel ও cleanup
src/store.js         ডেটাবেস কাজ
src/views.js, menu.js   মেসেজ ও বাটন
src/mailer.js, email-template.js   ইমেইল
scripts/             help, doctor, encode-key
test/                নকল Telegram ও Firestore দিয়ে পরীক্ষা
```

## নিরাপত্তা
- Token, `.env`, service-account key কখনো GitHub বা frontend-এ দেবেন না।
- Key ফাঁস হলে Firebase Console থেকে বদলান; token ফাঁস হলে BotFather-এ revoke করুন।
- `firestore.rules` ওয়েবসাইট প্রজেক্টে থাকে; Firebase Console-এ Publish করা থাকতে হবে।
