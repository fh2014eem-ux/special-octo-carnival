# CHM-SFD — Implementation audit and next repair pass

Date: 2026-12-19  
Target branch: `chm-ui-implementation-pass1-2026-12-17`  
Scope: read-only source review; no database, Neon, Vercel Production, or `main` changes.

## Confirmed source findings

### 1. Better Auth / database schema alignment

- `lib/auth.ts` configures Better Auth with the PostgreSQL `pool` exported by `lib/db/index.ts` and enables the `username()` plugin.
- `lib/db/schema.ts` defines the Better Auth `user` table without the plugin fields `username` and `displayUsername`, and without the application's additional user fields `role`, `branch`, and `active`.
- `prisma/schema.prisma` does define those five fields on `User`.
- This is a confirmed source-level schema drift. It is not, by itself, proof that the live PostgreSQL database is missing those columns. Before any schema change, inspect the Preview/test database catalog read-only and compare it with both ORM declarations.
- The current runtime passes a raw `pg.Pool` to Better Auth, while the Drizzle `db` export is not passed to Better Auth. Keep this distinction explicit; changing the Drizzle schema alone will not repair a missing column in PostgreSQL.
- No migration, `db:push`, or production write is authorized by this audit.

### 2. Sidebar contains placeholder identity and counters

- `components/dashboard/app-sidebar.tsx` displays a hard-coded user identity (`المشرف العام`, `admin@complaints.org`) and fixed numeric badges (`5`, `2`).
- These values must not be presented as authenticated user details or live counts. Replace them with the actual server/session user and database-derived counts, or omit them when unavailable.
- The sidebar currently has no sign-out control. Add sign-out through the project's actual Better Auth client/session flow; do not invent a route or rely on a client-only visual logout.

### 3. Field-awareness form contains demonstration defaults

- `app/(main)/field-activities/page.tsx` initializes several fields with example people, telephone numbers, dates, places, quantities, and sample session/team/committee rows.
- These are demonstration values and can be accidentally submitted as operational records. Replace sample records and sample dates/names with empty initial values and explicit user entry. Retain legitimate structural defaults only where they cannot be mistaken for real data.
- Preserve draft storage only as a browser-local draft; final records must continue to be saved through the protected API.

### 4. Field monitoring form is incomplete

- `app/(main)/monitoring/page.tsx` currently captures one date, location, team/officer, and result. It does not expose a visit date range, visit objective, or report/image attachments as required by the approved workflow.
- Extend the form and API contract together. Do not add UI-only fields that are not persisted.

### 5. Complaint-box screen still exposes broad search

- `app/(main)/complaint-boxes/page.tsx` has a shared search field labelled for box/minute/project. The approved requirement is to remove general search from the complaint-box and opening-minute pages.
- Remove it only after confirming the intended targeted filters and preserving the ability to select a registered box for an opening minute.
- The minute selection summary should explicitly show source type and box count; the current summary only shows box number and project.

## Required repair order

1. Read the current branch head and inspect the matching API handlers and Prisma models for auth, field-awareness, monitoring, boxes, and opening minutes.
2. Perform read-only catalog checks against the isolated Preview/test database. Confirm the actual `user` table columns and Better Auth username plugin schema before deciding whether code or a migration is needed.
3. Align the Drizzle declaration with the actual persisted auth schema, or remove unused duplicate declarations only after checking all imports. Do not assume this alone fixes database validation.
4. Replace placeholder sidebar identity/counts and wire sign-out to the established Better Auth client/session API.
5. Remove demonstration records/defaults from the field-awareness form.
6. Extend monitoring persistence and API validation for visit range, team, objective, report, and attachments.
7. Update field-awareness to support multiple boxes in one report with stable report-to-box linkage and idempotent/atomic persistence.
8. Add the manual-box fallback, display source/count in opening-minute selection, and remove the prohibited broad search.
9. Run typecheck, Prisma validation/generate, build, CI, then Preview smoke/functional tests. Recheck the exact commit before claiming success.

## Safety and acceptance gates

