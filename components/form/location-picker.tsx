"use client"

import { useEffect, useState } from "react"
import { SelectField } from "@/components/form/fields"

export interface LocationValue {
  province: string
  directorate: string
  isolation: string
  village: string
}

type ReferenceResponse = { items?: string[]; governorates?: string[]; error?: string }

async function getReferenceOptions(
  params: URLSearchParams,
  signal: AbortSignal,
): Promise<string[]> {
  const response = await fetch(`/api/reference-data?${params.toString()}`, {
    method: "GET",
    cache: "no-store",
    credentials: "same-origin",
    signal,
  })
  const payload = (await response.json()) as ReferenceResponse
  if (!response.ok) throw new Error(payload.error || "تعذر تحميل البيانات المرجعية.")
  return payload.items ?? []
}

export function LocationPicker({
  value,
  onChange,
  lockProvince,
}: {
  value: LocationValue
  onChange: (v: LocationValue) => void
  lockProvince?: string
}) {
  const [provinceOptions, setProvinceOptions] = useState<string[]>(lockProvince ? [lockProvince] : [])
  const [directorates, setDirectorates] = useState<string[]>([])
  const [isolations, setIsolations] = useState<string[]>([])
  const [villages, setVillages] = useState<string[]>([])
  const [error, setError] = useState("")

  useEffect(() => {
    if (lockProvince) {
      setProvinceOptions([lockProvince])
      return
    }
    const controller = new AbortController()
    async function loadGovernorates() {
      try {
        const response = await fetch("/api/reference-data?kind=branch-context", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        })
        const payload = (await response.json()) as ReferenceResponse
        if (!response.ok) throw new Error(payload.error || "تعذر تحميل المحافظات المصرح بها.")
        setProvinceOptions(payload.governorates ?? [])
        setError("")
      } catch (cause) {
        if (!controller.signal.aborted) {
          setProvinceOptions([])
          setError(cause instanceof Error ? cause.message : "تعذر تحميل المحافظات.")
        }
      }
    }
    void loadGovernorates()
    return () => controller.abort()
  }, [lockProvince])

  useEffect(() => {
    if (!value.province) {
      setDirectorates([])
      return
    }
    const controller = new AbortController()
    const params = new URLSearchParams({ kind: "locations", governorate: value.province, level: "directorates" })
    void getReferenceOptions(params, controller.signal)
      .then((items) => { setDirectorates(items); setError("") })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setDirectorates([])
          setError(cause instanceof Error ? cause.message : "تعذر تحميل المديريات.")
        }
      })
    return () => controller.abort()
  }, [value.province])

  useEffect(() => {
    if (!value.province || !value.directorate) {
      setIsolations([])
      return
    }
    const controller = new AbortController()
    const params = new URLSearchParams({
      kind: "locations",
      governorate: value.province,
      directorate: value.directorate,
      level: "subDistricts",
    })
    void getReferenceOptions(params, controller.signal)
      .then((items) => { setIsolations(items); setError("") })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setIsolations([])
          setError(cause instanceof Error ? cause.message : "تعذر تحميل العزل.")
        }
      })
    return () => controller.abort()
  }, [value.province, value.directorate])

  useEffect(() => {
    if (!value.province || !value.directorate || !value.isolation) {
      setVillages([])
      return
    }
    const controller = new AbortController()
    const params = new URLSearchParams({
      kind: "locations",
      governorate: value.province,
      directorate: value.directorate,
      subDistrict: value.isolation,
      level: "villages",
    })
    void getReferenceOptions(params, controller.signal)
      .then((items) => { setVillages(items); setError("") })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setVillages([])
          setError(cause instanceof Error ? cause.message : "تعذر تحميل القرى والأحياء.")
        }
      })
    return () => controller.abort()
  }, [value.province, value.directorate, value.isolation])

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <SelectField
        label="المحافظة"
        required
        value={value.province}
        options={provinceOptions}
        disabled={Boolean(lockProvince) || provinceOptions.length === 0}
        onChange={(province) => onChange({ province, directorate: "", isolation: "", village: "" })}
      />
      <SelectField
        label="المديرية"
        value={value.directorate}
        options={directorates}
        disabled={!value.province || directorates.length === 0}
        onChange={(directorate) => onChange({ ...value, directorate, isolation: "", village: "" })}
      />
      <SelectField
        label="العزلة"
        value={value.isolation}
        options={isolations}
        disabled={!value.directorate || isolations.length === 0}
        onChange={(isolation) => onChange({ ...value, isolation, village: "" })}
      />
      <SelectField
        label="القرية / الحي"
        value={value.village}
        options={villages}
        disabled={!value.isolation || villages.length === 0}
        onChange={(village) => onChange({ ...value, village })}
      />
      {error && <p className="text-sm text-destructive sm:col-span-2 lg:col-span-4">{error}</p>}
    </div>
  )
}
