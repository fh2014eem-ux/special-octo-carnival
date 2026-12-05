# تشغيل نظام CHM-SFD محلياً على Windows

## المتطلبات
- Windows 10/11
- Node.js 24 LTS
- Visual Studio Code
- PostgreSQL محلي وقاعدة فارغة مخصصة للاختبار
- اتصال إنترنت لتثبيت الحزم

## إعداد البيئة قبل التثبيت
1. فك ضغط ZIP إلى مجلد مستقل.
2. افتح مجلد `chm-sfd-local` في Visual Studio Code.
3. انسخ `.env.example` إلى ملف باسم `.env` في جذر المشروع.
4. عدّل `DATABASE_URL` و`PRISMA_DATABASE_URL` ليشيرا إلى قاعدة PostgreSQL محلية فارغة ومخصصة للاختبار.
5. أدخل قيمة عشوائية قوية في `BETTER_AUTH_SECRET`. يمكن توليدها بالأمر:
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`

## تثبيت الحزم
افتح Terminal ونفّذ:

```powershell
corepack enable
corepack prepare pnpm@12.3.4 --activate
pnpm install --frozen-lockfile
```

## تهيئة قاعدة الاختبار وتشغيل النظام
تحقق من أن متغيرات الاتصال تشير إلى قاعدة الاختبار المحلية فقط، ثم نفّذ:

```powershell
pnpm run db:generate
pnpm run db:status
pnpm run db:deploy
pnpm run typecheck
pnpm run dev
```

افتح `http://localhost:3000`.

**مهم:** Prisma CLI يقرأ ملف `.env`؛ لذلك لا يكفي إنشاء `.env.local` وحده. يجب توفير متغيرات الاتصال قبل تثبيت الحزم لأن postinstall يشغّل Prisma Generate.

نجح CI في تطبيق جميع migrations على PostgreSQL نظيف وفحص TypeScript وبناء Next.js. لا يعني ذلك أن فرع Neon الموجود أو قاعدة الإنتاج مطابقان. لا تستخدم `db:push` أو `db:migrate`، ولا تطبق migrations على مشروع `CHM-SFD-TEST` أو أي قاعدة Neon قبل مراجعة مستقلة وموافقة صريحة.

احتفظ بملف `.env` محلياً ولا تشاركه أو ترفعه إلى GitHub.
