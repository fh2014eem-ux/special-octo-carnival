"use client"

import React, { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Send } from "lucide-react"
import { CompactFilePicker } from "@/components/ui/compact-file-picker"

const MASTER_CHANNELS = [
  "مواقع التواصل الاجتماعي", "صندوق الشكاوى", "رابط الشكاوى", "مركز الاتصال",
  "الرسائل النصية", "البريد الإلكتروني", "الموقع الإلكتروني", "الحضور الشخصي", "الفاكس", "تطبيق الهاتف", "أخرى"
]

const MASTER_CAPACITIES = ["مستفيد", "استشاري", "أخرى", "مورد", "مقاول", "مثقفة"]

type ReferenceProject = { id: string; name: string; officer: string; sector?: string; unit?: string; funder?: string }
type ReferenceMinute = { id: string; minuteNumber: string; boxNumber: string; projectNumber: string; projectName: string }
type ParentOperation = { id: string; operationNumber: string; applicantName: string; phone: string; governorate: string | null; directorate: string | null; subDistrict: string | null; villageOrNeighborhood: string | null; projectNumber: string | null; projectName: string | null; subject: string; type: string; createdAt: string }

export default function NewOperationPage() {
  const router = useRouter()
  const [isSaving, setIsSaving] = useState(false)
  const [isCreatingReferral, setIsCreatingReferral] = useState(false)
  const [step, setStep] = useState(1)
  const [operationId, setOperationId] = useState<string | null>(null)
  const [operationNumber, setOperationNumber] = useState<string | null>(null)
  const [categoryHierarchy, setCategoryHierarchy] = useState<Record<string, Record<string, string[]>>>({})
  const [availableGovernorates, setAvailableGovernorates] = useState<string[]>([])
  const [availableDirectorates, setAvailableDirectorates] = useState<string[]>([])
  const [availableIsolations, setAvailableIsolations] = useState<string[]>([])
  const [availableVillages, setAvailableVillages] = useState<string[]>([])
  const [projectResults, setProjectResults] = useState<ReferenceProject[]>([])
  const [registeredMinutes, setRegisteredMinutes] = useState<ReferenceMinute[]>([])
  const [type, setType] = useState("")
  const [operationNature, setOperationNature] = useState<"جديدة" | "مكررة">("جديدة")
  const [parentSearch, setParentSearch] = useState("")
  const [parentResults, setParentResults] = useState<ParentOperation[]>([])
  const [selectedParent, setSelectedParent] = useState<ParentOperation | null>(null)
  const [channel, setChannel] = useState("")
  const [name, setName] = useState("")
  const [gender, setGender] = useState("")
  const [capacity, setCapacity] = useState("")
  const [phone, setPhone] = useState("")
  const [altPhone, setAltPhone] = useState("")
  const [email, setEmail] = useState("")
  const [accusedPerson, setAccusedPerson] = useState("")

  const [province, setProvince] = useState("")
  const [directorate, setDirectorate] = useState("")
  const [isolation, setIsolation] = useState("")
  const [village, setVillage] = useState("")

  const [subject, setSubject] = useState("")
  const [description, setDescription] = useState("")
  const [additionalData, setAdditionalData] = useState("")
  const [attachment1, setAttachment1] = useState<File | null>(null)
  const [errors, setErrors] = useState<Record<string, boolean>>({})

  // حقل رقم المحضر المربوط بصندوق الشكاوى
  const [selectedMinutesId, setSelectedMinutesId] = useState("")
  const [autoFetchedMinutesData, setAutoFetchedMinutesData] = useState<any | null>(null)

  // المرحلة الثانية
  const [mainClass, setMainClass] = useState("")
  const [subClass, setSubClass] = useState("")
  const [subClass2, setSubClass2] = useState("")
  const [sensitivity, setSensitivity] = useState("منخفضة الحساسية")
  const [priority, setPriority] = useState("عادية (افتراضي)")
  const [searchNo, setSearchNo] = useState("")
  const [searchName, setSearchName] = useState("")
  const [referredTo, setReferredTo] = useState("")
  const [internalReply, setInternalReply] = useState("")
  const [attachment2, setAttachment2] = useState<File | null>(null)

  // المرحلة الثالثة
  const [finalClosingText, setFinalClosingText] = useState("")
  const [closingChannel, setClosingChannel] = useState("")
  const [replyMessage, setReplyMessage] = useState("")
  const [attachment3, setAttachment3] = useState<File | null>(null)
  const [finalEvaluation, setFinalEvaluation] = useState("")
  const [requiresAnalysis, setRequiresAnalysis] = useState("نعم")

  const isSimpleType = ["استعلام", "مقترح", "طلب", "إطراء"].includes(type)
  const isComplaintsBox = channel === "صناديق الشكاوى"
  const isReferred = referredTo.trim().length > 0

  const stage1StatusName = attachment1 ? "جديدة" : "مستلمة"
  const stage2StatusName = isReferred ? "التصنيف والإحالة" : "التصنيف والمعالجة"

  const availableSubClasses = mainClass ? Object.keys(categoryHierarchy[mainClass] || {}) : []
  const availableSubClass2s = mainClass && subClass ? categoryHierarchy[mainClass]?.[subClass] || [] : []
  const filteredProjects = projectResults

  useEffect(() => {
    const resumeId = new URLSearchParams(window.location.search).get("resume")
    if (!resumeId) return
    let cancelled = false
    fetch("/api/operations/" + encodeURIComponent(resumeId), { credentials: "same-origin", cache: "no-store" })
      .then(async response => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || "تعذر تحميل العملية المحفوظة.")
        const op = result.operation
        const extra = op.additionalData && typeof op.additionalData === "object" ? op.additionalData : {}
        if (cancelled) return
        setOperationId(op.id)
        setOperationNumber(op.operationNo)
        setType(op.type || "")
        setChannel(op.channel || "")
        setName(op.name || "")
        setGender(op.gender || "")
        setCapacity(op.capacity || "")
        setPhone(op.phone || "")
        setAltPhone(op.altPhone || "")
        setEmail(op.email || "")
        setAccusedPerson(op.accusedPerson || "")
        setProvince(op.province || "")
        setDirectorate(op.directorate || "")
        setIsolation(op.isolation || "")
        setVillage(op.village || "")
        setSubject(op.subject || "")
        setDescription(op.description || "")
        setAdditionalData(typeof extra.additionalData === "string" ? extra.additionalData : "")
        setOperationNature(extra.operationNature === "مكررة" ? "مكررة" : "جديدة")
        setSearchNo(op.projectNo || op.projectNumber || "")
        setSearchName(op.projectName || "")
        setMainClass(op.mainClass || "")
        setSubClass(op.subClass || "")
        setSubClass2(op.subClass2 || "")
        setSensitivity(op.sensitivity || "منخفضة الحساسية")
        setPriority(op.priority || "عادية (افتراضي)")
        setSelectedMinutesId(op.minutesNo || "")
        setReferredTo(op.referredTo || "")
        setInternalReply(op.internalReply || op.officerReply || "")
        setFinalClosingText(op.finalClosingText || op.closure || "")
        setClosingChannel(op.closingChannel || "")
        setReplyMessage(op.replyMessage || op.message || "")
        setFinalEvaluation(op.finalEvaluation || op.evaluation || "")
        setRequiresAnalysis(op.requiresAnalysis || op.needsAnalysis || "نعم")
        if (extra.stage3Saved === true) {
          toast.info("هذه العملية مكتملة ومغلقة بالفعل.")
          router.replace("/operations/" + encodeURIComponent(op.id))
        } else {
          setStep(extra.stage2Saved === true ? 3 : 2)
          toast.success("تم استرجاع بيانات العملية المحفوظة؛ يمكنك استكمال المرحلة التالية.")
        }
      })
      .catch(error => { if (!cancelled) toast.error(error instanceof Error ? error.message : "تعذر استرجاع العملية.") })
    return () => { cancelled = true }
  }, [router])

  useEffect(() => {
    let cancelled = false
    fetch("/api/reference-data?kind=branch-context", { credentials: "same-origin", cache: "no-store" })
      .then(async response => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || "تعذر تحديد محافظات الفرع")
        if (!cancelled) {
          const governorates = Array.isArray(result.governorates) ? result.governorates : []
          setAvailableGovernorates(governorates)
          if (!new URLSearchParams(window.location.search).get("resume")) setProvince(result.defaultGovernorate || (governorates.length === 1 ? governorates[0] : ""))
        }
      })
      .catch(error => { if (!cancelled) toast.error(error instanceof Error ? error.message : "تعذر تحديد محافظات الفرع") })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!province) { setAvailableDirectorates([]); return }
    let cancelled = false
    fetch(`/api/reference-data?kind=locations&level=directorates&governorate=${encodeURIComponent(province)}`, { credentials: "same-origin", cache: "no-store" })
      .then(async response => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || "تعذر تحميل المديريات")
        if (!cancelled) setAvailableDirectorates(result.items || [])
      })
      .catch(error => { if (!cancelled) toast.error(error instanceof Error ? error.message : "تعذر تحميل المديريات") })

    fetch("/api/reference-data?kind=categories", { credentials: "same-origin", cache: "no-store" })
      .then(async response => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || "تعذر تحميل التصنيفات")
        const tree: Record<string, Record<string, string[]>> = {}
        for (const item of result.categories || []) {
          if (!tree[item.primaryCategory]) tree[item.primaryCategory] = {}
          if (!tree[item.primaryCategory][item.subCategory]) tree[item.primaryCategory][item.subCategory] = []
          if (item.secondSubCategory && !tree[item.primaryCategory][item.subCategory].includes(item.secondSubCategory)) {
            tree[item.primaryCategory][item.subCategory].push(item.secondSubCategory)
          }
        }
        if (!cancelled) setCategoryHierarchy(tree)
      })
      .catch(error => { if (!cancelled) toast.error(error instanceof Error ? error.message : "تعذر تحميل التصنيفات") })

    fetch("/api/reference-data?kind=minutes", { credentials: "same-origin", cache: "no-store" })
      .then(async response => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || "تعذر تحميل محاضر الفتح")
        if (!cancelled) setRegisteredMinutes(result.items || [])
      })
      .catch(error => { if (!cancelled) toast.error(error instanceof Error ? error.message : "تعذر تحميل محاضر الفتح") })
    return () => { cancelled = true }
  }, [province])

  useEffect(() => {
    if (!directorate) { setAvailableIsolations([]); return }
    let cancelled = false
    fetch(`/api/reference-data?kind=locations&level=subDistricts&governorate=${encodeURIComponent(province)}&directorate=${encodeURIComponent(directorate)}`, { credentials: "same-origin", cache: "no-store" })
      .then(async response => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || "تعذر تحميل العزل")
        if (!cancelled) setAvailableIsolations(result.items || [])
      })
      .catch(error => { if (!cancelled) toast.error(error instanceof Error ? error.message : "تعذر تحميل العزل") })
    return () => { cancelled = true }
  }, [province, directorate])

  useEffect(() => {
    if (!directorate || !isolation) { setAvailableVillages([]); return }
    let cancelled = false
    fetch(`/api/reference-data?kind=locations&level=villages&governorate=${encodeURIComponent(province)}&directorate=${encodeURIComponent(directorate)}&subDistrict=${encodeURIComponent(isolation)}`, { credentials: "same-origin", cache: "no-store" })
      .then(async response => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || "تعذر تحميل القرى")
        if (!cancelled) setAvailableVillages(result.items || [])
      })
      .catch(error => { if (!cancelled) toast.error(error instanceof Error ? error.message : "تعذر تحميل القرى") })
    return () => { cancelled = true }
  }, [province, directorate, isolation])

  useEffect(() => {
    const query = searchNo.trim() || searchName.trim()
    if (!query) { setProjectResults([]); return }
    let cancelled = false
    const timer = setTimeout(() => {
      fetch(`/api/reference-data?kind=projects&number=${encodeURIComponent(searchNo.trim())}&name=${encodeURIComponent(searchName.trim())}`, { credentials: "same-origin", cache: "no-store" })
        .then(async response => {
          const result = await response.json()
          if (!response.ok) throw new Error(result.error || "تعذر البحث عن المشاريع")
          if (!cancelled) setProjectResults(result.items || [])
        })
        .catch(error => { if (!cancelled) toast.error(error instanceof Error ? error.message : "تعذر البحث عن المشاريع") })
    }, 250)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [searchNo, searchName])

  useEffect(() => {
    if (name) {
      const prefix = gender === "أنثى" ? "الأخت/" : "الأخ/"
      setReplyMessage(`${prefix} ${name} المحترم، بعد الاطلاع على مضمون الشكوى تم اتخاذ اللازم وإغلاق العملية بنجاح.\n\nشكراً لتواصلكم مع إدارة الشكاوى والبلاغات في الصندوق الاجتماعي للتنمية.`)
    }
  }, [name, gender])

  useEffect(() => {
    if (operationNature !== "مكررة") { setParentResults([]); return }
    const query = parentSearch.trim()
    if (query.length < 2) { setParentResults([]); return }
    let cancelled = false
    const timer = setTimeout(() => {
      fetch("/api/operations/lookup?q=" + encodeURIComponent(query), { credentials: "same-origin", cache: "no-store" })
        .then(async response => {
          const result = await response.json()
          if (!response.ok) throw new Error(result.error || "تعذر البحث عن العملية الرئيسة.")
          if (!cancelled) setParentResults(Array.isArray(result.items) ? result.items : [])
        })
        .catch(error => { if (!cancelled) toast.error(error instanceof Error ? error.message : "تعذر البحث عن العملية الرئيسة.") })
    }, 250)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [operationNature, parentSearch])
  const handleSelectMinutes = (minutesId: string) => {
    setSelectedMinutesId(minutesId)
    if (!minutesId) {
      setAutoFetchedMinutesData(null)
      setSearchNo("")
      setSearchName("")
      setReferredTo("")
      return
    }

    const found = registeredMinutes.find(m => m.minuteNumber === minutesId || m.id === minutesId)
    if (found) {
      setAutoFetchedMinutesData(found)
      setSearchNo(found.projectNumber)
      setSearchName(found.projectName)
      setReferredTo("")
      toast.success(`تم استجلاب بيانات المشروع والصندوق آلياً عبر المحضر: ${found.minuteNumber}`)
    }
  }

  const validateStep1 = () => {
    const newErrors: Record<string, boolean> = {}
    if (!type) newErrors.type = true
    if (operationNature === "مكررة" && !selectedParent) newErrors.parent = true
    if (!channel) newErrors.channel = true
    if (!name) newErrors.name = true
    if (!gender) newErrors.gender = true
    if (!capacity) newErrors.capacity = true
    if (!phone || phone.length !== 9) newErrors.phone = true
    if (!province || !availableGovernorates.includes(province)) newErrors.province = true
    if (!directorate) newErrors.directorate = true
    if (!isolation) newErrors.isolation = true
    if (!village) newErrors.village = true
    if (!subject) newErrors.subject = true
    if (!description) newErrors.description = true

    setErrors(newErrors)
    if (Object.keys(newErrors).length > 0) {
      toast.error("يرجى تعبئة جميع الحقول الإلزامية المحددة باللون الأحمر.")
      return false
    }
    if ((type === "شكوى" || type === "بلاغ") && !attachment1) {
      toast.error("عذراً، لا يُسمح الانتقال للمرحلة الثانية للشكاوى والبلاغات بدون إدراج مرفق الاستقبال.")
      return false
    }
    return true
  }

  const validateStep2 = () => {
    if (!searchNo.trim()) {
      toast.error("اختيار مشروع معتمد إلزامي لجميع أنواع العمليات.")
      return false
    }

    if (isComplaintsBox && !selectedMinutesId) {
      toast.error("قناة الاستقبال هي صندوق الشكاوى، ويجب اختيار رقم محضر معتمد من القائمة!")
      return false
    }

    if (isSimpleType) return true

    if (!mainClass || !subClass || !subClass2) {
      toast.error("يرجى استكمال تحديد كافة التصنيفات للشكاوى والبلاغات.")
      return false
    }
    if (!internalReply.trim()) {
      toast.error("يرجى إدخال نص الرد الداخلي للعملية.")
      return false
    }
    return true
  }

  const handleSelectProject = (proj: ReferenceProject) => {
    setSearchNo(proj.id)
    setSearchName(proj.name)
    if (proj.officer) {
      setReferredTo(proj.officer)
      toast.info(`تم استجلاب ضابط المشروع تلقائياً: ${proj.officer}`)
    }
  }

  const saveStage = async (stage: "RECEIPT" | "CLASSIFICATION" | "CLOSING") => {
    if (isSaving) return
    if (stage === "RECEIPT" && !validateStep1()) return
    if (stage === "CLASSIFICATION" && !validateStep2()) return
    if (stage === "CLOSING" && (!finalClosingText.trim() || !finalEvaluation || !attachment3)) {
      toast.error("أكمل نص الإغلاق والتقييم وأرفق مستند الإغلاق قبل الحفظ.")
      return
    }
    if (stage !== "RECEIPT" && !operationId) {
      toast.error("احفظ المرحلة الأولى أولاً حتى يتم إنشاء رقم العملية.")
      return
    }
    setIsSaving(true)
    const payload = {
      stage, operationId,
      type, operationNature, parentOperationId: selectedParent?.id || null,
      parentOperationNumber: selectedParent?.operationNumber || null,
      channel, name, gender, capacity, phone, altPhone, email, accusedPerson,
      province, directorate, isolation, village, subject, description, additionalData,
      mainClass: isSimpleType ? type : mainClass, subClass, subClass2, sensitivity, priority,
      projectNo: searchNo, projectName: searchName, minuteId: selectedMinutesId,
      referredTo, internalReply, finalClosingText, closingChannel,
      replyMessage, finalEvaluation: isSimpleType ? "محقة" : finalEvaluation,
      requiresAnalysis: isSimpleType ? "لا" : requiresAnalysis,
    }
    const formData = new FormData()
    formData.append("payload", JSON.stringify(payload))
    if (stage === "RECEIPT" && attachment1) formData.append("attachment1", attachment1)
    if (stage === "CLASSIFICATION" && attachment2) formData.append("attachment2", attachment2)
    if (stage === "CLOSING" && attachment3) formData.append("attachment3", attachment3)
    try {
      const response = await fetch("/api/operations/stage", { method: "POST", body: formData, credentials: "same-origin" })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result?.error || "تعذر حفظ المرحلة.")
      if (stage === "RECEIPT") {
        const savedId = result?.operation?.id
        const savedNumber = result?.operation?.operationNumber
        if (!savedId || !savedNumber) throw new Error("لم يؤكد الخادم رقم العملية؛ تحقق من السجل قبل إعادة المحاولة.")
        setOperationId(savedId)
        setOperationNumber(savedNumber)
        toast.success(`حُفظت المرحلة الأولى. رقم العملية: ${savedNumber}`)
        setStep(2)
      } else if (stage === "CLASSIFICATION") {
        toast.success("تم حفظ التصنيف والمعالجة بصورة مستقلة.")
        if (type === "إطراء") router.push("/operations")
        else setStep(3)
      } else {
        toast.success(`تم حفظ الرد وإغلاق العملية ${operationNumber || ""} مع مرفق الإغلاق.`)
        router.push("/operations")
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر حفظ المرحلة في قاعدة البيانات.")
    } finally {
      setIsSaving(false)
    }
  }

  const createFormalReferral = async () => {
    if (!operationId) {
      toast.error("احفظ المرحلة الأولى أولاً قبل إنشاء الإحالة.")
      return
    }
    if (!referredTo.trim() || !internalReply.trim()) {
      toast.error("أدخل الجهة المحال إليها ونص الرد أو المطلوب قبل تنفيذ الإحالة.")
      return
    }
    if (isCreatingReferral) return
    setIsCreatingReferral(true)
    try {
      const response = await fetch(`/api/operations/${encodeURIComponent(operationId)}/referrals`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          referredTo: referredTo.trim(),
          reason: internalReply.trim(),
          respondents: referredTo.trim() ? [{ name: referredTo.trim(), projectNumber: searchNo || undefined, projectName: searchName || undefined }] : [],
        }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result?.error || "تعذر تنفيذ الإحالة.")
      toast.success(`تم تنفيذ الإحالة رقم ${result.referral?.referralNumber ?? ""} وحفظها في سجل الإحالات.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر تنفيذ الإحالة.")
    } finally {
      setIsCreatingReferral(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 dir-rtl text-right font-sans">
      <div className="bg-white p-4 rounded-xl shadow-sm border flex justify-between items-center border-l-4 border-l-blue-900">
        <div>
          <h1 className="text-lg font-bold text-slate-900">إدارة العمليات — إدخال عملية جديدة</h1>
          <p className="text-xs text-slate-500 mt-1">{operationNumber ? `رقم العملية المحفوظة: ${operationNumber}` : "يتم حفظ كل مرحلة مستقلة قبل الانتقال للمرحلة التالية."}</p>
        </div>
        <div className="flex gap-2 text-xs font-bold">
          <span className={`px-3 py-1 rounded-lg ${step === 1 ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-600'}`}>1. البيانات الأساسية</span>
          <span className={`px-3 py-1 rounded-lg ${step === 2 ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-600'}`}>2. التصنيف والمعالجة</span>
          <span className={`px-3 py-1 rounded-lg ${step === 3 ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-600'}`}>3. الرد والإغلاق</span>
        </div>
      </div>

      {step === 1 && (
        <Card className="border shadow-sm bg-white">
          <CardHeader className="bg-slate-50 py-3 border-b">
            <CardTitle className="text-sm font-bold text-slate-900">
              الحالة: البيانات الأساسية للعملية ({stage1StatusName}) {type && <span className="text-blue-800 text-xs font-normal">[النوع: {type}]</span>}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold mb-1">نوع العملية *</label>
                <select value={type} onChange={(e) => { setType(e.target.value); setErrors({...errors, type: false}) }} className={`w-full p-2 border rounded-lg bg-white ${errors.type ? 'border-red-500 bg-red-50' : ''}`}>
                  <option value="">-- اختر النوع --</option>
                  <option value="شكوى">شكوى</option>
                  <option value="بلاغ">بلاغ</option>
                  <option value="استعلام">استعلام</option>
                  <option value="مقترح">مقترح</option>
                  <option value="طلب">طلب</option>
                  <option value="إطراء">إطراء</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">طبيعة العملية *</label>
                <select value={operationNature} onChange={event => {
                  const value = event.target.value as "جديدة" | "مكررة"
                  setOperationNature(value)
                  setSelectedParent(null)
                  setParentSearch("")
                  setParentResults([])
                  if (value === "جديدة") setErrors(current => ({ ...current, parent: false }))
                }} className="w-full p-2 border rounded-lg bg-white">
                  <option value="جديدة">جديدة</option>
                  <option value="مكررة">مكررة</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">قناة الاستقبال *</label>
                <select value={channel} onChange={(e) => { setChannel(e.target.value); setErrors({...errors, channel: false}) }} className={`w-full p-2 border rounded-lg bg-white ${errors.channel ? 'border-red-500 bg-red-50' : ''}`}>
                  <option value="">-- اختر القناة --</option>
                  {MASTER_CHANNELS.map(ch => <option key={ch} value={ch}>{ch}</option>)}
                </select>
              </div>
            </div>

            {operationNature === "مكررة" && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2">
                <label className="block font-semibold">رقم العملية الرئيس * — ابحث برقم العملية أو اسم مقدمها أو رقم هاتفه</label>
                <Input value={parentSearch} onChange={event => { setParentSearch(event.target.value); setSelectedParent(null) }} placeholder="رقم العملية / الاسم / الهاتف" />
                {!selectedParent && parentResults.length > 0 && (
                  <div className="max-h-48 overflow-y-auto rounded-lg border bg-white">
                    {parentResults.map(item => <button key={item.id} type="button" onClick={() => {
                      setSelectedParent(item)
                      setParentSearch(item.operationNumber + " — " + item.applicantName)
                      setName(item.applicantName)
                      setPhone(item.phone)
                      setProvince(item.governorate || "")
                      setDirectorate(item.directorate || "")
                      setIsolation(item.subDistrict || "")
                      setVillage(item.villageOrNeighborhood || "")
                      setSearchNo(item.projectNumber || "")
                      setSearchName(item.projectName || "")
                      setErrors(current => ({ ...current, parent: false }))
                    }} className="block w-full border-b p-2 text-right hover:bg-blue-50">
                      <span className="block font-bold">{item.operationNumber} — {item.applicantName}</span>
                      <span className="text-slate-500">{item.phone} | {item.subject} | {item.projectName || "بدون مشروع"}</span>
                    </button>)}
                  </div>
                )}
                {selectedParent && <p className="font-semibold text-emerald-800">تم ربط العملية الرئيسة: {selectedParent.operationNumber}. جرى استجلاب بيانات مقدم العملية والموقع والمشروع.</p>}
                {errors.parent && <p className="text-red-700">يجب اختيار العملية الرئيسة للعمليات المكررة.</p>}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block font-semibold mb-1">اسم مقدم العملية *</label>
                <Input value={name} onChange={(e) => { setName(e.target.value); setErrors({...errors, name: false}) }} placeholder="الاسم الثلاثي" className={errors.name ? 'border-red-500 bg-red-50' : ''} />
              </div>
              <div>
                <label className="block font-semibold mb-1">الجنس *</label>
                <select value={gender} onChange={(e) => { setGender(e.target.value); setErrors({...errors, gender: false}) }} className={`w-full p-2 border rounded-lg bg-white ${errors.gender ? 'border-red-500 bg-red-50' : ''}`}>
                  <option value="">-- اختر الجنس --</option>
                  <option value="ذكر">ذكر</option>
                  <option value="أنثى">أنثى</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">صفة الشاكي *</label>
                <select value={capacity} onChange={(e) => { setCapacity(e.target.value); setErrors({...errors, capacity: false}) }} className={`w-full p-2 border rounded-lg bg-white ${errors.capacity ? 'border-red-500 bg-red-50' : ''}`}>
                  <option value="">-- اختر الصفة --</option>
                  {MASTER_CAPACITIES.map(cap => <option key={cap} value={cap}>{cap}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block font-semibold mb-1">رقم الهاتف (9 أرقام) *</label>
                <Input value={phone} onChange={(e) => { setPhone(e.target.value); setErrors({...errors, phone: false}) }} placeholder="7xxxxxxxx" maxLength={9} className={errors.phone ? 'border-red-500 bg-red-50' : ''} />
              </div>
              <div>
                <label className="block font-semibold mb-1">هاتف آخر (اختياري)</label>
                <Input value={altPhone} onChange={(e) => setAltPhone(e.target.value)} placeholder="رقم إضافي" />
              </div>
              <div>
                <label className="block font-semibold mb-1">البريد الإلكتروني (اختياري)</label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="example@domain.com" />
              </div>
            </div>

            {/* بيانات الموقع */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-lg border">
              <div>
                <label className="block font-semibold mb-1">المحافظة</label>
                {availableGovernorates.length === 1 ? (
                  <Input value={province} disabled className="bg-slate-200 font-bold text-blue-900" />
                ) : (
                  <select value={province} onChange={(e) => { setProvince(e.target.value); setDirectorate(""); setIsolation(""); setVillage(""); }} className="w-full p-2 border rounded-lg bg-white">
                    <option value="">-- اختر المحافظة --</option>
                    {availableGovernorates.map(item => <option key={item} value={item}>{item}</option>)}
                  </select>
                )}
              </div>
              <div>
                <label className="block font-semibold mb-1">المديرية *</label>
                <select value={directorate} onChange={(e) => { setDirectorate(e.target.value); setIsolation(""); setVillage(""); setErrors({...errors, directorate: false}) }} className={`w-full p-2 border rounded-lg bg-white ${errors.directorate ? 'border-red-500 bg-red-50' : ''}`}>
                  <option value="">-- اختر المديرية --</option>
                  {availableDirectorates.map(dir => <option key={dir} value={dir}>{dir}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">العزلة *</label>
                <select value={isolation} onChange={(e) => { setIsolation(e.target.value); setVillage(""); setErrors({...errors, isolation: false}) }} className={`w-full p-2 border rounded-lg bg-white ${errors.isolation ? 'border-red-500 bg-red-50' : ''}`}>
                  <option value="">-- اختر العزلة --</option>
                  {availableIsolations.map(iso => <option key={iso} value={iso}>{iso}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">القرية / الحي *</label>
                <select value={village} onChange={(e) => { setVillage(e.target.value); setErrors({...errors, village: false}) }} className={`w-full p-2 border rounded-lg bg-white ${errors.village ? 'border-red-500 bg-red-50' : ''}`}>
                  <option value="">-- اختر القرية/الحي --</option>
                  {availableVillages.map(vil => <option key={vil} value={vil}>{vil}</option>)}
                </select>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">موضوع العملية *</label>
                <Input value={subject} onChange={(e) => { setSubject(e.target.value); setErrors({...errors, subject: false}) }} placeholder="عنوان مختصر" className={errors.subject ? 'border-red-500 bg-red-50' : ''} />
              </div>
              <div>
                <label className="block font-semibold mb-1">ملخص الشكوى / العملية *</label>
                <Textarea rows={3} value={description} onChange={(e) => { setDescription(e.target.value); setErrors({...errors, description: false}) }} placeholder="وصف كامل..." className={errors.description ? 'border-red-500 bg-red-50' : ''} />
              </div>
              <div>
                <label className="block font-semibold mb-1">بيانات إضافية</label>
                <Textarea rows={2} value={additionalData} onChange={event => setAdditionalData(event.target.value)} placeholder="أي تفاصيل أو معلومات مساندة للعملية..." />
              </div>
              <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between">
                <span className="font-bold text-amber-900 text-[11px]">📎 إدراج مرفق الاستقبال (إلزامي للشكاوى والبلاغات)</span>
                <CompactFilePicker label="إرفاق مستند الاستقبال" selectedText={attachment1?.name} onFiles={files => setAttachment1(files[0] || null)} />
              </div>
            </div>

            <div className="flex justify-end pt-4">
              <Button onClick={() => void saveStage("RECEIPT")} disabled={isSaving} className="bg-blue-900 text-white font-bold">{isSaving ? "جارٍ حفظ المرحلة..." : "حفظ المرحلة الأولى والمتابعة"}</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <Card className="border shadow-sm bg-white">
          <CardHeader className="bg-slate-50 py-3 border-b">
            <CardTitle className="text-sm font-bold">
              المرحلة الثانية · التصنيف والمعالجة {isSimpleType && <span className="text-emerald-700 font-normal">[عملية مبسطة]</span>}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-4 text-xs">
            {!isSimpleType ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">التصنيف الرئيسي *</label>
                  <select value={mainClass} onChange={(e) => { setMainClass(e.target.value); setSubClass(""); setSubClass2(""); }} className="w-full p-2 border rounded-lg bg-white">
                    <option value="">-- اختر الرئيسي --</option>
                    {Object.keys(categoryHierarchy).map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">التصنيف الفرعي *</label>
                  <select value={subClass} onChange={(e) => { setSubClass(e.target.value); setSubClass2(""); }} className="w-full p-2 border rounded-lg bg-white">
                    <option value="">-- اختر الفرعي --</option>
                    {availableSubClasses.map(sc => <option key={sc} value={sc}>{sc}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">التصنيف الفرعي الثاني *</label>
                  <select value={subClass2} onChange={(e) => setSubClass2(e.target.value)} className="w-full p-2 border rounded-lg bg-white">
                    <option value="">-- اختر الفرعي الثاني --</option>
                    {availableSubClass2s.map(sc2 => <option key={sc2} value={sc2}>{sc2}</option>)}
                  </select>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 font-bold">
                ✓ تم تصنيف العملية تلقائياً وتجاوز فقرة التصنيفات المعقدة.
              </div>
            )}

            {/* الربط الإلزامي لمحاضر الفتح إذا كانت القناة هي "صناديق الشكاوى" */}
            <div className="bg-slate-50 p-4 rounded-xl border space-y-3">
              {isComplaintsBox ? (
                <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl space-y-3">
                  <span className="font-bold text-blue-900">🔗 ربط العملية بمحضر فتح صندوق معتمد (إلزامي):</span>
                  <div>
                    <label className="block font-semibold mb-1">اختر رقم المحضر من السجل المعتمد *</label>
                    <select value={selectedMinutesId} onChange={(e) => handleSelectMinutes(e.target.value)} className="w-full p-2.5 border rounded-lg bg-white font-bold font-mono text-slate-800">
                      <option value="">-- اختر رقم المحضر المقيد مسبقاً --</option>
                      {registeredMinutes.map(m => (
                        <option key={m.id} value={m.minuteNumber}>
                          {m.minuteNumber} | صندوق: {m.boxNumber} | مشروع: {m.projectNumber} - {m.projectName}
                        </option>
                      ))}
                    </select>
                  </div>

                  {autoFetchedMinutesData && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg grid grid-cols-2 md:grid-cols-3 gap-2 text-emerald-900 font-semibold">
                      <div>• رقم المحضر: <span className="font-mono font-bold">{autoFetchedMinutesData.minuteNumber}</span></div>
                      <div>• رقم الصندوق: <span className="font-mono font-bold">{autoFetchedMinutesData.boxNumber}</span></div>
                      <div>• رقم المشروع: <span className="font-mono font-bold">{autoFetchedMinutesData.projectNumber}</span></div>
                      <div className="col-span-2">• اسم المشروع: <span className="font-bold">{autoFetchedMinutesData.projectName}</span></div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <label className="block font-bold text-slate-800">بيانات المشاريع (البحث بالرقم أو بالكلمات):</label>
                  <div className="flex flex-col md:flex-row gap-3 items-start">
                    <div className="w-full md:w-36">
                      <label className="block text-[11px] font-semibold mb-1 text-blue-900">رقم المشروع:</label>
                      <Input value={searchNo} onChange={(e) => setSearchNo(e.target.value)} placeholder="800-..." className="bg-white font-mono text-xs w-full" />
                    </div>
                    <div className="flex-1 w-full">
                      <label className="block text-[11px] font-semibold mb-1 text-blue-900">اسم المشروع (بحث تفاعلي):</label>
                      <Input value={searchName} onChange={(e) => setSearchName(e.target.value)} placeholder="اكتب كلمة أو كلمتين للمطابقة..." className="bg-white w-full" />
                    </div>
                  </div>

                  {filteredProjects.length > 0 && (searchNo || searchName) && (
                    <div className="mt-2 max-h-36 overflow-y-auto border bg-white rounded-lg p-2 space-y-1">
                      {filteredProjects.map(p => (
                        <div key={p.id} onClick={() => handleSelectProject(p)} className="p-2 hover:bg-blue-50 cursor-pointer rounded flex justify-between items-center text-[11px]">
                          <span className="font-bold font-mono text-blue-900">{p.id}</span>
                          <span className="truncate max-w-md">{p.name}</span>
                          <span className="text-slate-400 font-normal">[{p.officer}]</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {!isSimpleType && (
              <div className="bg-slate-50 p-4 rounded-xl border space-y-3">
                <div>
                  <label className="block font-semibold mb-1">الإحالة إلى / ضابط المشروع (يستجلب تلقائياً)</label>
                  <Input value={referredTo} onChange={(e) => setReferredTo(e.target.value)} placeholder="اسم ضابط المشروع المسند إليه..." className="bg-white font-bold" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">نص الرد الداخلي *</label>
                  <Textarea rows={3} value={internalReply} onChange={(e) => setInternalReply(e.target.value)} placeholder="إفادة المعني بالرد..." />
                </div>
                <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-between">
                  <span className="font-bold text-blue-900 text-[11px]">📎 إدراج مرفق الرد الداخلي / المعالجة</span>
                  <CompactFilePicker label="إرفاق مستند الرد الداخلي" selectedText={attachment2?.name} onFiles={files => setAttachment2(files[0] || null)} />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
              <Button variant="outline" onClick={() => setStep(1)}>السابق</Button>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => void createFormalReferral()} disabled={isSaving || isCreatingReferral || !operationId || !referredTo.trim() || !internalReply.trim()} className="gap-2 border-blue-300 text-blue-900">
                  <Send className="size-4" />
                  {isCreatingReferral ? "جارٍ تنفيذ الإحالة..." : "تنفيذ الإحالة"}
                </Button>
                <Button onClick={() => void saveStage("CLASSIFICATION")} disabled={isSaving || isCreatingReferral} className="bg-blue-900 text-white font-bold">
                  {isSaving ? "جارٍ حفظ المرحلة..." : "حفظ المرحلة الثانية والمتابعة"}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 3 && type !== "إطراء" && (
        <Card className="border border-emerald-300 shadow-sm bg-white">
          <CardHeader className="bg-emerald-50/60 py-3 border-b border-emerald-200">
            <CardTitle className="text-sm font-bold text-emerald-900">المرحلة الثالثة · الرد النهائي والإغلاق</CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">الرد النهائي / نص الإغلاق *</label>
              <Textarea rows={3} value={finalClosingText} onChange={(e) => setFinalClosingText(e.target.value)} placeholder="اكتب نص الرد النهائي للإغلاق..." />
            </div>

            <div>
              <label className="block font-semibold mb-1">قناة إرسال الرد للشاكي *</label>
              <select value={closingChannel} onChange={(e) => setClosingChannel(e.target.value)} className="w-full p-2 border rounded-lg bg-white">
                <option value="">-- اختر قناة الإرسال --</option>
                <option value="مواقع التواصل الاجتماعي">مواقع التواصل الاجتماعي</option>
                <option value="يد بيد">يد بيد</option>
                <option value="الرسائل القصيرة">الرسائل القصيرة</option>
                <option value="المعالجة في الميدان">المعالجة في الميدان</option>
                <option value="البريد الإلكتروني">البريد الإلكتروني</option>
                <option value="الفاكس">الفاكس</option>
                <option value="مركز الاتصال">مركز الاتصال</option>
                <option value="أخرى">أخرى</option>
              </select>
            </div>

            <div className="p-4 bg-blue-50/60 rounded-xl border border-blue-200 space-y-2">
              <label className="block font-bold text-blue-900">نص رسالة الرد للشاكي (مؤتمت):</label>
              <Textarea rows={3} value={replyMessage} onChange={(e) => setReplyMessage(e.target.value)} className="bg-white" />
            </div>

            <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between">
              <span className="font-bold text-amber-900 text-[11px]">📎 إدراج مرفق الإغلاق النهائي</span>
              <CompactFilePicker label="إرفاق مستند الإغلاق النهائي" selectedText={attachment3?.name} onFiles={files => setAttachment3(files[0] || null)} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block font-semibold mb-1">التقييم *</label>
                <select value={finalEvaluation} onChange={(e) => setFinalEvaluation(e.target.value)} className="w-full p-2 border rounded-lg bg-white">
                  <option value="">-- اختر التقييم --</option>
                  <option value="محقة">محقة</option>
                  <option value="شكوى غير دقيقة">شكوى غير دقيقة</option>
                  <option value="غير محقة">غير محقة</option>
                  <option value="كيدية">كيدية</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">هل العملية تتطلب التحليل؟ *</label>
                <select value={requiresAnalysis} onChange={(e) => setRequiresAnalysis(e.target.value)} className="w-full p-2 border rounded-lg bg-white">
                  <option value="نعم">نعم</option>
                  <option value="لا">لا</option>
                </select>
              </div>
            </div>

            <div className="flex justify-between pt-4">
              <Button variant="outline" onClick={() => setStep(2)}>السابق</Button>
              <Button onClick={() => void saveStage("CLOSING")} disabled={isSaving} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6">
                {isSaving ? "جارٍ حفظ المرحلة..." : "حفظ المرحلة الثالثة وإغلاق العملية ✓"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}