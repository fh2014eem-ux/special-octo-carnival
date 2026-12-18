"use client"

import React, { useState } from "react"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export default function SettingsPage() {
  const [projectFile, setProjectFile] = useState<File | null>(null)
  const [locationFile, setLocationFile] = useState<File | null>(null)
  const [isUploading, setIsUploading] = useState(false)

  const handleUpload = async (kind: "projects" | "locations", type: string, file: File | null) => {
    if (!file) {
      toast.error(`يرجى اختيار ملف ${type} أولاً.`)
      return
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error("حجم الملف يتجاوز 4 ميجابايت. استخدم مزامنة Drive للملفات الأكبر بعد إعدادها.")
      return
    }
    setIsUploading(true)
    try {
      const formData = new FormData()
      formData.append("kind", kind)
      formData.append("file", file, file.name)
      const response = await fetch("/api/reference-import", {
        method: "POST",
        credentials: "same-origin",
        body: formData,
      })
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error(result.error || "تعذر تحديث البيانات المرجعية.")
      toast.success(`تم تحديث ${type}: ${result.importedRows} سجل. رقم دفعة الاستيراد: ${result.importId}`)
      if (kind === "projects") setProjectFile(null)
      if (kind === "locations") setLocationFile(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر تحديث البيانات المرجعية.")
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 dir-rtl text-right font-sans">
      <div className="bg-white p-6 rounded-2xl shadow-sm border">
        <h1 className="text-xl font-black text-slate-900">إعدادات النظام وتحديث قواعد البيانات</h1>
        <p className="text-xs text-slate-500 mt-1">إدارة مصادر البيانات المرجعية. يجب التحقق من بنية الملف ومراجعة النتائج قبل اعتماد أي تحديث</p>
      </div>

      <div className="space-y-4">
        {/* تحديث المشاريع */}
        <Card className="bg-white border">
          <CardHeader className="bg-slate-50 border-b py-3">
            <CardTitle className="text-xs font-bold">📁 تحديث بيانات المشاريع (المشاريع.xlsx)</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3 text-xs">
            <input type="file" accept=".xlsx, .csv" onChange={(e) => setProjectFile(e.target.files?.[0] || null)} className="w-full text-xs" />
            <Button onClick={() => void handleUpload("projects", "المشاريع", projectFile)} disabled={isUploading} className="bg-blue-900 text-white font-bold">
              استيراد ملف المشاريع وتحديث المرجع
            </Button>
          </CardContent>
        </Card>

        {/* تحديث المواقع */}
        <Card className="bg-white border">
          <CardHeader className="bg-slate-50 border-b py-3">
            <CardTitle className="text-xs font-bold">🗺️ تحديث بيانات المواقع (المواقع.xlsx)</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3 text-xs">
            <input type="file" accept=".xlsx, .csv" onChange={(e) => setLocationFile(e.target.files?.[0] || null)} className="w-full text-xs" />
            <Button onClick={() => void handleUpload("locations", "المواقع", locationFile)} disabled={isUploading} className="bg-blue-900 text-white font-bold">
              استيراد ملف المواقع وتحديث المرجع
            </Button>
          </CardContent>
        </Card>

        {/* مصدر التصنيفات المعتمد */}
        <Card className="bg-white border">
          <CardHeader className="bg-slate-50 border-b py-3">
            <CardTitle className="text-xs font-bold">🏷️ مرجع تصنيفات الشكاوى</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-2 text-xs text-slate-700">
            <p>مصدر التصنيفات المعتمد هو ملف Word المرجعي الذي تمت مراجعته، وليس ملف Excel مستقلًا.</p>
            <p>يتم عرض التصنيفات النشطة من قاعدة البيانات. لن يتم استيراد ملف Excel غير معتمد أو استبدال التصنيفات تلقائيًا.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}