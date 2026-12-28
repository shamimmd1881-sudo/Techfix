# Northflank-এ চালু করার ধাপ

## আগে যা লাগবে
- GitHub অ্যাকাউন্ট (**Private** repository)
- Northflank অ্যাকাউন্ট। ফ্রি Sandbox প্ল্যানেও একটি পেমেন্ট কার্ড যাচাই করতে হয়।
- Telegram bot token (@BotFather → `/newbot`)
- Firebase key: Project settings → Service accounts → **Generate new private key**

## ১. কোড GitHub-এ তুলুন
```bash
git init
git add .
git status          # তালিকায় .env বা key ফাইল থাকলে থামুন
git commit -m "TechFix bridge v2"
git branch -M main
git remote add origin https://github.com/<আপনার-নাম>/<repo>.git
git push -u origin main
```
আগে থেকেই repo থাকলে শুধু নতুন ফাইলগুলো বসিয়ে `git add . && git commit -m "v2" && git push`।

## ২. Firebase key base64 করুন (নিজের কম্পিউটারে)
```bash
npm install
npm run encode-key -- serviceAccountKey.json
```
পুরো লম্বা লাইনটি কপি করে রাখুন।

## ৩. Northflank-এ সার্ভিস বানান
1. নতুন **Project** তৈরি করুন (বাংলাদেশের কাছে এশিয়ার কোনো region থাকলে সেটি)।
2. **Create new → Service → Combined**।
3. **Repository:** GitHub যুক্ত করে আপনার repo ও `main` branch বাছুন।
4. **Build options:** `Dockerfile` (path `/Dockerfile`, context `/`)।
5. **Environment variables → runtime variables:**

   | নাম | মান |
   |---|---|
   | `TELEGRAM_BOT_TOKEN` | BotFather-এর token |
   | `ADMIN_TELEGRAM_CHAT_ID` | প্রথমে ফাঁকা রাখা যায় (ধাপ ৪) |
   | `FIREBASE_SERVICE_ACCOUNT_BASE64` | ধাপ ২-এর লাইন |
   | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | ইমেইল চাইলে |

   এগুলো **build arguments-এ দেবেন না**, runtime variables-এ দিন।
6. **Networking:** port `3000`, HTTP। Public করার দরকার নেই (বট নিজে Telegram থেকে মেসেজ টানে)।
7. **Resources:** ছোট প্ল্যান, **Instances = 1**। একই token-এ দুইটা কপি চললে সমস্যা হয়।
8. **Advanced → Health check:** Liveness, HTTP, path `/health`, port `3000`।
9. **Create service**।

## ৪. Admin chat ID বসান
বটকে `/start` পাঠান → পাওয়া ID `ADMIN_TELEGRAM_CHAT_ID`-এ বসিয়ে save ও restart করুন।
তারপর আবার `/start` — নিচে বাটন চলে আসবে।

## ৫. যাচাই
- লগে দেখবেন: `[bridge] ready: Telegram and Firestore listeners active`
- বটে **📊 স্ট্যাটাস** চাপুন — Firestore ও SMTP-তে ✅ আছে কিনা দেখুন
- ওয়েবসাইট থেকে একটি টেস্ট অ্যাপয়েন্টমেন্ট দিন

## ৬. পুরোনো হোস্ট বন্ধ করুন
আগে যেখানে বট চলত (Suga/VPS/লোকাল), সেটা **অবশ্যই বন্ধ করুন**।

## সমস্যা হলে
| লক্ষণ | কারণ / সমাধান |
|---|---|
| `Missing TELEGRAM_BOT_TOKEN` | variable-এর নাম বা মান ভুল |
| `not a valid service-account key` | base64 পুরোটা কপি হয়নি |
| `another copy of this bot is running` বারবার | অন্য কোথাও বট চলছে, বা Instances > 1 |
| `[smtp] verification failed` | Gmail-এ App Password দিন; `587` + `SMTP_SECURE=false` চেষ্টা করুন |
| বট উত্তর দেয় না | `ADMIN_TELEGRAM_CHAT_ID` মিলিয়ে দেখুন |

সব কমান্ড একসাথে দেখতে: `npm run help`
