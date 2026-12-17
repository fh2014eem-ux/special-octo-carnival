# تقرير المصالحة بين Prisma وPostgreSQL — CHM-SFD

تاريخ الفحص: 2026-12-17  
فرع الأساس: `preview/fix-login-username-case`  
فرع المراجعة: `chm-reconcile-schema-2026-12-17`

## الغرض والنطاق

هذه مراجعة قراءة فقط لمخطط Prisma في GitHub، ومخطط قاعدة الاختبار المحلية `chm_sfd_local_test` الذي زوّدنا المستخدم بتفريغه البنيوي `schema-only.sql` ونتائج `\d`. لا تتضمن هذه الوثيقة تنفيذ migrations أو تعديل قاعدة بيانات أو إعدادات Neon/Vercel.

## قرارات سابقة ملزمة

- الاستمرار في النظام الحالي، لا إعادة البناء من الصفر.
- عدم تعديل `main` أو ترقية الإنتاج دون الاختبارات والموافقة.
- ملف المواقع وملف المشاريع ملفان مستقلان؛ لا دمج ولا تعديل للأصلين.
- الاحتفاظ بـNeon `neon-cyan-car` دون حذف أو تعديل.
- عدم تطبيق أي تغيير على Neon أو الإنتاج قبل مراجعة المخطط والنسخ الاحتياطي واعتماد المستخدم.
- اعتماد العربية وRTL، وإبقاء الملفات والمجلدات البرمجية بأسماء إنجليزية.
- النسخة التي نجح المستخدم في تسجيل الدخول إليها مرتبطة بفرع `preview/fix-login-username-case`، لذا اتخذناها نقطة الفحص الحالية، لا دليلاً على اكتمال النظام.

## الأدلة المتاحة

### مخطط Prisma في الفرع

ملف `prisma/schema.prisma` يحتوي حالياً سبعة نماذج فقط:

1. `User`
2. `ComplaintOperation`
3. `FieldAwareness`
4. `FieldBox`
5. `BoxOpeningMinute`
6. `InventoryItem`
7. `AuditLog`

### جداول قاعدة الاختبار المحلية

أظهر ملف `schema-only.sql` المرفوع بتاريخ 17 ديسمبر 2026 وجود **20 جدولاً إجمالاً**: 19 جدول تطبيق (تشغيلي/مرجعي/مصادقة) بالإضافة إلى `_prisma_migrations` الخاصة ببيانات Prisma الوصفية. لا ينبغي عدّ جدول migrations ضمن نماذج التطبيق.

- `ComplaintOperation`
- `ComplaintOperationAttachment`
- `AuditLog`
- `FieldAwareness`
- `FieldBox`
- `FieldBoxAttachment`
- `FieldMonitoringVisit`
- `FieldMonitoringAttachment`
- `BoxOpeningMinute`
- `BoxOpeningMinuteAttachment`
- `InventoryItem`
- `user`
- `account`
- `session`
- `verification`
- `chm_reference_locations`
- `chm_reference_projects`
- `chm_reference_categories`
- `chm_reference_imports`
- `_prisma_migrations`

إذن توجد 19 طاولة تطبيقية مقابل 7 نماذج Prisma حالية، مع اختلافات أعمدة حتى في النماذج المشتركة. هذه مقارنة عددية أولية وليست دليلاً على أن كل نموذج يقابل جدولاً واحداً بالضرورة.

## فجوات حرجة مؤكدة

### 1. نموذج المستخدم والمصادقة

نموذج `User` في Prisma الحالي يتوقع `password` و`name`، بينما جدول `public.user` الذي فُحص محلياً يتضمن حقول Better Auth مثل `emailVerified` و`image` و`displayUsername`، ولا يظهر فيه عمود `password`، كما أن بيانات الاعتماد ترتبط بجدول `account`.

يجب حسم التصميم: إما جعل Better Auth المصدر الوحيد لهوية المستخدم والجلسات مع ربط بيانات الفرع والدور عبر حقول/جدول ملف شخصي متوافق، أو اعتماد فصل موثق. يمنع إضافة كلمات مرور يدوية أو تخزينها نصياً أو استيرادها من Excel.