- Do not touch `main`, Neon Production/default branch, or Vercel Production.
- Do not run schema migrations or import reference data as part of this UI repair pass.
- Do not create a final distributable ZIP until the local runtime/database and workflow acceptance tests pass.
- A successful build or Preview deployment is not evidence that persistence, authentication, branch isolation, or all operational workflows work.

## تحديث التنفيذ — 2026-12-19 (دفعة استكمال واجهة التشغيل)

### تغييرات أضيفت على فرع التطوير
- تجميع إدخال العملية وسجل العمليات تحت محور «إدارة العمليات» في القائمة الجانبية.
- إضافة «طبيعة العملية» (جديدة/مكررة)، والبحث الآمن عن العملية الرئيسة ضمن نطاق الفرع، وربط العملية المكررة بها. يتم حفظ رقم العملية الرئيسة وطبيعة العملية ضمن بيانات العملية الإضافية، مع استجلاب بيانات مقدم العملية والموقع والمشروع من العملية الرئيسة.
- إضافة حقل «بيانات إضافية» بعد ملخص العملية، وإدراجه في تصدير Excel مع طبيعة العملية ورقم العملية الرئيسة.
- توسيع مرشحات سجل العمليات لتشمل قناة الاستقبال والمشروع والفترة الزمنية، وإظهار طبيعة العملية والعملية الرئيسة والمشروع والقناة في الجدول.
- نقل واجهة تحديث المراجع من صفحة التقارير إلى صفحة الإعدادات فقط، وإزالة أدوات الرفع القديمة التي كانت تحفظ نسخة محلية في localStorage.
- استكمال رفع مرفقات تقارير المتابعة الميدانية وتخزينها في PostgreSQL مع صلاحية استرجاع مقيدة بالفرع.
- جعل رقم صندوق الشكاوى يتولد عند اختيار المشروع، وإزالة مربع البحث العام الزائد من شاشة الصناديق، واشتراط مرفق لمحضر الفتح وسبب الرفض عند وجود وثائق مرفوضة، وضبط إجمالي الوثائق ليكون المقبول + المرفوض.
- إضافة معاينة تقرير HTML قابلة للطباعة في المتصفح لمسار PDF؛ هذا ليس ملف PDF مولداً من الخادم ولا يحقق بعد التنزيل المباشر بصيغة PDF.
- توسيع أعمدة تصدير Excel للعمليات بما يشمل بيانات إضافية وحقول المعالجة والرد.

### نقاط تحتاج استكمالاً واختباراً قبل الاعتماد
- لم تنجح بعد دورة TypeScript/Build الأخيرة: رصدت Windows CI نقص attachments في صف المتابعة الذي يضاف مباشرة بعد الحفظ، وتم إصلاحه في commit a053687cab56fc0aafeda338e17212db989d798b. يجب انتظار نتيجة إعادة الفحص على هذا commit وما بعده.
- نشر Vercel الأحدث الذي تم فحصه كان مبنياً على commit أقدم وفشل؛ يجب التحقق من نشر commit a053687 أو أحدث بعد انتهاء البناء.
- لم تُنفذ بعد مراجعة الفرع واعتماد الترحيل، وإعادة العملية للفرع أو لمدخل البيانات، وإدارة إنشاء/إيقاف حسابات المستخدمين.
- لم يُنفذ الإدخال الجماعي بعد.
- لم يُنفذ بعد نظام حالة إرسال الرسائل وربطه بمزود إرسال فعلي.
- الإدارة الميدانية والتوعية لا تزال بحاجة إلى نموذج مراحل متدرجة وربط بيانات المشروع والتقارير المتكررة.
- محاضر الفتح تحتاج قواعد التواريخ الأسبوعية التلقائية وجدولة الأربع فتحات الشهرية، وإكمال معادلتي المطابقة وفق تعريف الوثائق الفعلي، وإظهار نافذة المحضر والتنبيهات لكل صندوق.
- التصدير الربعي Word ما زال ملف HTML باسم DOC وليس DOCX حقيقياً؛ لم يتم التحقق من فتحه في Office 2007/2010/2016.
- لا يوجد حتى الآن مولد PDF أصلي؛ المعاينة الحالية صفحة HTML قابلة للطباعة فقط.
- لم يتم العثور على ملف شعار رسمي في ملفات المستودع المفحوصة؛ لا تُنشأ علامة رسمية بديلة دون أصل معتمد.
- لم يُنفذ استيراد بيانات Excel الفعلية إلى قاعدة اختبار ولم يتم اعتماد مخطط migration أو تطبيق أي migration.
- لم يتم اختبار المصادقة وقاعدة البيانات المركزية واختبارات عزل الفروع وظيفياً على بيانات اختبار واقعية.

