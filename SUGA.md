# Suga-তে চালু করার ধাপ (https://suga.app)

## আগে যা লাগবে
- GitHub-এ **Private** repo-তে এই কোড
- Suga অ্যাকাউন্ট। ফ্রি প্ল্যানে কার্ড লাগে না (১টি project, ১টি replica, 256 MiB পর্যন্ত RAM, লগ থাকে ১ দিন)।

## ১. কম্পিউটারে `.env` তৈরি করুন
```bash
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm run encode-key -- serviceAccountKey.json
```
`.env`-এ `TELEGRAM_BOT_TOKEN`, `ADMIN_TELEGRAM_CHAT_ID`, `FIREBASE_SERVICE_ACCOUNT_BASE64` (উপরের লম্বা লাইন) ও `SMTP_*` বসান।
ইমেইল না চাইলে `SMTP_*` ফাঁকা রাখুন।

## ২. কোড GitHub-এ পাঠান
```bash
git add .
git status          # তালিকায় .env বা key ফাইল থাকলে থামুন
git commit -m "TechFix bridge v2"
git push
```

## ৩. Service বানান
আগে থেকেই Suga-তে বটের service থাকলে **নতুন বানাবেন না** — সেটার Variables মিলিয়ে নিন, RAM দেখে নিন, আর push করুন।

1. Canvas-এ **Add → Service from GitHub**।
2. Suga GitHub App install করে repo-র অনুমতি দিন, repo ও `main` branch বাছুন।
3. Build method: **Dockerfile** (path `Dockerfile`)।
4. Port: `3000`।
5. **Apply**।

## ৪. Settings
- **Variables** ট্যাব → **Import .env file** → আপনার `.env` দিন। token, key, password **Sensitive** (তালা চিহ্ন) আছে কিনা দেখুন।
  Sensitive মান পরে পড়া যায় না, তাই নিজের `.env` নিরাপদে রেখে দিন।
- **Resources:** Memory **256 MiB**, Replicas **1**।
- **Public address লাগবে না** (HTTPS/TCP বন্ধ রাখুন)।
- **Save changes** → তারপর **Deploy**। শুধু save করলে কার্যকর হয় না।

## ৫. যাচাই
- service-এর **Logs** ট্যাবে: `[bridge] ready: Telegram and Firestore listeners active`
- Telegram-এ `/start`, তারপর **📊 স্ট্যাটাস**
- chat ID জানা না থাকলে: `/start` দিন → পাওয়া ID Variables-এ বসান → Save changes → Deploy

## পরে আপডেট
`git push` করলেই Suga নিজে build ও deploy করে (**Build on every push** চালু থাকলে)।
আগের version-এ ফিরতে: **History** → পুরোনো deploy → **View on canvas** → **Restore as draft** → **Deploy**।

## সমস্যা হলে
| লক্ষণ | কী দেখবেন |
|---|---|
| `CrashLoopBackOff` | Logs-এর `[boot]` লাইন — সাধারণত কোনো variable নেই |
| বারবার restart, কোনো error নেই | Memory 256 MiB করুন |
| `Pending` অবস্থায় আটকে | প্ল্যানের resource সীমা |
| `another copy of this bot is running` বারবার | অন্য জায়গায় (VPS/লোকাল/আরেক service) বট চলছে |
| deploy-এর সময় একবার ঐ লেখা | স্বাভাবিক, পুরোনো কপি বন্ধ হলে থেমে যায় |
| বদল কার্যকর হচ্ছে না | **Save changes** ও **Deploy** দুটোই করেছেন কিনা |
| `[smtp] verification failed` | Gmail App Password; `SMTP_PORT=587`, `SMTP_SECURE=false` চেষ্টা করুন |
