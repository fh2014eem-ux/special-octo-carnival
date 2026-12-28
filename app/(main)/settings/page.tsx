"use client"

import React, { useState } from "react"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { BRANCHES } from "@/lib/data/constants"

export default function SettingsPage() {
  const [projectFile, setProjectFile] = useState<File | null>(null)
  const [locationFile, setLocationFile] = useState<File | null>(null)
  const [categoryFile, setCategoryFile] = useState<File | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [preview, setPreview] = useState<{ kind: "projects" | "locations" | "categories"; fileName: string; importedRows: number; emptyRows: number; duplicateRows: number } | null>(null)

  const handleUpload = async (kind: "projects" | "locations" | "categories", type: string, file: File | null, confirmImport = false) => {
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
      formData.append("replaceExisting", "false")
      if (!confirmImport) formData.append("dryRun", "true")
      const response = await fetch("/api/reference-import", {
        method: "POST",
        credentials: "same-origin",
        body: formData,
      })
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error(result.error || "تعذر تحديث البيانات المرجعية.")
      if (result.dryRun) {
        setPreview({
          kind, fileName: file.name, importedRows: Number(result.importedRows || 0),
          emptyRows: Number(result.emptyRows || 0), duplicateRows: Number(result.duplicateRows || 0),
        })
        toast.success(`اجتاز ملف ${type} الفحص: ${result.importedRows} سجل صالح. لم تُحدّث قاعدة البيانات بعد.`)
      } else {
        setPreview(null)
        toast.success(`تم دمج ${type}: ${result.importedRows} سجل دون تعطيل السجلات السابقة. رقم دفعة الاستيراد: ${result.importId}`)
        if (kind === "projects") setProjectFile(null)
        if (kind === "locations") setLocationFile(null)
        if (kind === "categories") setCategoryFile(null)
      }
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

      <Card className="bg-white border">
        <CardHeader className="bg-slate-50 border-b py-3">
          <CardTitle className="text-xs font-bold">الفروع والنطاقات الجغرافية المعتمدة</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 p-4 text-xs sm:grid-cols-2">
          {Object.values(BRANCHES).map(branch => (
            <div key={branch.key} className="rounded-lg border bg-slate-50 p-3">
              <p className="font-bold text-slate-900">{branch.name}</p>
              <p className="mt-1 leading-6 text-slate-600">المحافظات: {branch.provinces.join("، ")}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="space-y-4">
        {/* تحديث المشاريع */}
        <Card className="bg-white border">
          <CardHeader className="bg-slate-50 border-b py-3">
            <CardTitle className="text-xs font-bold">📁 تحديث بيانات المشاريع (المشاريع.xlsx)</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3 text-xs">
            <input type="file" accept=".xlsx, .csv" onChange={(e) => { setProjectFile(e.target.files?.[0] || null); setPreview(null) }} className="w-full text-xs" />
            <Button onClick={() => void handleUpload("projects", "المشاريع", projectFile, Boolean(preview?.kind === "projects" && preview.fileName === projectFile?.name))} disabled={isUploading} className="bg-blue-900 text-white font-bold">
              {preview?.kind === "projects" && preview.fileName === projectFile?.name ? "اعتماد تحديث مرجع المشاريع" : "فحص ملف المشاريع قبل التحديث"}
            </Button>
            {preview?.kind === "projects" && preview.fileName === projectFile?.name && (
              <p className="rounded border border-amber-300 bg-amber-50 p-2 text-amber-900">
                تمت مراجعة {preview.importedRows} سجلاً صالحاً. الصفوف الفارغة: {preview.emptyRows}؛ المكررة: {preview.duplicateRows}. عند الاعتماد سيصبح هذا الملف المرجع النشط للمشاريع.
              </p>
            )}
          </CardContent>
        </Card>

        {/* تحديث المواقع */}
        <Card className="bg-white border">
          <CardHeader className="bg-slate-50 border-b py-3">
            <CardTitle className="text-xs font-bold">🗺️ تحديث بيانات المواقع (المواقع.xlsx)</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3 text-xs">
            <input type="file" accept=".xlsx, .csv" onChange={(e) => { setLocationFile(e.target.files?.[0] || null); setPreview(null) }} className="w-full text-xs" />
            <Button onClick={() => void handleUpload("locations", "المواقع", locationFile, Boolean(preview?.kind === "locations" && preview.fileName === locationFile?.name))} disabled={isUploading} className="bg-blue-900 text-white font-bold">
              {preview?.kind === "locations" && preview.fileName === locationFile?.name ? "اعتماد دمج مرجع المواقع" : "فحص ملف المواقع قبل الدمج"}
            </Button>
            {preview?.kind === "locations" && preview.fileName === locationFile?.name && (
              <p className="rounded border border-amber-300 bg-amber-50 p-2 text-amber-900">
                تمت مراجعة {preview.importedRows} سجلاً صالحاً. الصفوف الفارغة: {preview.emptyRows}؛ المكررة: {preview.duplicateRows}. عند الاعتماد ستُدمج السجلات مع المرجع الحالي، ولن تُعطّل المواقع السابقة أو تُحذف.
              </p>
            )}
          </CardContent>
        </Card>

        {/* تحديث التصنيفات */}
        <Card className="bg-white border">
          <CardHeader className="bg-slate-50 border-b py-3">
            <CardTitle className="text-xs font-bold">🏷️ تحديث تصنيفات الشكاوى (التصنيفات.xlsx)</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3 text-xs">
            <input type="file" accept=".xlsx, .csv" onChange={(e) => { setCategoryFile(e.target.files?.[0] || null); setPreview(null) }} className="w-full text-xs" />
            <Button onClick={() => void handleUpload("categories", "التصنيفات", categoryFile, Boolean(preview?.kind === "categories" && preview.fileName === categoryFile?.name))} disabled={isUploading} className="bg-blue-900 text-white font-bold">
              {preview?.kind === "categories" && preview.fileName === categoryFile?.name ? "اعتماد تحديث مرجع التصنيفات" : "فحص ملف التصنيفات قبل التحديث"}
            </Button>
            {preview?.kind === "categories" && preview.fileName === categoryFile?.name && (
              <p className="rounded border border-amber-300 bg-amber-50 p-2 text-amber-900">
                تمت مراجعة {preview.importedRows} مسار تصنيف صالحاً. الصفوف الفارغة: {preview.emptyRows}؛ المكررة: {preview.duplicateRows}. عند الاعتماد سيصبح هذا الملف المرجع النشط للتصنيفات.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}