تنبيه بيئي: لا migrations ولا db push ولا استيراد إلى Neon Production، ولا تعديل main أو ترقية Vercel Production ضمن هذه الدفعة.

## استكمال وفق وثيقة «التعديلا والاضافات الثالثة» — 2026-12-19

تمت مراجعة المستند الموجود في مكتبة المشروع، واعتماد معايير القبول الواردة فيه كمرجع لهذه الدفعة.

### تنفيذ إضافي على فرع التطوير
- تأكيد الفروع الإدارية الخمسة المطلوبة (صنعاء، عمران، حجة، الحديدة، إب) ضمن تعريف الفروع، وإظهار الفروع ونطاقاتها الجغرافية في صفحة الإعدادات، واستخدامها في خيارات ربط حسابات المستخدمين.
- قائمة المستخدمين أصبحت تُظهر الصلاحيات المتاحة حسب الدور: مدير النظام يستطيع تعديل الدور والفرع وإيقاف/إعادة تفعيل الحساب؛ مسؤول الشكاوى يستطيع إيقاف/إعادة تفعيل حسابات مدخلي البيانات في فرعه فقط.
- عند إيقاف الحساب تُلغى جلساته الحالية، وتُسجل تعديلات الحساب في AuditLog. يمنع النظام إيقاف حساب المستخدم الحالي أو خفض صلاحية آخر مدير نظام نشط.
- إدخالات مدخل البيانات الجديدة تحمل حالة سير عمل «بانتظار مراجعة الفرع»، بينما عمليات المسؤولين تُسجل «معتمدة».
- أضيف مسار مراجعة للفرع: اعتماد العملية أو إعادتها لمدخل البيانات مع سبب إلزامي، وإعادة الإدارة العامة/مدير النظام العملية إلى فرعها الأصلي. تحفظ أحداث المراجعة في سجل مراجعة داخل additionalData مع سجل التدقيق.
- أضيفت واجهة تصحيح للعمليات المعادة إلى مدخل البيانات، تسمح بتعديل الاسم والهاتف والجنس والصفة والطرف المشكو به والموضوع والملخص ثم إعادة إرسالها للمراجعة.
- أضيف مرشح حالة مراجعة الفرع إلى سجل العمليات، وأضيفت حالة المراجعة إلى تصدير Excel.

### قيود مقصودة لم تُتجاوز
- إنشاء حساب جديد لم يُفعّل بعد. إضافة Better Auth Admin Plugin وفق الوثائق الرسمية تتطلب أعمدة إضافية في مخطط المصادقة (مثل banned وbanReason وbanExpires وimpersonatedBy) ومراجعة توافقها مع PostgreSQL الحالي. لم أضف Plugin أو أطبق migration لأن ذلك يحتاج مراجعة مخطط وموافقة منفصلة.
- حالة المراجعة تحفظ حالياً داخل additionalData في سجل ComplaintOperation القائم، وليست في جدول مسودات منفصل. هذا يحقق بوابة مراجعة تطبيقية لكنه لا يعزل المسودات في جدول مستقل؛ إذا كان المقصود منع إنشاء سجل العملية المركزي قبل الاعتماد، فيلزم تصميم جدول Draft منفصل ومراجعة migration قبل التنفيذ.
- نموذج التصحيح الحالي يغطي حقول مقدم العملية والموضوع والملخص فقط؛ لم يُضف بعد تعديل الموقع والمشروع والتصنيف والمرفقات من شاشة التصحيح.
- لم يتم حتى الآن اختبار هذه الوظائف الجديدة عملياً على قاعدة اختبار بعد آخر commits، ويجب انتظار نتائج TypeScript وNext build وWindows CI قبل اعتمادها.