### 2. نموذج ComplaintOperation

جدول PostgreSQL المحلي يتضمن حقولاً وعلاقات مثل `createdById` و`assignedToId` وحقول الرد والمتابعة والملاحظات، مع مفاتيح أجنبية إلى `user`. نموذج Prisma الحالي في GitHub لا يمثل كل هذه الحقول والعلاقات. كما يجب التأكد من توافق أسماء الحقول وحالة الأحرف والأنواع والتواريخ قبل توليد أي Migration.

### 3. المرفقات

توجد جداول مستقلة للمرفقات في قاعدة الاختبار، بينما لا توجد نماذج مقابلة لها في مخطط Prisma الحالي. يجب فحص سياسة تخزين الملفات، والحدود، والصلاحيات، وربط المرفق بالمرحلة والعملية قبل تصميم النموذج الموحد.

### 4. المتابعة الميدانية

جدولا `FieldMonitoringVisit` و`FieldMonitoringAttachment` موجودان في قاعدة الاختبار ولا يقابلهما نموذج Prisma في الفرع الحالي.

### 5. البيانات المرجعية

توجد جداول مستقلة للمواقع والمشاريع والتصنيفات وسجل الاستيراد. لا توجد نماذج Prisma مقابلة لها حالياً. يجب ربطها بمصدري Excel الرسميين المستقلين مع سجل مزامنة منفصل ومنع التكرار، وعدم تغيير الملفين الأصليين.

### 6. طبقة البيانات وواجهات API

في الملفات التي فُحصت:
- `app/api/complaints/[id]/route.ts` يستدعي `getComplaint(id)` و`updateComplaint(id, input)` بما يطابق توقيعات `lib/data.ts` التي تمت قراءتها؛ لذلك لا نثبت الادعاء السابق عن اختلاف عدد المعاملات في هذين المسارين.
- `lib/data.ts` ما زال يسمح بمخزن الذاكرة في بيئة غير Production عند غياب قاعدة البيانات.
- `lib/store.tsx` ما زال يخزن العمليات والوحدات والمستخدمين في `localStorage`، ويحتوي تحققاً محلياً من كلمة المرور وتخزين جلسة محلية. هذا لا يصلح كمصدر تشغيل نهائي أو كحد أمني.
- Better Auth يستخدم `pg.Pool`، بينما البيانات التشغيلية تستخدم Prisma؛ يجب توثيق وفحص هذا الفصل وعدم افتراض أنهما متعارضان تلقائياً، لكن يجب ضمان تطابق المخطط والاتصال.


## تفاصيل المطابقة المستخرجة من schema-only.sql

المصدر: ملف المستخدم `schema-only.sql` (PostgreSQL 19.0، قاعدة `chm_sfd_local_test`). هذا الملف يثبت بنية الجداول والقيود والفهارس، لكنه لا يحتوي على صفوف البيانات.

### جداول التطبيق التسعة عشر

- التشغيل: `ComplaintOperation`, `AuditLog`, `FieldAwareness`, `FieldBox`, `BoxOpeningMinute`, `FieldMonitoringVisit`, `InventoryItem`.
- المرفقات: `ComplaintOperationAttachment`, `FieldBoxAttachment`, `BoxOpeningMinuteAttachment`, `FieldMonitoringAttachment`.
- المصادقة: `user`, `account`, `session`, `verification`.
- المراجع: `chm_reference_locations`, `chm_reference_projects`, `chm_reference_categories`, `chm_reference_imports`.
- بيانات Prisma الوصفية (ليست جدول تطبيق): `_prisma_migrations`.

### اختلافات النماذج السبعة الحالية عن الجداول المحلية

