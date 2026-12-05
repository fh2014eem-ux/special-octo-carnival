# تشغيل نسخة CHM-SFD للاختبار المحلي على Windows + Visual Studio Code

> هذه نسخة مصدر اجتازت فحوصات البناء وTypeScript في CI. لا تُعد بعد نسخة تشغيل إنتاجية معتمدة؛ توجد أعمال متبقية في توحيد المصادقة والبيانات واختبارات قاعدة البيانات.

## المتطلبات
- Windows 10/11
- Node.js 24 LTS
- Visual Studio Code
- اتصال إنترنت لتثبيت الحزم
- قاعدة بيانات محلية أو فرع Neon مخصص للاختبار فقط

## التثبيت
1. فك ضغط ZIP إلى مجلد مستقل.
2. افتح المجلد في Visual Studio Code.
3. افتح Terminal من قائمة Terminal.
4. فعّل Corepack:
   `corepack enable`
5. فعّل إصدار pnpm المحدد بالمشروع:
   `corepack prepare pnpm@12.3.4 --activate`
6. ثبّت الحزم من ملف القفل:
   `pnpm install --frozen-lockfile`
7. انسخ `.env.example` إلى `.env.local`.
8. أدخل بيانات PostgreSQL محلية أو فرع Neon معزول للاختبار فقط، وقيمة عشوائية قوية لـ `BETTER_AUTH_SECRET`.
9. أنشئ Prisma Client:
   `pnpm run db:generate`
10. افحص حالة migrations:
    `pnpm run db:status`
11. على قاعدة الاختبار المحلية/المعزولة فقط، طبّق migrations المعتمدة:
    `pnpm run db:deploy`
12. نفّذ فحص TypeScript:
    `pnpm run typecheck`
13. شغّل الخادم:
    `pnpm run dev`
14. افتح `http://localhost:3000`.

## نتيجة التحقق الآلي
نجح GitHub Actions على قاعدة PostgreSQL مؤقتة ونظيفة في تثبيت الحزم وتوليد Prisma Client وتطبيق جميع migrations والفحص الثابت وTypeScript وبناء Next.js. لا يثبت ذلك أن قاعدة Neon الموجودة مطابقة للمخطط.

## تحذير مهم بشأن قاعدة البيانات
- لا تستخدم قاعدة Neon الإنتاجية في هذا الاختبار.
- لا تستخدم `pnpm run db:push` أو `pnpm run db:migrate`.
- استخدم `pnpm run db:deploy` فقط على قاعدة اختبار محلية/معزولة بعد التأكد من أن `.env.local` يشير إليها.
- لا تطبق migrations على فرع Neon الحالي أو الإنتاج قبل مراجعة مخططه وأخذ نسخة احتياطية وموافقة مستقلة.
- لا تعتبر نجاح البناء دليلاً على نجاح تسجيل الدخول أو حفظ البيانات.

## حماية الأسرار
- احتفظ بملف `.env.local` على جهازك فقط.
- لا ترفع مفاتيح Google أو كلمات المرور أو روابط قواعد البيانات إلى GitHub.
- لا ترسل ملف `.env.local` في المحادثات أو البريد.
