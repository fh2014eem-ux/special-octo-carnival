"use client"

import { useEffect, useState } from "react"
import { SelectField } from "@/components/form/fields"

type CategoryRow = {
  primaryCategory: string
  subCategory: string
  secondSubCategory: string
}

type CategoriesResponse = { categories?: CategoryRow[]; error?: string }

export function ClassificationPicker({
  mainClass,
  subClass,
  subClass2 = "",
  onChange,
}: {
  mainClass: string
  subClass: string
  subClass2?: string
  onChange: (v: { mainClass: string; subClass: string; subClass2?: string }) => void
}) {
  const [categoryRows, setCategoryRows] = useState<CategoryRow[]>([])
  const [error, setError] = useState("")

  useEffect(() => {
    const controller = new AbortController()
    async function loadCategories() {
      try {
        const response = await fetch("/api/reference-data?kind=categories", {
          method: "GET",
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        })
        const payload = (await response.json()) as CategoriesResponse
        if (!response.ok) throw new Error(payload.error || "تعذر تحميل التصنيفات المرجعية.")
        setCategoryRows(payload.categories ?? [])
        setError("")
      } catch (cause) {
        if (!controller.signal.aborted) {
          setCategoryRows([])
          setError(cause instanceof Error ? cause.message : "تعذر تحميل التصنيفات.")
        }
      }
    }
    void loadCategories()
    return () => controller.abort()
  }, [])

  const mainOptions = Array.from(new Set(categoryRows.map((row) => row.primaryCategory).filter(Boolean)))
  const subOptions = Array.from(new Set(
    categoryRows
      .filter((row) => row.primaryCategory === mainClass)
      .map((row) => row.subCategory)
      .filter(Boolean),
  ))
  const secondOptions = Array.from(new Set(
    categoryRows
      .filter((row) => row.primaryCategory === mainClass && row.subCategory === subClass)
      .map((row) => row.secondSubCategory)
      .filter(Boolean),
  ))

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <SelectField
        label="التصنيف الرئيسي"
        value={mainClass}
        options={mainOptions}
        onChange={(m) => onChange({ mainClass: m, subClass: "", subClass2: "" })}
      />
      <SelectField
        label="التصنيف الفرعي"
        value={subClass}
        options={subOptions}
        disabled={!mainClass || subOptions.length === 0}
        onChange={(s) => onChange({ mainClass, subClass: s, subClass2: "" })}
      />
      <SelectField
        label="التصنيف الفرعي الثاني"
        value={subClass2}
        options={secondOptions}
        disabled={!subClass || secondOptions.length === 0}
        onChange={(s) => onChange({ mainClass, subClass, subClass2: s })}
      />
      {error && <p className="text-sm text-destructive sm:col-span-2 sm:col-start-1">{error}</p>}
    </div>
  )
}
