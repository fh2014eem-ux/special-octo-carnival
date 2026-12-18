# تقرير فحص Neon وVercel ونتائج التشغيل — 2026-12-18

## حدود الفحص
هذا الفحص قراءة فقط. لم تُنفذ أي أوامر كتابة على Neon، ولم تُعدّل متغيرات Vercel، ولم يُنشر إلى Production، ولم يُلمس main.

## GitHub وCI
- الفرع: `chm-ui-implementation-pass1-2026-12-17`.
- آخر commit عند إعداد هذا التقرير: `a45c732b43572599f62a79f6dc1fbb903fdc5219`.
- تشغيل CI السابق `50340269388` على commit `5a00a0ad3b7fbcde02a079cbd850aef8d75a03b1` نجح بجميع خطواته: تثبيت pnpm، Prisma validate/generate، قاعدة PostgreSQL مؤقتة، فحص حراس API، تدقيق مستهلكي Store، TypeScript، Next build، HTTP smoke.
- لا يوجد تشغيل Actions مرتبط بآخر commitين `b033148...` و`a45c732...` حتى وقت الفحص. الكتابة عبر GitHub Contents API لم تُنتج تشغيل push ظاهرًا؛ لذلك لا يُنسب نجاح CI إلى إصلاح التصنيف أو إلى تقرير القاموس.
- Vercel أنشأ Preview بحالة READY للـ commit `a45c732...`، ورابطه: https://special-octo-carnival-1ayy-m9giuoihi-fh2014eem-7974.vercel.app . حالة READY دليل بناء/نشر فقط وليست اختبار قبول وظيفياً.

## Neon: المشروع والبيئات
- تم العثور فعلياً على مشروع Neon باسم `chm-sfd-production`، project id `lively-term-37478992`، في منطقة `aws-us-east-1`.
- الفرع الأساسي `main` هو الفرع primary/default المرتبط بتكامل Vercel؛ لم تُنفذ عليه أي كتابة.
- يوجد فرع اختبار باسم `chm-sfd-full-runtime-test-2026-12-18`، id `br-divine-cell-bcsc3uph`، وهو فرع غير افتراضي، حالته ready.
- قاعدة البيانات في كلا الفرعين اسمها `neondb`.

## مقارنة بنية قاعدة البيانات (قراءة فقط)
- الفرع الأساسي `main` يحتوي حالياً على 4 جداول فقط: `chm_reference_categories`, `chm_reference_imports`, `chm_reference_locations`, `chm_reference_projects`.
- فرع `chm-sfd-full-runtime-test-2026-12-18` يحتوي 21 جدولاً، من ضمنها جداول Better Auth والعمليات والإحالات والتوعية والصناديق والمخزون.
- لا يوجد جدول `public._prisma_migrations` في فرع الاختبار عند فحص `to_regclass`.
- فرع الاختبار لا يعكس كل نماذج Prisma الحالية؛ من الجداول الغائبة وفق المقارنة: `BoxOpeningMinuteAttachment`, `FieldMonitoringVisit`, `FieldMonitoringAttachment`. لذلك لا يمكن اعتباره قاعدة مطابقة للمخطط الحالي أو بيئة قبول كاملة حتى الآن.
- هذا يفسر ضرورة إكمال baseline/migration plan واختباره على فرع مؤقت جديد قبل أي تطبيق على الفرع الأساسي.

## Vercel: متغيرات البيئة
- المشروع: `special-octo-carnival-1ayy`.
- متغيرات قاعدة البيانات العامة موجودة بنطاقي Preview وProduction (منها `DATABASE_URL` و`POSTGRES_PRISMA_URL`)؛ لم تُقرأ أو تُعرض أي قيمة سرية.
- `BETTER_AUTH_SECRET` العام الموجود حالياً يستهدف Production فقط. لم تظهر نسخة branch-scoped لهذا المتغير على الفرع الحالي `chm-ui-implementation-pass1-2026-12-17`. لذلك يجب إعداد سر Preview مستقل/مناسب قبل اختبار جلسات Better Auth على Preview.
- لا توجد متغيرات بيئة مرتبطة مباشرة باسم فرع العمل الحالي في نتيجة الفحص؛ إعدادات DB الحالية موروثة من المتغيرات العامة، ويجب تأكيد أنها تشير إلى فرع اختبار غير إنتاجي قبل أي اختبار يكتب بيانات.
- رُصدت علامة Vercel الأمنية `readable-secret` على متغير `GMAIL_APP_PASSWORD` لفرع Preview قديم `chm-final-ui-requirements-2026-11-26`. لم نقرأ قيمته أو نغيره. يُوصى بمراجعة إعداد ذلك السر وتدويره إذا كان لا يزال صالحاً.

## المصادقة واختبارات API
- ملف `lib/auth.ts` يربط Better Auth بـ PostgreSQL `pg.Pool`، ويستخدم username plugin وحقول role/branch/active الإضافية، مع تعطيل التسجيل العام.
- `getAuthenticatedUser` يتحقق من الجلسة ويمنع المستخدم inactive؛ صلاحيات الدور تُطبق في بعض المسارات عبر guards.
- فحص API الحالي `verify-api-route-guards.mjs` فحص نصي ثابت يبحث عن وجود دوال حراسة/جلسة، وليس اختباراً سلوكياً لصلاحيات كل دور وفرع.
- HTTP smoke الحالي يثبت فقط: الصفحة الرئيسية 200، وواجهتا complaints/reference-data تعيدان 401 دون جلسة، واستقبال الشكاوى العامة يعيد 503 عند غياب فرع الاستقبال.
- لم يُنفذ بعد اختبار جلسة Better Auth حقيقية أو اختبارات عزل الفروع/الدور/الحساب غير النشط. وجود Test Utils في الحزمة لا يعني أن هذه الاختبارات تمت.

## تصحيح برمجي محدود
- تم تعديل `lib/data.ts` على فرع العمل بحيث يقرأ حقل تصنيف الشكوى من `ComplaintOperation.primaryCategory` ويستخدم الحقل نفسه في التصفية، بدلاً من استخدام `type` الذي يمثل نوع العملية.
- commit الإصلاح: `a45c732b43572599f62a79f6dc1fbb903fdc5219`.
- لم يصل CI إلى هذا commit حتى وقت إعداد التقرير؛ يجب تشغيله والتحقق منه قبل اعتماد الإصلاح.

## الخطوات التالية الآمنة
1. إعداد تشغيل CI على آخر commit والتحقق من نتيجة TypeScript/build/HTTP smoke.
2. تحديد فرع Neon اختبار جديد أو استخدام فرع اختبار مخصص بعد التحقق من حالته، ثم بناء baseline ومقارنة schema دون لمس `main`.
3. إعداد `BETTER_AUTH_SECRET` لبيئة Preview الحالية بطريقة آمنة، والتحقق من أن `DATABASE_URL` و`PRISMA_DATABASE_URL` تشير إلى فرع اختبار غير إنتاجي.
4. بناء اختبار Better Auth test-only فعلي: مدير نظام، مدير فرع، فرع آخر، حساب inactive، وبدون جلسة، مع اختبار منع الوصول العابر للفروع.
5. استكمال تصميم النماذج الناقصة في مصفوفة Excel قبل كتابة migrations.
6. عدم بدء استيراد Excel حتى إتاحة ملفي Excel المستقلين والتحقق من محتواهما ومفاتيحهما.
7. إبقاء `main` وNeon primary وVercel Production دون تغيير إلى أن تنجح الاختبارات ويُعتمد النشر صراحةً.
