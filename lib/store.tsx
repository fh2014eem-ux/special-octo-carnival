// نقطة الدخول الموحدة لمخزن الواجهة.
// يعتمد تسجيل الدخول والجلسة وتغيير كلمة المرور على Better Auth.
// أبقينا هذا المسار ثابتاً لتجنب تعديل جميع مستهلكي useStore دفعة واحدة.
export { StoreProvider, useStore } from "./store-context"
