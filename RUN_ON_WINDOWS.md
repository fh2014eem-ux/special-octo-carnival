# تشغيل نسخة CHM-SFD للاختبار المحلي على Windows + Visual Studio Code

> اجتازت هذه النسخة فحوصات CI على قاعدة PostgreSQL نظيفة، بما فيها migrations وTypeScript وNext.js build. لا تُعد بعد نسخة تشغيل إنتاجية معتمدة؛ ما زالت هناك اختبارات تشغيلية ووحدات تحتاج إلى استكمال.

## المتطلبات
- Windows 10/11
- Node.js 24 LTS
- Visual Studio Code
- PostgreSQL محلي وقاعدة فارغة مخصصة للاختبار، أو بيئة اختبار معزولة يعتمد استخدامها بعد مراجعة مستقلة
- اتصال إنترنت لتثبيت الحزم

## التثبيت والإعداد
1. فك ضغط ZIP إلى مجلد مستقل لا يحتوي على النسخ الأخرى.
2. افتح المجلد `chm-sfd-local` في Visual Studio Code.
3. انسخ `.env.example` إلى ملف باسم `.env` في جذر المشروع **قبل تثبيت الحزم**.
4. عدّل `DATABASE_URL` و`PRISMA_DATABASE_URL` ليشيرا إلى قاعدة PostgreSQL محلية فارغة ومخصصة للاختبار فقط. لا تستخدم بيانات الإنتاج.
5. أدخل قيمة عشوائية قوية وخاصة لـ `BETTER_AUTH_SECRET`. لتوليدها بعد تثبيت Node استخدم:
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`
6. افتح Terminal ونفّذ:
   ```powershell
   corepack enable
   corepack prepare pnpm@12.3.4 --activate
   pnpm install --frozen-lockfile
   ```
7. أنشئ Prisma Client:
   `pnpm run db:generate`
8. افحص حالة migrations:
   `pnpm run db:status`
9. على قاعدة الاختبار المحلية الفارغة فقط، طبّق migrations:
   `pnpm run db:deploy`
10. نفّذ فحص TypeScript:
    `pnpm run typecheck`
11. شغّل الخادم:
    `pnpm run dev`
12. افتح `http://localhost:3000`.

## ملاحظة حول ملفات البيئة
استخدم ملف `.env` وليس `.env.local` وحده؛ Prisma CLI يقرأ `.env`، وNext.js يقرأه أيضاً. يجب توفير `DATABASE_URL` و`PRISMA_DATABASE_URL` قبل تثبيت الحزم لأن خطوة postinstall تولّد Prisma Client.

## نتيجة التحقق الآلي
نجح GitHub Actions على قاعدة PostgreSQL مؤقتة ونظيفة في تثبيت الحزم وتوليد Prisma Client وتطبيق جميع migrations والفحص الثابت وTypeScript وبناء Next.js. لا يثبت ذلك أن أي فرع Neon أو قاعدة بيانات أخرى مطابقة للمخطط.

## تحذير قاعدة البيانات
- لا تستخدم قاعدة Neon الإنتاجية.
- لا تستخدم `pnpm run db:push` أو `pnpm run db:migrate`.
- لا تطبق migrations على فرع `chm-sfd-test-dev` أو أي قاعدة Neon أخرى قبل فحص مستقل وموافقة صريحة.
- لا تعتبر نجاح البناء دليلاً على نجاح تسجيل الدخول أو حفظ البيانات في كل الوحدات.

## حماية الأسرار
احتفظ بملف `.env` على جهازك فقط. لا ترفع مفاتيح Google أو كلمات المرور أو روابط قواعد البيانات إلى GitHub، ولا ترسل ملف `.env` في المحادثات أو البريد.