1. `User`: Prisma الحالي يحتوي حقل `password` على نموذج المستخدم، بينما جدول `public.user` لا يحتويه. كلمة مرور Better Auth محفوظة في `account.password`. كما أن Prisma يجعل `email` اختيارياً ولا يعرّف `emailVerified` و`image` و`displayUsername`، بينما الجدول المحلي يجعل البريد إلزامياً ويحتوي هذه الحقول. Prisma لا يعرّف نماذج `Account` و`Session` و`Verification` وعلاقاتها.
2. `ComplaintOperation`: الجدول المحلي يحتوي حقولاً غير موجودة في Prisma الحالي: `branch`, `createdById`, `additionalData`, `minutesNo`, `responseMessage`. كما أن Prisma الحالي لا يعرّف علاقة المنشئ `createdBy`، ولا علاقة المرفقات. الجدول المحلي يملك مفاتيح أجنبية من `assignedToId` و`createdById` إلى `user.id`.
3. `FieldAwareness`: الجدول المحلي يحتوي `details` من نوع JSONB، و`hasBox` و`boxCount` و`requestKey)، وهي غير ممثلة في نموذج Prisma الحالي. كما أن `requestKey` عليه فهرس فريد.
4. `FieldBox`: الجدول المحلي يحتوي بيانات عدد الصناديق والحالة ومسؤولي الفتح والتسليم والقطاع والوحدة والممول وسبب عدم التركيب وحقول المصدر/منع التكرار؛ هذه الحقول غير موجودة في نموذج Prisma الحالي. يوجد FK من `sourceAwarenessId` إلى `FieldAwareness.id`، وفهارس فريدة/عادية على مفاتيح الصندوق والمصدر.
5. `BoxOpeningMinute`: الجدول المحلي يحتوي `minutesDate`, `totalDocuments`, `delayStatus`, `deliveredBy`, `deliveryMethod`, `deliveryDelayReason`, `openingDelayReason`, `submittedVia` غير الموجودة في نموذج Prisma الحالي. يوجد FK من `boxNumber` إلى `FieldBox.boxNumber)، وفهرس فريد على `minuteNumber`.
6. `InventoryItem`: الحقول الأساسية متقاربة في الاسمين والأنواع، لكن يجب إبقاء مطابقة القيود والافتراضيات والتوقيتات ضمن مراجعة schema النهائية.
7. `AuditLog`: الحقول الأساسية متقاربة، لكن `operationId` ليس عليه FK في SQL المرفوع؛ لا تضف FK تلقائياً قبل التحقق من سلوك السجل والاحتفاظ به عند حذف/أرشفة العملية.

### النماذج والجداول التي لا يقابلها نموذج Prisma حالياً

- المرفقات الأربع، وجميعها تستخدم `bytea` لمحتوى الملف، ولكل منها علاقة/مفتاح ربط كما في SQL.
- `FieldMonitoringVisit` و`FieldMonitoringAttachment`.
- جداول المراجع الأربعة: المواقع والمشاريع والتصنيفات وسجل الاستيراد.
- جداول Better Auth الثلاثة `account`, `session`, `verification` بالإضافة إلى الحاجة إلى مواءمة نموذج `User` نفسه.

### قيود وفهارس يجب الحفاظ عليها عند إعداد المخطط

- `ComplaintOperation.operationNumber` فريد، ومؤشر فرعي `branch, createdAt`.
- `BoxOpeningMinute.minuteNumber` فريد، و`boxNumber` مرتبط بـ`FieldBox.boxNumber` مع ON DELETE RESTRICT.
- مرفقات الشكوى ومحضر الصندوق والزيارة الميدانية مرتبطة بسجلاتها مع ON DELETE CASCADE.
- مرفقات الصندوق مرتبطة بـ`FieldBox.boxNumber` مع ON DELETE CASCADE.
- `FieldBox.sourceAwarenessId` مرتبط بـ`FieldAwareness.id` مع ON DELETE SET NULL.
- `user.email` و`user.username` فريدان؛ `session.token` فريد.
- جداول المواقع والمشاريع والتصنيفات لها مفاتيح أساسية نصية، وسجل الاستيراد له UUID افتراضي.
- لا يوجد في الملف FK من العمليات إلى مراجع المواقع/المشاريع/التصنيفات؛ لا ننشئ هذه العلاقات كقيود صلبة قبل الاتفاق على سياسة تحديث/تعطيل المراجع.

### قرار المصادقة

