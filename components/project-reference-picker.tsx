"use client"

import { useEffect, useState } from "react"
import { Input } from "@/components/ui/input"

export type ReferenceProjectOption = {
  id: string
  name: string
  sector?: string
  funder?: string
  officer?: string
  details?: Record<string, string>
}

type ProjectReferencePickerProps = {
  value: string
  selectedName: string
  onChange: (value: string) => void
  onSelect: (project: ReferenceProjectOption) => void
  label?: string
  placeholder?: string
}

export default function ProjectReferencePicker({
  value,
  selectedName,
  onChange,
  onSelect,
  label = "المشروع المعتمد *",
  placeholder = "ابحث برقم المشروع أو اسمه",
}: ProjectReferencePickerProps) {
  const [items, setItems] = useState<ReferenceProjectOption[]>([])
  const [selectedProject, setSelectedProject] = useState<ReferenceProjectOption | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    const query = value.trim()
    if (query.length < 2) {
      setItems([])
      setError("")
      setLoading(false)
      return
    }

    let cancelled = false
    const params = new URLSearchParams({ kind: "projects" })
    if (/^\d[\d-]*$/.test(query)) params.set("number", query)
    else params.set("name", query)

    setLoading(true)
    setError("")
    fetch(`/api/reference-data?${params.toString()}`, {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then(async response => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || "تعذر البحث في المشاريع المعتمدة.")
        return Array.isArray(result.items) ? result.items as ReferenceProjectOption[] : []
      })
      .then(results => { if (!cancelled) setItems(results) })
      .catch(reason => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "تعذر البحث في المشاريع.")
      })
      .finally(() => { if (!cancelled) setLoading(false) })

    return () => { cancelled = true }
  }, [value])

  return (
    <div className="space-y-1">
      <label className="block font-semibold mb-1">{label}</label>
      <Input value={value} onChange={event => { setSelectedProject(null); onChange(event.target.value) }} placeholder={placeholder} />
      {selectedName && (
        <div className="space-y-2 rounded-md bg-blue-50 px-2 py-2 text-xs text-blue-900">
          <p>المشروع المختار: <strong>{selectedName}</strong></p>
          {selectedProject?.details && Object.values(selectedProject.details).some(value => value.trim()) && (
            <details className="rounded border border-blue-200 bg-white p-2 text-slate-700">
              <summary className="cursor-pointer font-semibold">عرض جميع البيانات المتاحة للمشروع</summary>
              <dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {Object.entries(selectedProject.details).filter(([, value]) => value.trim()).map(([key, value]) => (
                  <div key={key} className="border-b border-slate-100 pb-1">
                    <dt className="font-semibold text-slate-500">{key}</dt>
                    <dd className="break-words">{value}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
        </div>
      )}
      {loading && <p className="text-xs text-slate-500">جارٍ البحث في مرجع المشاريع...</p>}
      {error && <p className="text-xs text-red-700">{error}</p>}
      {!loading && !error && value.trim().length >= 2 && items.length > 0 && !selectedName && (
        <div className="max-h-48 overflow-y-auto rounded-md border bg-white shadow-sm">
          {items.map(project => (
            <button
              key={project.id}
              type="button"
              onClick={() => { setSelectedProject(project); onSelect(project); setItems([]) }}
              className="block w-full border-b px-3 py-2 text-right text-xs last:border-b-0 hover:bg-slate-50"
            >
              <span className="block font-bold text-blue-900">{project.id}</span>
              <span className="block">{project.name}</span>
              {(project.sector || project.funder) && (
                <span className="block text-slate-500">{[project.sector, project.funder].filter(Boolean).join(" — ")}</span>
              )}
            </button>
          ))}
        </div>
      )}
      {!loading && !error && value.trim().length >= 2 && !items.length && !selectedName && (
        <p className="text-xs text-slate-500">لا توجد نتيجة مطابقة ضمن المشاريع المتاحة لفرعك.</p>
      )}
    </div>
  )
}
