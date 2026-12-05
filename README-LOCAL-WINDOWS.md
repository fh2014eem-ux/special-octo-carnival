# تشغيل نظام CHM-SFD محلياً على Windows

## المتطلبات
- Windows 10/11
- Node.js 24 LTS
- Visual Studio Code
- اتصال إنترنت لتثبيت الحزم
- PostgreSQL محلي أو فرع Neon مخصص للاختبار فقط

## فتح المشروع وتثبيت الحزم
1. فك ضغط ZIP إلى مجلد مستقل.
2. افتح مجلد `chm-sfd-local` في Visual Studio Code.
3. افتح Terminal ثم نفّذ:

```powershell
corepack enable
corepack prepare pnpm@12.3.4 --activate
pnpm install --frozen-lockfile
```

## إعداد البيئة
انسخ `.env.example` إلى `.env.local`، ثم أدخل:
- `DATABASE_URL` لاتصال قاعدة الاختبار.
- `PRISMA_DATABASE_URL` لاتصال Prisma المباشر بقاعدة الاختبار.
- `BETTER_AUTH_SECRET` قيمة عشوائية قوية وخاصة.
- `BETTER_AUTH_URL=http://localhost:3000`.

لا تستخدم بيانات اعتماد الإنتاج، ولا تشارك ملف `.env.local`.

## تهيئة قاعدة الاختبار وتشغيل النظام
تحقق أولاً من أن متغيرات الاتصال تشير إلى قاعدة محلية/معزولة، ثم نفّذ:

```powershell
pnpm run db:generate
pnpm run db:status
pnpm run db:deploy
pnpm run typecheck
pnpm run dev
```

افتح `http://localhost:3000`.

**مهم:** نجح CI في تطبيق جميع migrations على PostgreSQL نظيف، وفحص TypeScript وبناء Next.js. لا يعني ذلك أن فرع Neon الموجود أو قاعدة الإنتاج مطابقان للمخطط. لا تستخدم `db:push` أو `db:migrate`، ولا تطبق migrations على Neon الحالي أو الإنتاج قبل مراجعة مستقلة ونسخة احتياطية وموافقة صريحة.