### السلامة
لا تغيير على main أو Vercel Production أو Neon Production. لم تُشغّل migrations أو db push أو استيراد بيانات.

### إغلاق ملاحظات الفحص أثناء هذه الدفعة
- كشف فحص Windows خطأ TypeScript في مرجع العملية داخل callbacks غير متزامنة؛ تم التقاط معرّف العملية قبل callbacks وإصلاحه.
- أثناء مراجعة مسار تصحيح العملية، تم تصحيح تعبير التحقق من الهاتف ليطابق 9 أرقام فعلية.
- أُظهر رابط «إدارة المستخدمين والصلاحيات» لمسؤول الشكاوى في الفرع، مع بقاء صفحة الإعدادات العامة لمدير النظام.
- تم التحقق من أن صفحة «الإحصائيات والتقارير» لا تعرض أدوات قواعد البيانات الثلاث، وأن تحديث المراجع محصور في صفحة الإعدادات.
- نتيجة فحص Windows السابقة قبل إضافة سير المراجعة كانت ناجحة على commit 69c780a. أما التغييرات اللاحقة فتنتظر نتيجة Windows وCI الجديدة؛ لا يُعتمد أي نجاح سابق بديلاً عن فحص آخر commit.

## متابعة إضافية — دورة مراجعة الفرع وتصحيح مدخل البيانات

### ما أضيف على فرع التطوير
- API محمي لإجراءات مراجعة العملية: اعتماد مسؤول الشكاوى، إعادتها إلى مدخل البيانات مع سبب إلزامي، وإعادتها إلى الفرع بواسطة مدير النظام مع سبب إلزامي.
- تسجيل كل إجراء مراجعة في AuditLog مع هوية المنفذ وسبب الإجراء.
- واجهة سجل العمليات تعرض أزرار المراجعة بحسب الدور وحالة العملية، وتعرض لمدخل البيانات رابط التصحيح عندما تعاد إليه العملية.
- شاشة تصحيح مخصصة تقرأ العملية المعادة وتسمح بتعديل بيانات مقدم العملية والموقع والموضوع والوصف، ثم تعيد إرسالها إلى مسؤول الشكاوى.
- حُصرت عملية التصحيح في العملية التي أنشأها مدخل البيانات نفسه وفي الفرع نفسه، ولا تُتاح إلا عند الحالة RETURNED_TO_ENTRY.
- إعادة الإرسال تحفظ ملاحظة المراجعة السابقة وتضيف حدثاً في سجل التدقيق، وتعيد الحالة إلى PENDING_BRANCH_REVIEW.
- منع اعتماد العملية المعادة قبل إعادة إرسالها بعد التصحيح.
- إصلاح خطأ TypeScript سابق في مسار draft ناتج عن احتمال كون صفة مقدم العملية null، وإضافة التحقق من أن جسم طلب التصحيح كائن JSON صحيح.

### نتائج التحقق
- نسخة commit `69c780a1040ea9e80fe0f9aee8d21a4c5cafaaab` اجتازت فحص GitHub المعزول وفحص Windows 10/11 بالكامل؛ تم إنشاء Artifact باسم `CHM-SFD-Windows-Test-Package` (هذا الاختبار لا يشمل مسارات مراجعة الفرع التي أضيفت بعده).
- بعد إضافة مسارات المراجعة والتصحيح، بدأ فحص Windows جديد على commit `65211c5454bfa6db94f5d045998594460bc25502`، وكان قيد التنفيذ عند آخر مراجعة.
- فحص GitHub المعزول لذلك commit أُلغي بسبب وصول commits لاحقة أثناء التشغيل (concurrency cancel-in-progress)، ولذلك لا توجد نتيجة نهائية معتمدة للنسخة الأحدث بعد.
- آخر commit في فرع التطوير وقت تحديث هذا التقرير: `012bbdbce6b535013ba0bdd876f8ad8302f5caff`. يلزم إعادة فحص هذا الرأس بعد توقف التعديلات.

