# CHM-SFD — Actual Excel workbook mapping audit (2026-12-18)

## Source and method

Read the installed project asset `CHM_SFD_قالب قاعدة التشغيل المحدث.xlsx` directly, enumerated every worksheet and extracted row-1 headers. Compared sheet names against the Prisma models currently committed in `prisma/schema.prisma` at branch `chm-ui-implementation-pass1-2026-12-17`, revision `1f958f50c98742e5f45f7f82ea65fa24103dc277`.

This is a structural audit only. It does not import or modify workbook data and does not authorize a migration.

## Confirmed workbook structure

- Actual workbook has **33 worksheets**, including `اقرأني`.
- The `اقرأني` sheet says there are 22 worksheets after adding two sheets. This is inconsistent with the actual workbook and must be corrected only in a separately approved copy, not silently in the user's original.
- The 32 operational/reference sheets below contain the following row-1 field counts.
- The actual source has duplicate/ambiguous labels in places. Examples include `المعنيون_بالرد` repeating `تاريخ أخر إحالة`, `سجل_المتابعة` repeating some date/metadata concepts, and `تسليم_البرشورات` repeating `معرف النشاط`. Import mapping must use column position plus an explicit canonical field key, not header text alone.
- Preserve the approved module label **التوعية الميدانية**; do not rename it to الوعي الميداني.

## Worksheet-to-Prisma structural mapping

1. **اقرأني** — 1 عموداً. يتطلب مواءمة.
2. **مرجع_المشاريع** — 24 عموداً. ChmReferenceProject — مواءمة أساسية؛ يلزم مطابقة جميع الأعمدة.
3. **مرجع_التصنيفات** — 3 عموداً. ChmReferenceCategory — مواءمة أساسية.
4. **مرجع_المواقع** — 4 عموداً. ChmReferenceLocation — مواءمة أساسية.
5. **العمليات** — 78 عموداً. ComplaintOperation — مواءمة جزئية؛ كثير من الحقول الإضافية مجمعة في additionalData، ويجب مطابقة الحقول قبل الاستيراد.
6. **المعنيون_بالرد** — 20 عموداً. ComplaintReferralRespondent — مواءمة جزئية؛ في القالب حقول مرجعية/تاريخية لا تقابل بالضرورة سجل المستجيبين الحالي.
7. **سجل_الإحالات** — 16 عموداً. ComplaintReferral — مواءمة أساسية مع ضرورة مطابقة أعمدة المرفق/المعنيين.
8. **سجل_المتابعة** — 15 عموداً. لا يوجد نموذج مستقل ظاهر في Prisma؛ AuditLog ليس بديلاً مكافئاً لسجل متابعة تشغيلي.
9. **التحليل_والإجراءات** — 34 عموداً. لا يوجد نموذج مستقل ظاهر؛ فجوة وظيفية/بيانية.
10. **الإدارة_الميدانية** — 66 عموداً. FieldAwareness + FieldAwarenessAttachment — مواءمة جزئية؛ تفاصيل كثيرة قد تكون داخل JSON details.
11. **أعضاء_اللجنة_الحاضرون** — 14 عموداً. لا يوجد نموذج مستقل ظاهر؛ لا تعتمد على JSON دون خريطة تحويل.
12. **أعضاء_اللجنة_الغائبون** — 15 عموداً. لا يوجد نموذج مستقل ظاهر.
13. **تفاصيل_أيام_التوعية** — 22 عموداً. لا يوجد نموذج مستقل ظاهر.
14. **فريق_المشروع_الحاضرون** — 14 عموداً. لا يوجد نموذج مستقل ظاهر.
15. **فريق_المشروع_الغائبون** — 16 عموداً. لا يوجد نموذج مستقل ظاهر.
16. **توعية_المستفيدين** — 22 عموداً. لا يوجد نموذج مستقل ظاهر؛ قد توجد تفاصيل داخل FieldAwareness.details لكن ذلك يحتاج إثبات مواءمة.
17. **تعليق_الملصقات** — 18 عموداً. لا يوجد نموذج مستقل ظاهر.
18. **تسليم_البرشورات** — 20 عموداً. لا يوجد نموذج مستقل ظاهر.
19. **تسليم_دفتر_المحاضر** — 15 عموداً. لا يوجد نموذج مستقل ظاهر.
20. **تعليق_صندوق_الشكاوى** — 19 عموداً. FieldBox — مواءمة جزئية.
21. **تعليق_لوحات_الشكاوى** — 13 عموداً. لا يوجد نموذج مستقل ظاهر.
22. **صناديق_الشكاوى_الميدانية** — 30 عموداً. FieldBox — مواءمة أساسية جزئياً.
23. **محاضر_فتح_صناديق_الشكاوى** — 54 عموداً. BoxOpeningMinute — مواءمة جزئية؛ يلزم مطابقة كل أعمدة العدّ والتواريخ.
24. **المخزون** — 15 عموداً. InventoryItem + InventoryMovement + InventoryBalance — مواءمة جزئية؛ ورقة القالب تمثل حركة ومخزوناً في صف واحد.
25. **طلبات_المخزون** — 15 عموداً. InventoryRequest — مواءمة جزئية.
26. **المتابعة_والتقييم** — 37 عموداً. FieldMonitoringVisit + FieldMonitoringAttachment — مواءمة جزئية؛ بعض حقول الحالة والتوصيات لا تقابل الحقول الحالية.
27. **المستخدمون** — 10 عموداً. User + Account + Session — لا تُستورد كلمات المرور المشفرة من Excel تلقائياً؛ يلزم مسار ترحيل آمن/إعادة تعيين.
28. **إعدادات_النظام** — 5 عموداً. لا يوجد نموذج إعدادات مستقل ظاهر.
29. **سجل_التدقيق** — 20 عموداً. AuditLog — مواءمة جزئية؛ مخطط Excel أغنى من النموذج الحالي.
30. **سجل_الرسائل_النصية** — 14 عموداً. لا يوجد نموذج مستقل ظاهر.
31. **سجل_المرفقات** — 16 عموداً. عدة نماذج مرفقات — مواءمة جزئية؛ روابط Drive لا تعني أن محتوى الملفات موجود في PostgreSQL.
32. **سجل_استيراد_البيانات** — 11 عموداً. ChmReferenceImport — مواءمة جزئية؛ سجل الاستيراد الحالي قد لا يغطي سجل أخطاء/مرفقات القالب.
33. **سجل_تكامل_MIS** — 10 عموداً. لا يوجد نموذج مستقل ظاهر.

