"use client"

import React, { useEffect, useState } from "react"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import FieldFormContent from "./components/FieldFormContent"

interface CommitteeMember {
  id: number
  name: string
  gender: "ذكر" | "أنثى"
  role: string
  phone1: string
  phone2?: string
  absenceReason?: string
  notes?: string
}

interface ProjectTeamMember {
  id: number
  name: string
  role: "استشاري" | "مهندس استشاري" | "فني مقيم" | "مجتمعي"
  gender: "ذكر" | "أنثى"
  phone: string
  attendance: "حاضر" | "غائب"
  absenceReason?: string
  notes?: string
}

interface AwarenessSession {
  id: number
  date: string
  place: string
  description: string
  males: number | ""
  females: number | ""
}

function createAwarenessRequestKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `awareness-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export default function FieldManagementPage() {
  const [currentView, setCurrentView] = useState<"dashboard" | "form">("dashboard")
  const [isSaving, setIsSaving] = useState(false)
  const [attachmentFiles, setAttachmentFiles] = useState<Array<{ file: File; section: "team" | "report" }>>([])
  const [requestKey, setRequestKey] = useState(createAwarenessRequestKey)
  const [draftRestored, setDraftRestored] = useState(false)
  const [awarenessMode, setAwarenessMode] = useState<"أساسية" | "تكرار">("أساسية")
  const [projectType, setProjectType] = useState<"ميداني" | "تدريبي" | "أخرى">("ميداني")

  const [searchNo, setSearchNo] = useState("")
  const [searchName, setSearchName] = useState("")
  const [selectedProject, setSelectedProject] = useState<any | null>(null)
  const [filterCardStatus, setFilterCardStatus] = useState<string | null>(null)
  const [dashboardSearch, setDashboardSearch] = useState("")
  const [dashboardFunder, setDashboardFunder] = useState("all")
  const [dashboardSector, setDashboardSector] = useState("all")
  const [dashboardProjectType, setDashboardProjectType] = useState("all")
  const [dashboardAwarenessStatus, setDashboardAwarenessStatus] = useState("all")
  const [dashboardBranch, setDashboardBranch] = useState("all")
  const [dashboardUnit, setDashboardUnit] = useState("all")
  const [dashboardOfficer, setDashboardOfficer] = useState("all")
  const [openedProject, setOpenedProject] = useState<any | null>(null)

  const [projectsList, setProjectsList] = useState<Array<{ id: string; name: string; sector: string; funder: string; officer: string; unit: string; branch: string; projectType: string; projectStatus: string; governorate: string; directorate: string; progress: string; details: Record<string, unknown>; status: string; date: string }>>([])
  const [projectsLoading, setProjectsLoading] = useState(true)
  const [projectsError, setProjectsError] = useState("")
  const [awarenessReports, setAwarenessReports] = useState<Array<{
    id: string
    projectNumber: string
    projectName?: string
    activityDate: string
    awarenessType: string
    attachments: Array<{ id: string; fileName: string; mimeType: string; fileSize: number; section: string }>
    boxes: Array<{ id: string; boxNumber: string; installLocation: string; installDate: string; status: string }>
  }>>([])

  const [awarenessExecuter, setAwarenessExecuter] = useState("")
  const [awarenessDate, setAwarenessDate] = useState("")
  const [awarenessPlace, setAwarenessPlace] = useState("")
  const [awarenessDescription, setAwarenessDescription] = useState("")
  const [activitySubject, setActivitySubject] = useState("")
  const [activityObjective, setActivityObjective] = useState("")
  const [activityDuration, setActivityDuration] = useState("")
  const [directBeneficiaries, setDirectBeneficiaries] = useState<number | "">(0)
  const [indirectBeneficiaries, setIndirectBeneficiaries] = useState<number | "">(0)
  
  const [repeatedSessions, setRepeatedSessions] = useState<AwarenessSession[]>([])

  const [postersCount, setPostersCount] = useState<number>(0)
  const [brochuresCount, setBrochuresCount] = useState<number>(0)
  const [brochuresTarget, setBrochuresTarget] = useState("")
  const [postersLocation, setPostersLocation] = useState("")

  const [hasCommunityCommittee, setHasCommunityCommittee] = useState<"نعم" | "لا">("نعم")
  const [committeeNoReason, setCommitteeNoReason] = useState("")
  const [committeeNotTrainedReason, setCommitteeNotTrainedReason] = useState("")
  const [isCommitteeTrained, setIsCommitteeTrained] = useState<"نعم" | "لا">("نعم")
  const [committeeTrainer, setCommitteeTrainer] = useState("")
  const [committeeType, setCommitteeType] = useState("")
  const [trainingDate, setTrainingDate] = useState("")
  const [trainingPlace, setTrainingPlace] = useState("")
  const [trainingDescription, setTrainingDescription] = useState("")

  const [presentMembers, setPresentMembers] = useState<CommitteeMember[]>([])

  const [absentMembers, setAbsentMembers] = useState<CommitteeMember[]>([])

  const [projectTeam, setProjectTeam] = useState<ProjectTeamMember[]>([])

  const [hasBox, setHasBox] = useState<"نعم" | "لا">("نعم")
  const [noBoxReason, setNoBoxReason] = useState("")
  const [boxCount, setBoxCount] = useState<number>(0)
  const [boxNumber, setBoxNumber] = useState("")
  const [boxHangDate, setBoxHangDate] = useState("")
  const [boxLocation, setBoxLocation] = useState("")
  const [boxChoiceReason, setBoxChoiceReason] = useState("")
  const [boxChooserName, setBoxChooserName] = useState("")
  const [boxes, setBoxes] = useState<Array<{ boxNumber: string; installDate: string; location: string; reason: string; chosenBy: string }>>([
    { boxNumber: "", installDate: "", location: "", reason: "", chosenBy: "" },
  ])

  const [hasBoard, setHasBoard] = useState<"نعم" | "لا">("نعم")
  const [noBoardReason, setNoBoardReason] = useState("")
  const [boardCount, setBoardCount] = useState<number>(1)
  const [boardLocation, setBoardLocation] = useState("")
  const [boardReason, setBoardReason] = useState("")

  const [hasMinutesBook, setHasMinutesBook] = useState<"نعم" | "لا">("نعم")
  const [noMinutesBookReason, setNoMinutesBookReason] = useState("")
  const [receiverName, setReceiverName] = useState("")
  const [receiverRole, setReceiverRole] = useState("")
  const [receiverPhone, setReceiverPhone] = useState("")
  const [minutesBookNotes, setMinutesBookNotes] = useState("")

  useEffect(() => {
    let cancelled = false
    setProjectsLoading(true)
    setProjectsError("")
    fetch("/api/reference-data?kind=projects", { cache: "no-store", credentials: "same-origin" })
      .then(async response => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || "تعذر جلب المشاريع المعتمدة.")
        return result
      })
      .then(result => {
        if (cancelled) return
        const items = Array.isArray(result.items) ? result.items : []
        setProjectsList(items.map((item: any) => {
          const details = item.details && typeof item.details === "object" && !Array.isArray(item.details) ? item.details as Record<string, unknown> : {}
          const field = (...keys: string[]) => {
            for (const key of keys) {
              const value = details[key]
              if (typeof value === "string" && value.trim()) return value.trim()
              if (typeof value === "number") return String(value)
            }
            return ""
          }
          return {
            id: String(item.id || ""), name: String(item.name || ""),
            sector: String(item.sector || ""), funder: String(item.funder || ""),
            officer: String(item.officer || ""), unit: String(item.unit || ""), branch: String(item.branch || ""),
            projectType: field("نوع المشروع", "طبيعة المشروع", "projectType", "project_type") || "غير محدد",
            projectStatus: field("حالة المشروع", "status", "WORKING_STATUS", "PROJ_STAGE_STATUS") || "غير متوفر",
            governorate: field("المحافظة", "governorate"), directorate: field("المديرية", "directorate"),
            progress: field("الانجاز المادي", "نسبة الإنجاز", "progress", "physicalProgress"),
            details, status: "لم تسجل التوعية بعد", date: "-",
          }
        }).filter((item: { id: string; name: string }) => item.id && item.name))
      })
      .catch(error => { if (!cancelled) setProjectsError(error instanceof Error ? error.message : "تعذر جلب المشاريع.") })
      .finally(() => { if (!cancelled) setProjectsLoading(false) })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    let cancelled = false
    fetch("/api/field-awareness", { cache: "no-store", credentials: "same-origin" })
      .then(async response => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || "تعذر جلب تقارير التوعية.")
        return Array.isArray(result.items) ? result.items : []
      })
      .then(items => {
        if (!cancelled) setAwarenessReports(items.map((item: any) => ({
          id: String(item.id || ""),
          projectNumber: String(item.projectNumber || ""),
          projectName: String(item.projectName || ""),
          activityDate: String(item.activityDate || ""),
          awarenessType: String(item.awarenessType || ""),
          attachments: Array.isArray(item.files) ? item.files.map((file: any) => ({
            id: String(file.id || ""), fileName: String(file.fileName || ""),
            mimeType: String(file.mimeType || ""), fileSize: Number(file.fileSize || 0), section: String(file.section || "report"),
          })) : [],
          boxes: Array.isArray(item.boxes) ? item.boxes.map((box: any) => ({
            id: String(box.id || ""), boxNumber: String(box.boxNumber || ""),
            installLocation: String(box.installLocation || ""), installDate: String(box.installDate || ""),
            status: String(box.status || ""),
          })) : [],
        })))
      })
      .catch(error => { if (!cancelled) toast.error(error instanceof Error ? error.message : "تعذر جلب تقارير التوعية.") })
    return () => { cancelled = true }
  }, [])

  const filteredProjects = projectsList.filter(p => {
    const matchNo = searchNo ? p.id.includes(searchNo) : true
    const matchName = searchName ? p.name.includes(searchName) : true
    return matchNo && matchName
  })

  const handleSelectProject = (p: (typeof projectsList)[number]) => {
    setSelectedProject(p)
    setSearchNo(p.id)
    setSearchName(p.name)
    toast.success(`تم استجلاب بيانات المشروع: ${p.id}`)
  }

  const totalCalculatedMales = repeatedSessions.reduce((acc, s) => acc + (Number(s.males) || 0), 0)
  const totalCalculatedFemales = repeatedSessions.reduce((acc, s) => acc + (Number(s.females) || 0), 0)
  const totalBeneficiaries = totalCalculatedMales + totalCalculatedFemales

  const presentMales = presentMembers.filter(m => m.gender === "ذكر").length
  const presentFemales = presentMembers.filter(m => m.gender === "أنثى").length
  const absentMales = absentMembers.filter(m => m.gender === "ذكر").length
  const absentFemales = absentMembers.filter(m => m.gender === "أنثى").length

  const handleOpenForm = (proj?: any, mode: "أساسية" | "تكرار" = "أساسية") => {
    if (proj) {
      setSelectedProject(proj)
      setSearchNo(proj.id)
      setSearchName(proj.name)
    }
    setAwarenessMode(mode)
    setCurrentView("form")
    toast.success(`فتح نموذج إدخال التقارير (${mode})`)
  }

  const buildFieldPayload = () => ({
    awarenessMode, projectType, searchNo, searchName, selectedProject, awarenessExecuter, awarenessDate, awarenessPlace,
    awarenessDescription, activitySubject, activityObjective, activityDuration,
    directBeneficiaries: Number(directBeneficiaries || 0),
    indirectBeneficiaries: Number(indirectBeneficiaries || 0),
    repeatedSessions: repeatedSessions.map(session => ({ ...session, males: Number(session.males || 0), females: Number(session.females || 0) })), brochuresCount, postersCount, brochuresTarget, postersLocation,
    hasCommunityCommittee, committeeNoReason, isCommitteeTrained, committeeNotTrainedReason,
    committeeTrainer, committeeType, trainingDate, trainingPlace, trainingDescription,
    presentMembers, absentMembers, projectTeam, hasBox, noBoxReason,
    boxCount: boxes.length, boxes, boxNumber, boxHangDate, boxLocation, boxChoiceReason, boxChooserName, hasBoard, noBoardReason,
    boardCount, boardLocation, boardReason, hasMinutesBook, noMinutesBookReason,
    receiverName, receiverRole, receiverPhone, minutesBookNotes,
  })

  const saveDraftToBrowser = () => {
    try {
      localStorage.setItem(
        "field-management-current-draft-v1",
        JSON.stringify({ ...buildFieldPayload(), requestKey, savedAt: new Date().toISOString(), status: "مسودة" }),
      )
      toast.success("تم حفظ المسودة على هذا المتصفح. ستبقى متاحة عند العودة من المتصفح نفسه.")
    } catch {
      toast.error("تعذر حفظ المسودة محلياً. تحقق من مساحة التخزين في المتصفح.")
    }
  }

  const handleQuickSave = () => saveDraftToBrowser()

  const handleFinalSave = async () => {
    if (isSaving) return
    if (!selectedProject?.id || !searchNo.trim()) {
      toast.error("اختر مشروعاً معتمداً قبل حفظ تقرير التوعية.")
      return
    }
    setIsSaving(true)
    try {
      const payload = {
        ...buildFieldPayload(),
        requestKey,
      }
      const formData = new FormData()
      formData.append("payload", JSON.stringify(payload))
      attachmentFiles.forEach(entry => {
        formData.append("attachments", entry.file, entry.file.name)
        formData.append("attachmentSections", entry.section)
      })
      const response = await fetch("/api/field-awareness", {
        method: "POST",
        credentials: "same-origin",
        body: formData,
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "تعذر حفظ تقرير التوعية.")
      localStorage.removeItem("field-management-current-draft-v1")
      const reportsResponse = await fetch("/api/field-awareness", { cache: "no-store", credentials: "same-origin" })
      if (reportsResponse.ok) {
        const reportsResult = await reportsResponse.json()
        setAwarenessReports((reportsResult.items || []).map((item: any) => ({
          id: String(item.id || ""),
          projectNumber: String(item.projectNumber || ""),
          projectName: String(item.projectName || ""),
          activityDate: String(item.activityDate || ""),
          awarenessType: String(item.awarenessType || ""),
          attachments: Array.isArray(item.files) ? item.files.map((file: any) => ({
            id: String(file.id || ""), fileName: String(file.fileName || ""),
            mimeType: String(file.mimeType || ""), fileSize: Number(file.fileSize || 0), section: String(file.section || "report"),
          })) : [],
          boxes: Array.isArray(item.boxes) ? item.boxes.map((box: any) => ({
            id: String(box.id || ""), boxNumber: String(box.boxNumber || ""),
            installLocation: String(box.installLocation || ""), installDate: String(box.installDate || ""),
            status: String(box.status || ""),
          })) : [],
        })))
      }
      setRequestKey(createAwarenessRequestKey())
      setAttachmentFiles([])
      toast.success(`تم حفظ تقرير التوعية مركزياً. رقم السجل: ${result.item?.id || "تم التأكيد"}`)
      setCurrentView("dashboard")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر حفظ التقرير مركزياً. بقيت المسودة محفوظة على هذا المتصفح.")
    } finally {
      setIsSaving(false)
    }
  }

  // استعادة آخر مسودة محفوظة عند فتح الصفحة من المتصفح نفسه.
  useEffect(() => {
    try {
      const raw = localStorage.getItem("field-management-current-draft-v1")
      if (raw) {
        const draft = JSON.parse(raw)
        if (draft && typeof draft === "object") {
          if (draft.awarenessMode) setAwarenessMode(draft.awarenessMode)
          if (draft.projectType) setProjectType(draft.projectType)
          if (typeof draft.searchNo === "string") setSearchNo(draft.searchNo)
          if (typeof draft.searchName === "string") setSearchName(draft.searchName)
          if (draft.selectedProject) setSelectedProject(draft.selectedProject)
          if (typeof draft.requestKey === "string" && draft.requestKey.trim()) setRequestKey(draft.requestKey)
          if (typeof draft.awarenessExecuter === "string") setAwarenessExecuter(draft.awarenessExecuter)
          if (typeof draft.awarenessDate === "string") setAwarenessDate(draft.awarenessDate)
          if (typeof draft.awarenessPlace === "string") setAwarenessPlace(draft.awarenessPlace)
          if (typeof draft.awarenessDescription === "string") setAwarenessDescription(draft.awarenessDescription)
          if (typeof draft.activitySubject === "string") setActivitySubject(draft.activitySubject)
          if (typeof draft.activityObjective === "string") setActivityObjective(draft.activityObjective)
          if (typeof draft.activityDuration === "string") setActivityDuration(draft.activityDuration)
          if (typeof draft.directBeneficiaries === "number" || draft.directBeneficiaries === "") setDirectBeneficiaries(draft.directBeneficiaries)
          if (typeof draft.indirectBeneficiaries === "number" || draft.indirectBeneficiaries === "") setIndirectBeneficiaries(draft.indirectBeneficiaries)
          if (Array.isArray(draft.repeatedSessions)) setRepeatedSessions(draft.repeatedSessions)
          if (typeof draft.brochuresCount === "number") setBrochuresCount(draft.brochuresCount)
          if (typeof draft.postersCount === "number") setPostersCount(draft.postersCount)
          if (typeof draft.brochuresTarget === "string") setBrochuresTarget(draft.brochuresTarget)
          if (typeof draft.postersLocation === "string") setPostersLocation(draft.postersLocation)
          if (draft.hasCommunityCommittee) setHasCommunityCommittee(draft.hasCommunityCommittee)
          if (typeof draft.committeeNoReason === "string") setCommitteeNoReason(draft.committeeNoReason)
          if (draft.isCommitteeTrained) setIsCommitteeTrained(draft.isCommitteeTrained)
          if (typeof draft.committeeNotTrainedReason === "string") setCommitteeNotTrainedReason(draft.committeeNotTrainedReason)
          if (typeof draft.committeeTrainer === "string") setCommitteeTrainer(draft.committeeTrainer)
          if (typeof draft.committeeType === "string") setCommitteeType(draft.committeeType)
          if (typeof draft.trainingDate === "string") setTrainingDate(draft.trainingDate)
          if (typeof draft.trainingPlace === "string") setTrainingPlace(draft.trainingPlace)
          if (typeof draft.trainingDescription === "string") setTrainingDescription(draft.trainingDescription)
          if (Array.isArray(draft.presentMembers)) setPresentMembers(draft.presentMembers)
          if (Array.isArray(draft.absentMembers)) setAbsentMembers(draft.absentMembers)
          if (Array.isArray(draft.projectTeam)) setProjectTeam(draft.projectTeam)
          if (draft.hasBox) setHasBox(draft.hasBox)
          if (typeof draft.noBoxReason === "string") setNoBoxReason(draft.noBoxReason)
          if (typeof draft.boxCount === "number") setBoxCount(draft.boxCount)
          if (typeof draft.boxNumber === "string") setBoxNumber(draft.boxNumber)
          if (typeof draft.boxHangDate === "string") setBoxHangDate(draft.boxHangDate)
          if (typeof draft.boxLocation === "string") setBoxLocation(draft.boxLocation)
          if (typeof draft.boxChoiceReason === "string") setBoxChoiceReason(draft.boxChoiceReason)
          if (typeof draft.boxChooserName === "string") setBoxChooserName(draft.boxChooserName)
          if (Array.isArray(draft.boxes)) setBoxes(draft.boxes)
          if (draft.hasBoard) setHasBoard(draft.hasBoard)
          if (typeof draft.noBoardReason === "string") setNoBoardReason(draft.noBoardReason)
          if (typeof draft.boardCount === "number") setBoardCount(draft.boardCount)
          if (typeof draft.boardLocation === "string") setBoardLocation(draft.boardLocation)
          if (typeof draft.boardReason === "string") setBoardReason(draft.boardReason)
          if (draft.hasMinutesBook) setHasMinutesBook(draft.hasMinutesBook)
          if (typeof draft.noMinutesBookReason === "string") setNoMinutesBookReason(draft.noMinutesBookReason)
          if (typeof draft.receiverName === "string") setReceiverName(draft.receiverName)
          if (typeof draft.receiverRole === "string") setReceiverRole(draft.receiverRole)
          if (typeof draft.receiverPhone === "string") setReceiverPhone(draft.receiverPhone)
          if (typeof draft.minutesBookNotes === "string") setMinutesBookNotes(draft.minutesBookNotes)
        }
      }
    } catch {
      // إذا كانت المسودة تالفة، يبدأ النموذج بقيمه الافتراضية دون تعطيل الصفحة.
    } finally {
      setDraftRestored(true)
    }
  }, [])

  // حفظ تلقائي للمسودة عند تعديل الحقول؛ الملفات المرفقة لا تدخل في التخزين المحلي.
  useEffect(() => {
    if (!draftRestored) return
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          "field-management-current-draft-v1",
          JSON.stringify({ ...buildFieldPayload(), requestKey, savedAt: new Date().toISOString(), status: "مسودة" }),
        )
      } catch {
        // لا نعرض تنبيهاً متكرراً أثناء الكتابة.
      }
    }, 700)
    return () => window.clearTimeout(timer)
  }, [
    draftRestored, awarenessMode, projectType, searchNo, searchName, selectedProject, awarenessExecuter, awarenessDate, awarenessPlace,
    awarenessDescription, activitySubject, activityObjective, activityDuration, directBeneficiaries,
    indirectBeneficiaries, repeatedSessions, brochuresCount, postersCount, brochuresTarget, postersLocation,
    hasCommunityCommittee, committeeNoReason, isCommitteeTrained, committeeNotTrainedReason,
    committeeTrainer, committeeType, trainingDate, trainingPlace, trainingDescription, presentMembers,
    absentMembers, projectTeam, hasBox, noBoxReason, boxCount, boxNumber, boxHangDate, boxLocation,
    boxChoiceReason, boxChooserName, boxes, hasBoard, noBoardReason, boardCount, boardLocation, boardReason,
    hasMinutesBook, noMinutesBookReason, receiverName, receiverRole, receiverPhone, minutesBookNotes,
  ])

  const formProps = {
    awarenessMode, setAwarenessMode, projectType, setProjectType,
    searchNo, setSearchNo, searchName, setSearchName, selectedProject, filteredProjects, handleSelectProject,
    awarenessExecuter, setAwarenessExecuter, awarenessDate, setAwarenessDate, awarenessPlace, setAwarenessPlace,
    awarenessDescription, setAwarenessDescription, activitySubject, setActivitySubject,
    activityObjective, setActivityObjective, activityDuration, setActivityDuration,
    directBeneficiaries, setDirectBeneficiaries, indirectBeneficiaries, setIndirectBeneficiaries,
    repeatedSessions, setRepeatedSessions, totalCalculatedMales, totalCalculatedFemales, totalBeneficiaries,
    brochuresCount, setBrochuresCount, postersCount, setPostersCount, brochuresTarget, setBrochuresTarget,
    postersLocation, setPostersLocation, hasCommunityCommittee, setHasCommunityCommittee,
    committeeNoReason, setCommitteeNoReason, committeeNotTrainedReason, setCommitteeNotTrainedReason,
    isCommitteeTrained, setIsCommitteeTrained, committeeTrainer, setCommitteeTrainer, committeeType, setCommitteeType,
    trainingDate, setTrainingDate, trainingPlace, setTrainingPlace, trainingDescription, setTrainingDescription,
    presentMembers, setPresentMembers, absentMembers, setAbsentMembers, projectTeam, setProjectTeam,
    presentMales, presentFemales, absentMales, absentFemales,
    hasBox, setHasBox, noBoxReason, setNoBoxReason, boxCount: boxes.length, setBoxCount, boxes, setBoxes, boxNumber, setBoxNumber,
    boxHangDate, setBoxHangDate, boxLocation, setBoxLocation, boxChoiceReason, setBoxChoiceReason,
    boxChooserName, setBoxChooserName, hasBoard, setHasBoard, noBoardReason, setNoBoardReason,
    boardCount, setBoardCount, boardLocation, setBoardLocation, boardReason, setBoardReason,
    hasMinutesBook, setHasMinutesBook, noMinutesBookReason, setNoMinutesBookReason,
    receiverName, setReceiverName, receiverRole, setReceiverRole, receiverPhone, setReceiverPhone,
    minutesBookNotes, setMinutesBookNotes, setCurrentView, saveDraft: saveDraftToBrowser, handleFinalSave, isSaving,
    attachmentFiles, setAttachmentFiles,
  }

  const projectsWithAwarenessStatus = projectsList.map(project => {
    const reports = awarenessReports.filter(report => report.projectNumber === project.id)
    const latest = [...reports].sort((a, b) => b.activityDate.localeCompare(a.activityDate))[0]
    return { ...project, status: latest ? (reports.some(report => report.awarenessType === "تكرار") ? "تم تسجيل توعية متكررة" : "تم تسجيل توعية أساسية") : "لم تسجل التوعية بعد", date: latest?.activityDate || "-" }
  })
  const funderOptions = Array.from(new Set(projectsWithAwarenessStatus.map(project => project.funder).filter(Boolean))).sort()
  const sectorOptions = Array.from(new Set(projectsWithAwarenessStatus.map(project => project.sector).filter(Boolean))).sort()
  const projectTypeOptions = Array.from(new Set(projectsWithAwarenessStatus.map(project => project.projectType).filter(Boolean))).sort()
  const branchOptions = Array.from(new Set(projectsWithAwarenessStatus.map(project => project.branch).filter(Boolean))).sort()
  const unitOptions = Array.from(new Set(projectsWithAwarenessStatus.map(project => project.unit).filter(Boolean))).sort()
  const officerOptions = Array.from(new Set(projectsWithAwarenessStatus.map(project => project.officer).filter(Boolean))).sort()
  const normalizedDashboardSearch = dashboardSearch.trim().toLocaleLowerCase()
  const filteredProjectsList = projectsWithAwarenessStatus.filter(project => {
    const searchable = [project.id, project.name, project.funder, project.sector, project.unit, project.officer].join(" ").toLocaleLowerCase()
    return (!normalizedDashboardSearch || searchable.includes(normalizedDashboardSearch))
      && (dashboardFunder === "all" || project.funder === dashboardFunder)
      && (dashboardSector === "all" || project.sector === dashboardSector)
      && (dashboardProjectType === "all" || project.projectType === dashboardProjectType)
      && (dashboardAwarenessStatus === "all" || project.status === dashboardAwarenessStatus)
      && (dashboardBranch === "all" || project.branch === dashboardBranch)
      && (dashboardUnit === "all" || project.unit === dashboardUnit)
      && (dashboardOfficer === "all" || project.officer === dashboardOfficer)
  })

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-4 dir-rtl text-right font-sans text-xs">
      
      {/* رأس الصفحة الرئيسي */}
      <div className="bg-white p-4 rounded-xl shadow-sm border flex flex-col md:flex-row justify-between items-center gap-3 border-l-4 border-l-blue-900">
        <div>
          <h1 className="text-lg font-black text-slate-900">الإدارة الميدانية والتوعية الميدانية</h1>
          <p className="text-[11px] text-slate-500">متابعة أنشطة التوعية الميدانية للمشاريع، والتوعية الأساسية والجلسات المتكررة</p>
        </div>
        
        <div className="flex items-center gap-2">
          {currentView === "dashboard" ? (
            <Button onClick={() => handleOpenForm(undefined, "أساسية")} className="bg-blue-900 hover:bg-blue-800 text-white font-bold px-4 py-2 text-xs rounded-xl shadow-sm">
              + إدخال تقرير جديد
            </Button>
          ) : (
            <div className="flex items-center gap-2">
              <Button onClick={handleQuickSave} variant="outline" size="sm" className="text-xs bg-amber-50 text-amber-900 border-amber-300">
                ⚡ حفظ أولية سريعة
              </Button>
              <Button onClick={() => setCurrentView("dashboard")} variant="outline" size="sm" className="text-xs bg-slate-100">
                ← العودة لوحة الإحصائيات
              </Button>
            </div>
          )}
        </div>
      </div>

      {currentView === "dashboard" ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-[11px] text-blue-900">
            تُعرض المشاريع النشطة وتقارير التوعية المسجلة فعلياً في قاعدة البيانات المركزية ضمن نطاق صلاحية حسابك.
          </div>
          <Card className="border bg-white shadow-sm">
            <CardHeader className="bg-slate-50 border-b py-3">
              <CardTitle className="text-xs font-bold text-slate-900">البحث والتصفية في المشاريع والتوعية</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 p-4">
              <div className="xl:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">بحث برقم المشروع أو اسمه أو الممول أو ضابط المشروع</label>
                <input value={dashboardSearch} onChange={event => setDashboardSearch(event.target.value)} placeholder="اكتب رقم المشروع أو الاسم أو كلمة للبحث..." className="h-9 w-full rounded-md border bg-white px-3 text-xs outline-none focus:ring-2 focus:ring-blue-200" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">الممول</label>
                <select value={dashboardFunder} onChange={event => setDashboardFunder(event.target.value)} className="h-9 w-full rounded-md border bg-white px-2 text-xs"><option value="all">جميع الممولين</option>{funderOptions.map(value => <option key={value} value={value}>{value}</option>)}</select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">القطاع</label>
                <select value={dashboardSector} onChange={event => setDashboardSector(event.target.value)} className="h-9 w-full rounded-md border bg-white px-2 text-xs"><option value="all">جميع القطاعات</option>{sectorOptions.map(value => <option key={value} value={value}>{value}</option>)}</select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">نوع المشروع</label>
                <select value={dashboardProjectType} onChange={event => setDashboardProjectType(event.target.value)} className="h-9 w-full rounded-md border bg-white px-2 text-xs"><option value="all">جميع الأنواع</option>{projectTypeOptions.map(value => <option key={value} value={value}>{value}</option>)}</select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">حالة التوعية</label>
                <select value={dashboardAwarenessStatus} onChange={event => setDashboardAwarenessStatus(event.target.value)} className="h-9 w-full rounded-md border bg-white px-2 text-xs">
                  <option value="all">جميع الحالات</option><option value="لم تسجل التوعية بعد">لم تسجل التوعية بعد</option><option value="تم تسجيل توعية أساسية">تم تسجيل توعية أساسية</option><option value="تم تسجيل توعية متكررة">تم تسجيل توعية متكررة</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">الفرع</label>
                <select value={dashboardBranch} onChange={event => setDashboardBranch(event.target.value)} className="h-9 w-full rounded-md border bg-white px-2 text-xs"><option value="all">جميع الفروع</option>{branchOptions.map(value => <option key={value} value={value}>{value}</option>)}</select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">الوحدة</label>
                <select value={dashboardUnit} onChange={event => setDashboardUnit(event.target.value)} className="h-9 w-full rounded-md border bg-white px-2 text-xs"><option value="all">جميع الوحدات</option>{unitOptions.map(value => <option key={value} value={value}>{value}</option>)}</select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">ضابط المشروع</label>
                <select value={dashboardOfficer} onChange={event => setDashboardOfficer(event.target.value)} className="h-9 w-full rounded-md border bg-white px-2 text-xs"><option value="all">جميع الضباط</option>{officerOptions.map(value => <option key={value} value={value}>{value}</option>)}</select>
              </div>
              <div className="flex items-end gap-2 xl:col-span-4">
                <span className="text-[11px] text-slate-600">عدد النتائج: <strong className="font-mono">{filteredProjectsList.length}</strong></span>
                <Button type="button" size="sm" variant="outline" className="h-9 text-xs" onClick={() => { setDashboardSearch(""); setDashboardFunder("all"); setDashboardSector("all"); setDashboardProjectType("all"); setDashboardAwarenessStatus("all"); setDashboardBranch("all"); setDashboardUnit("all"); setDashboardOfficer("all") }}>مسح البحث والتصفية</Button>
              </div>
            </CardContent>
          </Card>
          <Card className="border bg-white shadow-sm">
            <CardHeader className="bg-slate-50 border-b py-3 flex flex-row justify-between items-center">
              <CardTitle className="text-xs font-bold text-slate-900">المشاريع النشطة من قاعدة البيانات المركزية</CardTitle>
              {filterCardStatus && (
                <Button onClick={() => setFilterCardStatus(null)} size="sm" variant="ghost" className="text-xs text-blue-900 font-bold">
                  إلغاء الفلترة ✕
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-4 overflow-x-auto">
              {projectsLoading && <p className="p-3 text-slate-500">جارٍ تحميل المشاريع المعتمدة...</p>}
              {projectsError && <p className="p-3 text-red-700">{projectsError}</p>}
              {!projectsLoading && !projectsError && projectsList.length === 0 && <p className="p-3 text-slate-500">لا توجد مشاريع معتمدة متاحة لهذا الفرع حالياً.</p>}
              <table className="w-full text-right text-[11px]">
                <thead className="bg-slate-100 border-b">
                  <tr>
                    <th className="p-2 border-l">رقم المشروع</th>
                    <th className="p-2 border-l">اسم المشروع</th>
                    <th className="p-2 border-l">حالة التوعية</th>
                    <th className="p-2 border-l">تاريخ آخر توعية</th>
                    <th className="p-2 text-center">الإجراءات والعمليات</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProjectsList.map((item) => (
                    <tr key={item.id} className="border-b hover:bg-slate-50">
                      <td className="p-2 border-l font-mono font-bold text-blue-900">{item.id}</td>
                      <td className="p-2 border-l">{item.name}</td>
                      <td className="p-2 border-l">
                        <span className="px-2 py-0.5 rounded font-bold bg-slate-100 text-slate-700">{item.status}</span>
                      </td>
                      <td className="p-2 border-l font-mono">{item.date}</td>
                      <td className="p-2 text-center space-x-2 space-x-reverse">
                        <Button onClick={() => setOpenedProject(item)} size="sm" variant="outline" className="text-[10px] h-7 bg-slate-50 text-slate-900 border-slate-300">
                          فتح المشروع
                        </Button>
                        <Button onClick={() => handleOpenForm(item, "أساسية")} size="sm" variant="outline" className="text-[10px] h-7 bg-blue-50 text-blue-900 border-blue-300">
                          + إدخال توعية أساسية
                        </Button>
                        <Button onClick={() => handleOpenForm(item, "تكرار")} size="sm" variant="outline" className="text-[10px] h-7 bg-indigo-50 text-indigo-900 border-indigo-300">
                          🔄 تكرار التوعية
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
          {openedProject && (
            <Card className="border border-blue-200 bg-white shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between border-b bg-blue-50 py-3">
                <CardTitle className="text-xs font-bold text-blue-950">بيانات المشروع المحدد</CardTitle>
                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setOpenedProject(null)}>إغلاق ✕</Button>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-3 p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div><span className="text-slate-500">رقم المشروع</span><p className="font-mono font-bold">{openedProject.id}</p></div>
                <div className="sm:col-span-2"><span className="text-slate-500">اسم المشروع</span><p className="font-bold">{openedProject.name}</p></div>
                <div><span className="text-slate-500">الممول</span><p className="font-semibold">{openedProject.funder || "غير متوفر"}</p></div>
                <div><span className="text-slate-500">القطاع</span><p className="font-semibold">{openedProject.sector || "غير متوفر"}</p></div>
                <div><span className="text-slate-500">الوحدة</span><p className="font-semibold">{openedProject.unit || "غير متوفر"}</p></div>
                <div><span className="text-slate-500">ضابط المشروع</span><p className="font-semibold">{openedProject.officer || "غير متوفر"}</p></div>
                <div><span className="text-slate-500">نوع المشروع</span><p className="font-semibold">{openedProject.projectType || "غير محدد"}</p></div>
                <div><span className="text-slate-500">الفرع</span><p className="font-semibold">{openedProject.branch || "غير محدد"}</p></div>
                <div><span className="text-slate-500">المحافظة / المديرية</span><p className="font-semibold">{[openedProject.governorate, openedProject.directorate].filter(Boolean).join(" / ") || "غير متوفر"}</p></div>
                <div><span className="text-slate-500">حالة التوعية</span><p className="font-semibold">{openedProject.status}</p></div>
                <div><span className="text-slate-500">آخر تاريخ توعية</span><p className="font-mono font-semibold">{openedProject.date}</p></div>
                <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-4">
                  <Button size="sm" className="h-8 text-xs" onClick={() => { const project = openedProject; setOpenedProject(null); handleOpenForm(project, "أساسية") }}>إدخال توعية أساسية</Button>
                  <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => { const project = openedProject; setOpenedProject(null); handleOpenForm(project, "تكرار") }}>إدخال توعية متكررة</Button>
                </div>
              </CardContent>
            </Card>
          )}
          <Card className="border bg-white shadow-sm">
            <CardHeader className="bg-slate-50 border-b py-3">
              <CardTitle className="text-xs font-bold text-slate-900">تقارير التوعية والمرفقات المحفوظة</CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              {awarenessReports.length === 0 && <p className="text-slate-500">لا توجد تقارير محفوظة حتى الآن.</p>}
              {awarenessReports.map(report => (
                <div key={report.id} className="rounded-lg border p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-slate-800">{report.projectNumber} — {report.projectName || "المشروع"}</div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="text-slate-500">{report.activityDate} · {report.awarenessType}</div>
                      <Button size="sm" variant="outline" className="h-7 text-[10px] border-indigo-300 bg-indigo-50 text-indigo-900" onClick={() => {
                        const project = projectsList.find(item => item.id === report.projectNumber) || { id: report.projectNumber, name: report.projectName || "" }
                        handleOpenForm(project, "تكرار")
                      }}>إدخال توعية متكررة لهذا المشروع</Button>
                    </div>
                  </div>
                  {report.boxes.length > 0 && (
                    <div className="rounded-lg bg-blue-50 p-2 text-[11px]">
                      <div className="mb-1 font-bold text-blue-900">الصناديق المرتبطة بالتقرير ({report.boxes.length})</div>
                      {report.boxes.map(box => <div key={box.id} className="border-t border-blue-100 py-1">{box.boxNumber} — {box.installLocation} — {box.installDate} — {box.status}</div>)}
                    </div>
                  )}
                  {report.attachments.length > 0 ? (
                    <ul className="space-y-1">
                      {report.attachments.map(file => (
                        <li key={file.id} className="text-[11px]">
                          <a className="text-blue-800 underline" href={`/api/field-awareness/${report.id}/attachments/${file.id}`}>{file.fileName}</a>
                          <span className="mr-2 text-slate-500">({file.section === "team" ? "صور اللجنة وفريق المشروع" : "مرفقات التقرير"} · {(file.fileSize / (1024 * 1024)).toFixed(2)} MB)</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="text-[11px] text-slate-500">لا توجد مرفقات لهذا التقرير.</p>}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : (
        <FieldFormContent {...formProps} />
      )}

    </div>
  )
}