### قيود لم تُغلق بعد
- شاشة التصحيح الحالية تغطي بيانات مقدم العملية والموقع والموضوع والوصف فقط؛ لا تزال الحقول التصنيفية والمرفقات والبيانات التفصيلية الأخرى بحاجة إلى واجهة تصحيح كاملة.
- لم يتم اختبار انتقالات المراجعة على مستخدمين وقاعدة اختبار فعلية؛ فحص API الساكن لا يغني عن اختبار الأدوار الثلاثة عملياً.
- إدارة إنشاء حساب مدخل البيانات بواسطة مسؤول الشكاوى (REQ-02) لا تزال غير مكتملة.
- الإدخال الجماعي حتى 10 مرفقات (REQ-09/10) لا يزال غير منفذ.
- مرشحات الوصول السريع حسب حالة الرسائل/الممول/القطاع/مدخل البيانات (REQ-11) لا تزال غير مكتملة.

## تنفيذ متطلبات الإدخال الجماعي والوصول السريع — 2026-12-19

### ما نُفّذ على فرع التطوير
- إضافة شاشة عربية للإدخال الجماعي على المسار `/operations/bulk`، ببيانات مشتركة للدفعة وحقول شخصية مستقلة لكل سجل (الاسم، الهاتف، الجنس، القرية/الحي، الهاتف الإضافي، البريد).
- زر لإضافة عملية أخرى، بحد أقصى 25 سجلاً في الدفعة، وحفظ كل سجل كعملية مستقلة برقم مستقل.
- إضافة مرفقات متعددة لكل سجل، مع حد إجمالي 10 مرفقات للدفعة، و8 MB لكل ملف، و20 MB إجمالي، وأنواع PDF/JPG/PNG.
- إنشاء API محمي `/api/operations/bulk` مع فحص الجلسة والحقول والملفات ونطاق الفرع، وإرجاع أرقام العمليات المنشأة ومعرّف الدفعة. إذا وقع فشل غير متوقع بعد إنشاء بعض السجلات، يعيد API قائمة السجلات المنشأة صراحة لتجنب إعادة الإدخال دون مراجعة.
- تمييز الإدخال في `additionalData` بقيمتي «فردي/جماعي» ومعرّف الدفعة، وربط المرفقات بسجل العملية الصحيح.
- إضافة عمودي «نوع الإدخال» و«رقم الدفعة» إلى التصدير، وتحويل التصدير من CSV إلى ملف Excel بصيغة XLSX مع اتجاه ورقة من اليمين إلى اليسار.
- إضافة قائمة وصول سريع للعمليات غير المغلقة، وقيد المعالجة، والسجلات التي تحتوي على نص رد، والتصفية حسب الممول والقطاع ومدخل البيانات.
- حفظ نسخة من الممول والقطاع من بيانات المشروع المرجعية داخل تفاصيل العملية حتى تبقى مرشحات الوصول السريع قابلة للاستخدام.
- إضافة تحذير عند تسجيل شكوى/بلاغ رابع أو أكثر بالموضوع نفسه في الفرع؛ التحذير لا يمنع الحفظ، ولا يطبق على الاستعلام أو الطلب أو المقترح أو الإطراء.

### حدود يلزم اختبارها/استكمالها قبل الاعتماد
- الإدخال الجماعي يحفظ العمليات تباعاً، وليس كمعاملة قاعدة بيانات واحدة؛ في حال فشل غير متوقع أثناء الدفعة قد تكون بعض السجلات قد حُفظت، ويجب مراجعة قائمة الأرقام المعادة قبل إعادة المحاولة.
- قائمة الرسائل تعرض حالياً السجلات التي لديها نص رد محفوظ فقط؛ لا يوجد بعد تكامل مزود SMS/WhatsApp أو إثبات تسليم فعلي، لذلك لا تعرض نجاح الإرسال على أنه حقيقة.
- مرشحات الممول والقطاع تعتمد على وجود حقول الممول والقطاع في بيانات المشروع المرجعية؛ يجب اختبارها على عينة فعلية من مشاريع Neon التجريبية.
- لم يُنفذ بعد اختبار تشغيلي كامل للدفعة مع ملفات فعلية على قاعدة اختبار، ولا اختبار استرجاع المرفقات من شاشة تفاصيل كل عملية.
- يلزم اختبار XLSX الناتج على Excel Windows والتأكد من الأعمدة العربية، والتواريخ، وبيانات الدفعات الكبيرة.

