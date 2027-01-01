"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"

type Box = { projectNumber: string; status: string; funder?: string | null }
type Minute = { projectNumber: string; totalOperations: number; delayStatus: string }
type Project = { id: string; name: string; funder?: string; details?: Record<string, unknown> }

export default function ComplaintBoxesOverviewPage() {
  const [boxes, setBoxes] = useState<Box[]>([])
  const [minutes, setMinutes] = useState<Minute[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError("")
      try {
        const responses = await Promise.all([
          fetch("/api/complaint-boxes?kind=boxes", { cache: "no-store" }),
          fetch("/api/complaint-boxes?kind=minutes", { cache: "no-store" }),
          fetch("/api/reference-data?kind=projects", { cache: "no-store" }),
        ])
        const payloads = await Promise.all(responses.map(response => response.json()))
        const failed = responses.findIndex(response => !response.ok)
        if (failed >= 0) throw new Error(payloads[failed]?.error || "تعذر تحميل المؤشرات.")
        if (!active) return
        setBoxes(Array.isArray(payloads[0].items) ? payloads[0].items : [])
        setMinutes(Array.isArray(payloads[1].items) ? payloads[1].items : [])
        setProjects(Array.isArray(payloads[2].items) ? payloads[2].items : [])
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "تعذر تحميل المؤشرات.")
      } finally { if (active) setLoading(false) }
    }
    void load()
    return () => { active = false }
  }, [])

  const summary = useMemo(() => {
    const projectsWithBoxes = new Set(boxes.map(box => box.projectNumber))
    const projectsWithMinutes = new Set(minutes.map(minute => minute.projectNumber))
    const boxesWithMinutes = new Set(minutes.map(minute => minute.boxNumber))
    const completed = projects.filter(project => {
      const status = String(project.details?.["حالة المشروع"] || project.details?.["status"] || "")
      return /منجز|مكتمل|مغلق/i.test(status)
    }).length
    const paused = projects.filter(project => /متوقف|معلق/i.test(String(project.details?.["حالة المشروع"] || project.details?.["status"] || ""))).length
    const inProgress = projects.filter(project => /تحت التنفيذ|جاري|قيد التنفيذ/i.test(String(project.details?.["حالة المشروع"] || project.details?.["status"] || ""))).length
    const late = minutes.filter(minute => /متأخر|تأخير/i.test(minute.delayStatus)).length
    const withOperations = minutes.filter(minute => minute.totalOperations > 0).length
    return {
      boxes: boxes.length, minutes: minutes.length, projects: projects.length,
      projectsWithBoxes: projectsWithBoxes.size, projectsWithoutBoxes: Math.max(0, projects.length - projectsWithBoxes.size),
      projectsWithMinutes: projectsWithMinutes.size, projectsWithoutMinutes: Math.max(0, projects.length - projectsWithMinutes.size),
      boxesWithoutMinutes: boxes.filter(box => !boxesWithMinutes.has((box as Box & { boxNumber?: string }).boxNumber || "")).length,
      completed, paused, inProgress, notStarted: Math.max(0, projects.length - completed - paused - inProgress),
      late, withOperations,
    }
  }, [boxes, minutes, projects])

  const cards = [
    ["إجمالي الصناديق", summary.boxes],
    ["إجمالي محاضر الفتح", summary.minutes],
    ["المشاريع التي لديها صناديق", summary.projectsWithBoxes],
    ["المشاريع بلا صناديق", summary.projectsWithoutBoxes],
    ["المشاريع التي لديها محاضر", summary.projectsWithMinutes],
    ["المشاريع بلا محاضر مدخلة", summary.projectsWithoutMinutes],
    ["صناديق بلا محاضر فتح", summary.boxesWithoutMinutes],
    ["المحاضر المتأخرة", summary.late],
    ["محاضر تتضمن عمليات", summary.withOperations],
  ] as const

  return (
    <main dir="rtl" className="mx-auto max-w-7xl space-y-5 p-6 text-right">
      <header className="rounded-xl border bg-white p-5">
        <h1 className="text-xl font-black text-slate-900">إدارة صناديق الشكاوى ومحاضر فتح صناديق الشكاوى</h1>
        <p className="mt-2 text-sm text-slate-600">لوحة مؤشرات مجمعة من سجلات الصناديق ومحاضر الفتح والمرجع المركزي للمشاريع.</p>
      </header>
      <nav className="grid gap-3 sm:grid-cols-2">
        <Link href="/complaint-boxes/field" className="rounded-xl border bg-white p-5 hover:border-blue-400">
          <h2 className="font-bold text-blue-900">صناديق الشكاوى الميدانية</h2>
          <p className="mt-1 text-xs text-slate-500">عرض البيانات والإحصائيات أو إضافة صندوق جديد.</p>
        </Link>
        <Link href="/complaint-boxes/minutes" className="rounded-xl border bg-white p-5 hover:border-blue-400">
          <h2 className="font-bold text-blue-900">محاضر فتح صناديق الشكاوى</h2>
          <p className="mt-1 text-xs text-slate-500">عرض المحاضر ومؤشرات التأخير أو إدراج محضر جديد.</p>
        </Link>
      </nav>
      {error && <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {loading ? <p className="rounded-lg border bg-white p-6 text-sm">جارٍ تحميل المؤشرات من قاعدة البيانات...</p> : (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map(([label, value]) => <div key={label} className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-2xl font-black tabular-nums text-slate-900">{value.toLocaleString("en-US")}</p></div>)}
          </section>
          <section className="rounded-xl border bg-white p-5 space-y-3">
            <h2 className="font-bold">حالة المشاريع في المرجع المركزي</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[["منجزة", summary.completed],["تحت التنفيذ",summary.inProgress],["متوقفة مؤقتاً",summary.paused],["لم تبدأ / حالة غير مصنفة",summary.notStarted]].map(([label,value]) => <div key={String(label)} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-bold">{value}</p><p className="text-[11px] text-slate-500">{summary.projects ? ((Number(value) / summary.projects) * 100).toFixed(1) : "0.0"}% من المشاريع المعروضة</p></div>)}
            </div>
            <p className="text-xs text-slate-500">تُحسب هذه الأرقام من المشاريع التي أعادها المرجع المركزي في هذه الاستجابة (حتى 1,000 مشروع)، ولا تُعد نسبة إنجاز تعاقدية إذا كانت حالة المشروع غير متاحة أو غير موحدة.</p>
          </section>
        </>
      )}
    </main>
  )
}
