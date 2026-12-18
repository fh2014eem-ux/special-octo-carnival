# نظام الشكاوى والبلاغات CHM-SFD

نظام قائم لإدارة الشكاوى والبلاغات والعمليات، بواجهة عربية واتجاه RTL، مبني على Next.js وPrisma وPostgreSQL. هذا المستودع هو مصدر العمل للفرع المعزول:

`chm-ui-implementation-pass1-2026-12-17`

> **تنبيه مهم:** لا تستخدم تعليمات التشغيل القديمة التي تعتمد `npm install` أو `db:push` أو مخزن الذاكرة. اتبع هذا الملف و`RUN_ON_WINDOWS.md`. لا توصل الاختبارات المحلية بقاعدة Neon أو الإنتاج.

## المتطلبات

- Windows 10/11.
- Node.js 20.9 أو أحدث (يُستخدم Node.js 22 في CI).
- Corepack مع pnpm 12.3.4، وهو الإصدار المحدد في `package.json`.
- Visual Studio Code.
- PostgreSQL محلي منفصل للاختبار.
- Better Auth ومتغيرات البيئة اللازمة للتشغيل المحلي.

## التشغيل والتحقق المحلي

1. فك ضغط نسخة المشروع في مجلد مستقل.
2. افتح المجلد في Visual Studio Code.
3. انسخ `.env.example` إلى `.env.local` وأدخل إعدادات المصادقة واتصال PostgreSQL المحلي.
4. تأكد أن `DATABASE_URL` يشير إلى `localhost` أو `127.0.0.1` فقط.
5. افتح PowerShell من مجلد المشروع ونفّذ:

```powershell
corepack enable
corepack prepare pnpm@12.3.4 --activate
pnpm install --frozen-lockfile
pnpm run verify:local
```

يقوم `verify:local` بالتحقق من أن قاعدة البيانات محلية فقط، ثم ينفذ Prisma validate وgenerate، وفحص TypeScript، والفحص الساكن، وبناء Next.js للإنتاج. يحفظ سجلاً داخل `artifacts`.

بعد إعداد قاعدة الاختبار المحلية وتطبيق migrations المعتمدة عليها يدوياً فقط، يمكن تشغيل:

```powershell
pnpm dev
```

ثم فتح `http://localhost:3000`.

راجع `RUN_ON_WINDOWS.md` للتعليمات التفصيلية.

## قاعدة البيانات والترحيلات

- مصدر البيانات النهائي هو PostgreSQL عبر Prisma؛ لا تعتمد على `memory-store` لتخزين بيانات تشغيلية.
- يستخدم النظام Better Auth للجلسات، وتتحقق واجهات API من هوية المستخدم وصلاحياته ونطاق فرعه.
- migrations محفوظة في `prisma/migrations`.
- لا تشغّل `prisma db push` ولا `prisma migrate deploy` على Neon أو الإنتاج كخطوة تجريبية.
- راجع كل migration واختبرها على قاعدة محلية أو فرع Neon مؤقت مستقل قبل اعتمادها.
- لا تُجرى أي تغييرات على `main` أو قاعدة الإنتاج أو Vercel ضمن مسار الاختبار الحالي.

## مسارات API ذات الصلة

### العمليات

| الطريقة | المسار | الوظيفة |
|---|---|---|
| GET | `/api/operations/:id` | قراءة تفاصيل العملية ضمن نطاق الصلاحية |
| PATCH | `/api/operations/:id` | تحديث المعالجة والإغلاق مع التحقق والتدقيق |
| GET | `/api/operations/:id/attachments/:attachmentId` | تنزيل مرفق محمي |

### الإحالات والمعنيون بالرد

| الطريقة | المسار | الوظيفة |
|---|---|---|
| GET | `/api/operations/:id/referrals` | قراءة سجل الإحالات والمعنيين والمرفقات |
| POST | `/api/operations/:id/referrals` | إنشاء إحالة وإضافة المعنيين الأوليين |
| PATCH | `/api/operations/:id/referrals/:referralId` | تحديث الحالة والرد والقرار والموعد |
| POST | `/api/operations/:id/referrals/:referralId/respondents` | إضافة معني بالرد |
| PATCH | `/api/operations/:id/referrals/:referralId/respondents` | تفعيل أو إيقاف تكليف معني بالرد دون حذف تاريخه |
| POST | `/api/operations/:id/referrals/:referralId/attachments` | رفع مرفق PDF/JPG/PNG بحد أقصى 8 ميجابايت |

جميع مسارات الإحالات تتطلب جلسة مستخدم وصلاحية إدارة الشكاوى، وتقيّد الوصول بنطاق الفرع، وتسجل الإجراءات في `AuditLog`.

## التحقق الآلي

GitHub Actions على فرع العمل يشغّل:

1. تثبيت الاعتماديات باستخدام `pnpm install --frozen-lockfile`.
2. `prisma validate`.
3. توليد Prisma Client.
4. `tsc --noEmit`.
5. `next build`.

نجاح CI لا يغني عن اختبارات HTTP الفعلية بحسابات من فرعين، ولا عن اختبار migration على قاعدة اختبار منفصلة، ولا عن اختبار التشغيل على جهاز Windows.

## توثيق المشروع

- `RUN_ON_WINDOWS.md`: إعداد وتشغيل النظام على Windows.
- `docs/IMPLEMENTATION-STATUS-AND-API-GAPS.md`: حالة التنفيذ والفجوات المعروفة.
- `docs/EXCEL-DATA-DICTIONARY-AND-PRISMA-MAPPING.md`: قاموس Excel ومواءمة البيانات.
- `docs/OPERATIONS-ENDPOINT-AUDIT.md`: تدقيق مسارات العمليات.
- `docs/REFERRAL-WORKFLOW-VERIFICATION-PLAN.md`: سيناريوهات التحقق من الإحالات.

## حالة التسليم

هذه ليست بعدُ حزمة ZIP نهائية معتمدة للاستخدام التشغيلي. يلزم قبل التسليم:

- نجاح CI على أحدث commit يتضمن جميع التعديلات.
- اختبار migrations على قاعدة اختبار مؤقتة.
- اختبارات HTTP وصلاحيات الفروع ورفع/تنزيل المرفقات.
- فحص وتشغيل محلي كامل على Windows.
- إعداد ZIP نظيف دون `node_modules` أو أسرار أو ملفات بيئة.
- اختبار المستخدم للنسخة المحلية قبل أي نشر على Vercel.


### استقبال المستفيدين العام

في Production، يتطلب مسار استقبال الشكاوى العامة متغير الخادم `CHM_PUBLIC_INTAKE_BRANCH`. لا يقبل النظام اسم الفرع من المستفيد، ويتحقق من أن الفرع المضبوط مرتبط بحساب مستخدم نشط. إذا لم يُضبط الفرع أو لم يكن صالحاً، يوقف الاستقبال برسالة خدمة غير مهيأة بدلاً من إسناد الشكوى تلقائياً إلى «الإدارة العامة».

هذا إعداد مؤقت لفرع استقبال واحد فقط، وليس بديلاً عن خريطة التوجيه الجغرافي المعتمدة من المحافظة إلى الفرع. لا تفعّله قبل تحديد الفرع المسؤول. تبقى خريطة المحافظات والفروع ونموذج اختيار المحافظة ضمن الأعمال المطلوبة قبل تشغيل بوابة المستفيدين على نطاق متعدد الفروع.