## Material schema gaps to resolve before migrations/import

1. No dedicated Prisma models currently appear for `سجل_المتابعة`, `التحليل_والإجراءات`, committee attendance/absence, project-team attendance/absence, awareness-day details, beneficiary awareness, poster distribution, brochure delivery, minute-book delivery, complaint-board installation, system settings, SMS messages, or MIS synchronization.
2. `FieldAwareness.details` is JSONB and may hold some child-form details, but it is not a verified substitute for relational tables, stable identifiers, history, or queryable reporting. Do not assume the workbook sheets are already represented there.
3. `AuditLog` is narrower than the workbook's audit sheet, and `ChmReferenceImport` needs comparison against the import-batch/error-report sheet.
4. The workbook's attachment sheet stores Drive file IDs and URLs; Prisma attachment models store binary file content. Define a deliberate storage strategy (Drive/Object Storage vs database bytes), metadata retention, authorization, and migration plan before importing attachments.
5. The `المستخدمون` worksheet contains a column for encrypted passwords. Do not copy these hashes into Better Auth without proving the hash algorithm/version and safe compatibility. Prefer controlled account provisioning and password reset.
6. The inventory worksheet combines movement and balance-like fields, while Prisma splits `InventoryItem`, `InventoryMovement`, `InventoryBalance`, and `InventoryRequest`. Define deterministic opening-balance and movement conversion rules.
7. The project sheet has 24 columns, while operational forms repeat project snapshots. Decide which values are live references and which are immutable snapshots; preserve the project number as the stable key.
8. The location hierarchy is governorate → directorate → sub-district (`العزلة`) → village/neighborhood. Preserve exact parent-child relationships and avoid free-text-only imports.
9. The classification hierarchy is main → sub → second subcategory. Preserve all three levels and the approved label for intervention-equity classification.

## Required next engineering steps

1. Produce a canonical column dictionary for all 33 sheets: worksheet, column letter, original label, canonical key, type, requiredness, key/relationship, validation rule, destination model/field, transformation, and import policy.
2. Expand Prisma models for the uncovered operational sheets or explicitly design normalized child tables with foreign keys and audit history.
3. Reconcile model fields with the actual workbook and the live SQL schema export before generating a baseline migration.
4. Build a dry-run importer with per-sheet counts, duplicate detection, invalid-row reports, referential-integrity checks, and an import batch record. Do not write to production during dry run.
5. Only after the mapping and dry-run reports are reviewed, prepare a disposable PostgreSQL test import and reconcile counts against the workbook.

## Status and safety

- Workbook read and worksheet/header enumeration: **completed**.
- Worksheet/model comparison: **completed at structural level**.
- Full row-level data profiling and canonical column dictionary: **not yet completed**.
- Actual Excel data import: **not performed**.
- Neon, Vercel, production, and `main`: **not modified**.
