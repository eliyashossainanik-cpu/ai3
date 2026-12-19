# RESTART AI — Cloudflare Pages (`pages.dev`) ১০,০০০+ দৈনিক ব্যবহারের ফ্রি গাইড

**RESTART AI** এখন **৪-স্তরের ফ্রি ক্যাশিং + ফাজি বাংলা ম্যাচিং + Firestore গ্লোবাল লাইব্রেরি + Cloudflare Workers AI ফলব্যাক** সহ তৈরি করা হয়েছে—যাতে একই টপিক ১ বার তৈরি হলে **১০,০০০+ শিক্ষার্থী সম্পূর্ণ বিনামূল্যে ($0)** সাথে সাথে ব্যবহার করতে পারে।

## কীভাবে ১০,০০০+ ডেইলি ইউজ ফ্রি-তে স্কেল হবে?
1. **৮টি বিল্ট-ইন ২ডি+৩ডি বাংলা ও ইংরেজি লেসন (০ API কল)**: স্যাটেলাইট, রকেট, বৃষ্টি, বিদ্যুৎ, হৃৎপিণ্ড, পরমাণুর গঠন, নিউটনের সূত্র, সালোকসংশ্লেষণ—সবাই অফলাইনে ও সাথে সাথে চালাতে পারবে।
2. **স্মার্ট ফাজি বাংলা ক্যাশ ম্যাচিং**: `"বৃষ্টি কী"`, `"বৃষ্টি কীভাবে হয়?"`, `"বৃষ্টি ব্যাখ্যা করো"`—সব প্রশ্ন একই ক্যাশ করা লেসন থেকে ০ খরচে লোড হয়।
3. **গ্লোবাল শেয়ার্ড Firestore ক্যাশ (`public_lessons`)**: যেকোনো ১ জন শিক্ষার্থী কোনো নতুন প্রশ্ন তৈরি করলেই তা স্থায়ীভাবে সবার জন্য সেভ হয়ে যায়—পরের হাজারো শিক্ষার্থী ০ API কলে সাথে সাথে পায়।
4. **Cloudflare Edge Cache + KV (`RESTART_CACHE`)**: পপুলার সার্চগুলো Cloudflare এজ থেকেই ০ খরচে সার্ভ হয়।
5. **Cloudflare Workers AI ফ্রি বাইন্ডিং (`AI`)**: Gemini কোটা ব্যস্ত থাকলেও Cloudflare-এর ফ্রি **১০,০০০ neurons/day** দিয়ে টিউটর চ্যাট চালু রাখা যায়।

## ১. বিল্ড ও ডিপ্লয়
```bash
npm install
npm run build
npx wrangler pages deploy dist --project-name=restart-ai
```

## ২. ফ্রি Cloudflare KV বাইন্ডিং (`RESTART_CACHE`)
```bash
npx wrangler kv namespace create RESTART_CACHE
```
Cloudflare Dashboard → **Pages Project → Settings → Functions → KV namespace bindings**:
- **Variable name:** `RESTART_CACHE`

## ৩. ফ্রি Cloudflare Workers AI বাইন্ডিং (`AI`)
Cloudflare Dashboard → **Pages Project → Settings → Functions → Workers AI bindings**:
- **Variable name:** `AI`
*(এটি যুক্ত করলে Gemini-তে 429 এলেও টিউটর চ্যাট স্বয়ংক্রিয়ভাবে Cloudflare-এর ফ্রি `@cf/meta/llama-3.3-70b-instruct-fp8-fast` মডেলে চলবে।)*

## ৪. Gemini API Key (একাধিক কি পুল সাপোর্ট)
```bash
npx wrangler pages secret put GEMINI_API_KEY --project-name=restart-ai
# অথবা একাধিক প্রজেক্ট কি কমা দিয়ে:
npx wrangler pages secret put GEMINI_API_KEYS --project-name=restart-ai
```

---
*সতর্ক ও বাস্তব নোট: কোনো একটি ফ্রি Gemini API কি দিয়ে প্রতিদিন ১০,০০০টি সম্পূর্ণ ইউনিক নতুন AI লেসন তৈরি করা Google-এর RPD লিমিটে সম্ভব নয়। এই আর্কিটেকচারের মাধ্যমে জনপ্রিয় ও পুনরায় জিজ্ঞাসিত ৯০%+ ব্যবহার সম্পূর্ণ ফ্রি ($0) হয়; যদি প্রতিদিন হাজারো একদম নতুন ইউনিক লেসন লাগে, তখনই কম খরচের Pay-as-you-go বিলিং চালু করা সবচেয়ে টেকসই সমাধান।*

---
Developed by Eliyas Hossain Anik · https://eliyasha.netlify.app