## ربط تقارير التوعية بعدة صناديق شكاوى — 2026-12-19

- توسعت شاشة تقرير التوعية من حقل عدد الصناديق وموقع واحد إلى قائمة صناديق مستقلة، مع إضافة/حذف الصندوق وتحديد الرقم والتاريخ والموقع وسبب اختيار الموقع ومن اختاره.
- يحفظ API سجلاً مستقلاً في `FieldBox` لكل صندوق، ويربط السجلات جميعاً بتقرير التوعية نفسه مع `sourceBoxIndex` و`sourceBoxKey` لضمان عدم التكرار.
- تمت المحافظة على التوافق مع الطلبات القديمة التي ترسل عدد الصناديق وحقول الصندوق المفردة.
- أصبحت استجابة تقارير التوعية تعرض الصناديق المرتبطة، وتظهر في واجهة التقارير قائمة الصناديق وأرقامها ومواقعها وتواريخها وحالاتها.
- تمت إضافة فحص ساكن لهذه الوظيفة إلى تحقق حماية API.

### ما لم يختبر بعد
- يلزم اختبار حفظ تقرير واحد يحتوي على أكثر من صندوق فعلياً في قاعدة اختبار، ثم فتح صفحة صناديق الشكاوى ومحضر الفتح للتحقق من ظهور كل صندوق كسجل مستقل.
- يلزم اختبار إعادة إرسال التقرير بنفس `requestKey` للتأكد من عدم إنشاء صناديق مكررة، واختبار تكرار رقم صندوق داخل الدفعة.

## نتائج التحقق الآلي للدفعة الحالية — 2026-12-19

- اكتمل GitHub Actions workflow `CHM-SFD isolated branch validation` بنجاح على commit `2edf1bf549a89e4cd83980afdbe34c438ea77d53`، run `50430485298`.
- اكتمل GitHub Actions workflow `CHM-SFD Windows validation and package` بنجاح على commit نفسه، run `50430485303`.
- وظيفة Windows تضمنت تثبيتاً نظيفاً، وفحص TypeScript والبناء وإعداد حزمة Windows. أنشأ workflow artifact باسم `CHM-SFD-Windows-Test-Package` (artifact id `17285298884`، الحجم 1,994,027 بايت). الحزمة artifact للاختبار، وليست اعتماداً نهائياً بعد اختبار المستخدم على جهازه.
- وظيفة التحقق المعزول شغّلت تحقق Prisma وتوليد العميل واختبارات حراسة API وفحص Store وTypeScript وبناء Next.js وفحوص HTTP.
- لم يوجد Deployment على Vercel للـ SHA الحالي عند الاستعلام. محاولة إنشاء Preview عبر Vercel API رُفضت بسبب بلوغ حد الخطة `api-deployments-free-per-day`، مع مهلة 24 ساعة. لم تُجر أي محاولة Production ولم تتغير إعدادات المشروع أو الخطة.
- أحدث Preview سابق ظاهر في السجل هو commit `df28f609421886fc326e8e7c74298761f135108a` بحالة READY، لكنه أقدم من commit الحالي ولا يمثل التعديلات الأخيرة.

### ما يلزم الآن
- إعادة محاولة نشر Preview بعد انقضاء حد Vercel، أو أن ينشئ المستخدم Preview من GitHub/Vercel UI بعد حل حد الاستخدام، دون ترقية Production.
- تنزيل artifact والتحقق من ZIP وتشغيله محلياً على Windows 10، ثم اختبار تدفقات العمليات والمرفقات والصناديق وقاعدة البيانات.
- عدم اعتماد ZIP كإصدار نهائي حتى نجاح اختبار المستخدم التشغيلي.