بما أن `lib/auth.ts` يهيئ Better Auth باستخدام `pg.Pool` ويدعم email/password، فالتصميم المرجح هو إبقاء Better Auth مالكاً لجداول `user/account/session/verification`، وتمثيلها في Prisma فقط إذا كان هناك احتياج واضح لقراءة/كتابة هذه الجداول من Prisma وبـ`@@map` و`@map` دقيقين. لا يجوز تكرار حقل كلمة المرور في `User` أو إنشاء مصادقة موازية في الواجهة. يلزم فحص إعدادات Better Auth الإضافية قبل اعتماد أسماء/حقول النماذج النهائية.

## بيانات الصفوف الحالية — لا تعني اكتمال الاستيراد

حسب نتائج المستخدم السابقة:
- `ComplaintOperation`: 0
- `ComplaintOperationAttachment`: 0
- `AuditLog`: 0
- `user`: 1
- `FieldBox`: 0
- `FieldMonitoringVisit`: 0
- `chm_reference_locations`: 0
- `chm_reference_projects`: 0
- `chm_reference_categories`: 0
- `chm_reference_imports`: 0

لا يتم استيراد أي بيانات مرجعية أو تشغيلية قبل إكمال خريطة الأعمدة والتحقق من الملفات والمفاتيح والتكرارات.

### حالة ملفات Migrations في GitHub

- جرى فحص محتويات مجلد `prisma` على فرع المراجعة، وظهر فيه `schema.prisma` فقط.
- طلب محتويات `prisma/migrations` أعاد 404 على فرع المراجعة وعلى فرع تسجيل الدخول `preview/fix-login-username-case`. لذلك لا توجد ملفات migrations مرئية في هذين الفرعين وفق واجهة GitHub الحالية.
- وجود جدول `_prisma_migrations` في schema-only.sql يثبت وجود جدول بيانات migrations في قاعدة الاختبار، لكنه لا يكشف أسماء/صفوف migrations المطبقة؛ لأن الملف بنيوي فقط ولا يتضمن INSERTs.
- لا نستنتج أن القاعدة بلا migrations، ولا ننفذ `migrate dev` أو `migrate deploy` أو `db push` قبل الحصول على قائمة الصفوف من النسخة المحلية أو من اتصال قراءة آمن بالقاعدة المقصودة.

## نتيجة المراجعة

**الحالة: غير جاهز لتطبيق Migration أو ربط الإنتاج.**

الأسباب: اختلاف مخطط Prisma عن قاعدة الاختبار، عدم اكتمال تمثيل المصادقة والمرفقات والمتابعة والجداول المرجعية، استمرار اعتماد وحدات الواجهة على `localStorage`، وعدم وجود نتيجة بناء/اختبارات كاملة موثقة في هذا الفحص.

## خطة الإجراء الآمنة التالية

1. استخراج مخطط Prisma الفعلي من قاعدة الاختبار ومقارنته آلياً مع ملف Prisma في الفرع.
2. جرد جميع migrations السابقة وحالة `_prisma_migrations` دون تعديلها.
3. إعداد مصفوفة أعمدة لكل ورقة Excel إلى جدول/حقل/علاقة/قاعدة تحقق.
4. اعتماد نموذج موحد للمستخدمين والمصادقة يطابق Better Auth والجداول الحالية.
5. إعداد مخطط Prisma مرشح ومراجع، ثم توليد SQL migration للمراجعة فقط.
6. تطبيق التغيير على نسخة اختبار معزولة فقط بعد مراجعة النسخة الاحتياطية واعتماد المستخدم.
7. نقل بيانات الوحدات تدريجياً من `localStorage` إلى APIs محمية، مع عزل الفرع على الخادم وسجل تدقيق.
8. تشغيل `pnpm install --frozen-lockfile` و`pnpm exec prisma generate` و`pnpm run typecheck` و`pnpm run build` وتوثيق المخرجات الفعلية.
9. اختبار Preview وظيفياً قبل أي قرار نشر.

## ما لم يتم تنفيذه

- لا تعديل على `main`.
- لا تعديل على قاعدة الاختبار المحلية.
- لا تغيير على أي مشروع Neon.
- لا migrations ولا `db push`.
- لا استيراد Excel.
- لا تعديل على Vercel أو متغيرات البيئة.
