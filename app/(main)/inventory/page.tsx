"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import ProjectReferencePicker, { type ReferenceProjectOption } from "@/components/project-reference-picker"

type Balance = { id: string; branch: string; itemName: string; unit: string; quantityOnHand: number }
type InventoryRequest = {
  id: string; requestNumber: string; branch: string; requestedAt: string; itemName: string; unit: string
  requestedQuantity: number; approvedQuantity: number | null; purpose: string; status: string
  expectedReceiptAt?: string | null; receivedAt?: string | null; recipientName?: string | null
  approvedByName?: string | null; approvedAt?: string | null
  projectNumber: string | null; projectName: string | null; createdByName: string; notes: string | null
}
type Movement = {
  id: string; movementNumber: string; branch: string; movementDate: string; movementType: string
  itemName: string; unit: string; quantity: number; balanceBefore: number; balanceAfter: number
  projectNumber: string | null; projectName: string | null; createdByName: string
}
type InventoryData = { balances: Balance[]; requests: InventoryRequest[]; movements: Movement[]; canDecideRequests?: boolean; canReceiveRequests?: boolean; canIssueStock?: boolean; canManageStock?: boolean; canCreateRequests?: boolean; canChooseBranch?: boolean }

const EMPTY: InventoryData = { balances: [], requests: [], movements: [] }

export default function InventoryPage() {
  const [data, setData] = useState<InventoryData>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<"requests" | "inventory" | "projects">("requests")
  const [movementSearch, setMovementSearch] = useState("")
  const [balanceSearch, setBalanceSearch] = useState("")
  const [saving, setSaving] = useState(false)
  const [stockSaving, setStockSaving] = useState(false)
  const [itemName, setItemName] = useState("")
  const [unit, setUnit] = useState("")
  const [quantity, setQuantity] = useState("")
  const [purpose, setPurpose] = useState("")
  const [projectNumber, setProjectNumber] = useState("")
  const [selectedRequestProject, setSelectedRequestProject] = useState<ReferenceProjectOption | null>(null)
  const [notes, setNotes] = useState("")
  const [recipientName, setRecipientName] = useState("")
  const [approvedQuantities, setApprovedQuantities] = useState<Record<string, string>>({})
  const [issueBranch, setIssueBranch] = useState("")
  const [issueItemName, setIssueItemName] = useState("")
  const [issueUnit, setIssueUnit] = useState("")
  const [issueQuantity, setIssueQuantity] = useState("")
  const [issueRecipient, setIssueRecipient] = useState("")
  const [issueProjectNumber, setIssueProjectNumber] = useState("")
  const [selectedIssueProject, setSelectedIssueProject] = useState<ReferenceProjectOption | null>(null)
  const [issueNotes, setIssueNotes] = useState("")
  const [adminBranch, setAdminBranch] = useState("")
  const [adminItemName, setAdminItemName] = useState("")
  const [adminUnit, setAdminUnit] = useState("")
  const [adminQuantity, setAdminQuantity] = useState("")
  const [adminParty, setAdminParty] = useState("")
  const [adminReason, setAdminReason] = useState("")

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch("/api/inventory", { cache: "no-store" })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "تعذر جلب بيانات المخزون.")
      setData(result as InventoryData)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر جلب بيانات المخزون.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  async function decideRequest(id: string, decision: "APPROVE" | "REJECT", requestedQuantity?: number) {
    const approvedQuantity = decision === "APPROVE" ? Number(approvedQuantities[id] ?? requestedQuantity) : undefined
    if (decision === "APPROVE" && (!Number.isSafeInteger(approvedQuantity) || !requestedQuantity || approvedQuantity! < 1 || approvedQuantity! > requestedQuantity)) {
      toast.error("الكمية المعتمدة يجب أن تكون عدداً صحيحاً من 1 إلى الكمية المطلوبة.")
      return
    }
    try {
      const response = await fetch(`/api/inventory/requests/${id}/decision`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision, ...(decision === "APPROVE" ? { approvedQuantity } : {}) }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "تعذرت معالجة الطلب.")
      toast.success(result.message || "تم تحديث حالة الطلب.")
      await refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذرت معالجة الطلب.")
    }
  }

  async function receiveRequest(id: string) {
    if (!recipientName.trim()) { toast.error("أدخل اسم مستلم المواد أولاً."); return }
    try {
      const response = await fetch(`/api/inventory/requests/${id}/receive`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recipientName }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "تعذر إثبات الاستلام.")
      toast.success(result.message || "تم إثبات الاستلام.")
      setRecipientName("")
      await refresh()
    } catch (error) { toast.error(error instanceof Error ? error.message : "تعذر إثبات الاستلام.") }
  }

  async function issueStock() {
    if (stockSaving) return
    const parsed = Number(issueQuantity)
    if ((data.canChooseBranch && !issueBranch.trim()) || !issueItemName.trim() || !issueUnit.trim() || !issueRecipient.trim() || !selectedIssueProject || selectedIssueProject.id !== issueProjectNumber.trim() || !Number.isSafeInteger(parsed) || parsed < 1) { toast.error("اختر المشروع المعتمد وأدخل الصنف والوحدة والمستلم وكمية صحيحة موجبة."); return }
    setStockSaving(true)
    try {
      const response = await fetch("/api/inventory/issues", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itemName: issueItemName, unit: issueUnit, quantity: parsed, recipient: issueRecipient, projectNumber: selectedIssueProject.id, notes: issueNotes, ...(data.canChooseBranch ? { branch: issueBranch } : {}) }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "تعذر صرف المواد.")
      toast.success(result.message || "تم الصرف.")
      setIssueBranch(""); setIssueItemName(""); setIssueUnit(""); setIssueQuantity(""); setIssueRecipient(""); setIssueProjectNumber(""); setSelectedIssueProject(null); setIssueNotes("")
      await refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر صرف المواد.")
    } finally {
      setStockSaving(false)
    }
  }

  async function adminStockAction(action: "return" | "adjustment", direction?: "INCREASE" | "DECREASE") {
    if (stockSaving) return
    const parsed = Number(adminQuantity)
    if (!adminBranch.trim() || !adminItemName.trim() || !adminUnit.trim() || !adminReason.trim() || !Number.isSafeInteger(parsed) || parsed < 1 || (action === "return" && !adminParty.trim())) { toast.error("أكمل بيانات الفرع والصنف والوحدة والكمية والسبب والجهة المعيدة عند الإرجاع."); return }
    const endpoint = action === "return" ? "/api/inventory/returns" : "/api/inventory/adjustments"
    const payload = action === "return" ? { branch: adminBranch, itemName: adminItemName, unit: adminUnit, quantity: parsed, fromTo: adminParty, notes: adminReason } : { branch: adminBranch, itemName: adminItemName, unit: adminUnit, quantity: parsed, direction, reason: adminReason }
    setStockSaving(true)
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "تعذر تنفيذ العملية.")
      toast.success(result.message || "تم تحديث المخزون.")
      setAdminQuantity(""); setAdminParty(""); setAdminReason("")
      await refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر تنفيذ العملية.")
    } finally {
      setStockSaving(false)
    }
  }

  async function createRequest() {
    const parsedQuantity = Number(quantity)
    if (!itemName.trim() || !unit.trim() || !purpose.trim() || !selectedRequestProject || selectedRequestProject.id !== projectNumber.trim() || !Number.isSafeInteger(parsedQuantity) || parsedQuantity < 1) {
      toast.error("اختر المشروع المعتمد وأدخل الصنف والوحدة والغرض وكمية صحيحة أكبر من صفر.")
      return
    }
    setSaving(true)
    try {
      const response = await fetch("/api/inventory", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemName, unit, requestedQuantity: parsedQuantity, purpose, projectNumber: selectedRequestProject.id, notes }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "تعذر تسجيل الطلب.")
      toast.success("تم تسجيل الطلب وإحالته للمراجعة.")
      setItemName(""); setUnit(""); setQuantity(""); setPurpose(""); setProjectNumber(""); setSelectedRequestProject(null); setNotes("")
      await refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر تسجيل الطلب.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div dir="rtl" className="mx-auto max-w-7xl space-y-6 p-4 md:p-6 text-right">
      <header className="rounded-xl border bg-white p-5 shadow-sm">
        <h1 className="text-xl font-bold text-gray-900">إدارة المخزون وطلبات المواد</h1>
        <p className="mt-2 text-sm text-gray-600">بيانات مباشرة من قاعدة البيانات، مع فصل طلب المواد عن حركة التوريد أو الصرف الفعلية.</p>
      </header>

      <nav aria-label="نوافذ إدارة المخزون" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Button type="button" variant={activeTab === "requests" ? "default" : "outline"} onClick={() => setActiveTab("requests")} className="min-h-12">طلب مواد</Button>
        <Button type="button" variant={activeTab === "inventory" ? "default" : "outline"} onClick={() => setActiveTab("inventory")} className="min-h-12">إدارة المخزون</Button>
        <Button type="button" variant={activeTab === "projects" ? "default" : "outline"} onClick={() => setActiveTab("projects")} className="min-h-12">المواد المصروفة في المشاريع</Button>
      </nav>

      {activeTab === "requests" && <>
      {data.canCreateRequests && <Card>
        <CardHeader><CardTitle>تسجيل طلب مواد جديد</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="space-y-1 text-sm"><span>اسم الصنف *</span><Input value={itemName} onChange={e => setItemName(e.target.value)} placeholder="مثال: صناديق شكاوى" /></label>
          <label className="space-y-1 text-sm"><span>وحدة القياس *</span><Input value={unit} onChange={e => setUnit(e.target.value)} placeholder="صندوق / دفتر / نسخة" /></label>
          <label className="space-y-1 text-sm"><span>الكمية المطلوبة (عدد صحيح) *</span><Input type="number" min={1} step={1} value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
          <div className="space-y-1 text-sm">
            <ProjectReferencePicker
              value={projectNumber}
              selectedName={selectedRequestProject?.name || ""}
              onChange={value => { setProjectNumber(value); setSelectedRequestProject(null) }}
              onSelect={project => { setSelectedRequestProject(project); setProjectNumber(project.id) }}
              label="المشروع المعتمد *"
            />
          </div>
          <label className="space-y-1 text-sm md:col-span-2"><span>الغرض من الطلب *</span><Input value={purpose} onChange={e => setPurpose(e.target.value)} /></label>
          <label className="space-y-1 text-sm md:col-span-2"><span>ملاحظات</span><Input value={notes} onChange={e => setNotes(e.target.value)} /></label>
          
          <div className="md:col-span-2"><Button onClick={createRequest} disabled={saving}>{saving ? "جارٍ الحفظ..." : "إرسال الطلب للمراجعة"}</Button></div>
        </CardContent>
      </Card>}

      </>}

      {activeTab === "inventory" && <>
      {data.canIssueStock && <Card>
        <CardHeader><CardTitle>صرف مواد من رصيد الفرع</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.canChooseBranch && <label className="space-y-1 text-sm"><span>الفرع *</span><Input value={issueBranch} onChange={e => setIssueBranch(e.target.value)} placeholder="مفتاح الفرع المعتمد، مثال: Taiz" /></label>}
          <label className="space-y-1 text-sm"><span>اسم الصنف *</span><Input value={issueItemName} onChange={e => setIssueItemName(e.target.value)} /></label>
          <label className="space-y-1 text-sm"><span>الوحدة *</span><Input value={issueUnit} onChange={e => setIssueUnit(e.target.value)} /></label>
          <label className="space-y-1 text-sm"><span>الكمية الصحيحة *</span><Input type="number" min={1} step={1} value={issueQuantity} onChange={e => setIssueQuantity(e.target.value)} /></label>
          <label className="space-y-1 text-sm"><span>المستلم / الجهة *</span><Input value={issueRecipient} onChange={e => setIssueRecipient(e.target.value)} /></label>
          <div className="space-y-1 text-sm">
            <ProjectReferencePicker
              value={issueProjectNumber}
              selectedName={selectedIssueProject?.name || ""}
              onChange={value => { setIssueProjectNumber(value); setSelectedIssueProject(null) }}
              onSelect={project => { setSelectedIssueProject(project); setIssueProjectNumber(project.id) }}
              label="المشروع المعتمد *"
            />
          </div>
          <label className="space-y-1 text-sm"><span>ملاحظات</span><Input value={issueNotes} onChange={e => setIssueNotes(e.target.value)} /></label>
          <div className="md:col-span-2"><Button onClick={() => void issueStock()} disabled={stockSaving}>{stockSaving ? "جارٍ تنفيذ الحركة..." : "تنفيذ الصرف وتحديث الرصيد"}</Button></div>
        </CardContent>
      </Card>}

      {data.canManageStock && <Card>
        <CardHeader><CardTitle>الإرجاع والتسويات المخزنية - مدير النظام</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="space-y-1 text-sm"><span>الفرع (المفتاح المعتمد) *</span><Input value={adminBranch} onChange={e => setAdminBranch(e.target.value)} placeholder="مثال: Taiz" /></label>
          <label className="space-y-1 text-sm"><span>الصنف *</span><Input value={adminItemName} onChange={e => setAdminItemName(e.target.value)} /></label>
          <label className="space-y-1 text-sm"><span>الوحدة *</span><Input value={adminUnit} onChange={e => setAdminUnit(e.target.value)} /></label>
          <label className="space-y-1 text-sm"><span>الكمية الصحيحة *</span><Input type="number" min={1} step={1} value={adminQuantity} onChange={e => setAdminQuantity(e.target.value)} /></label>
          <label className="space-y-1 text-sm"><span>الجهة المعيدة (للإرجاع)</span><Input value={adminParty} onChange={e => setAdminParty(e.target.value)} /></label>
          <label className="space-y-1 text-sm"><span>سبب الإرجاع / التسوية *</span><Input value={adminReason} onChange={e => setAdminReason(e.target.value)} /></label>
          <div className="md:col-span-2 flex flex-wrap gap-2"><Button variant="outline" onClick={() => void adminStockAction("return")} disabled={stockSaving}>تسجيل إرجاع</Button><Button onClick={() => void adminStockAction("adjustment", "INCREASE")} disabled={stockSaving}>تسوية بالزيادة</Button><Button variant="destructive" onClick={() => void adminStockAction("adjustment", "DECREASE")} disabled={stockSaving}>تسوية بالنقص</Button></div>
        </CardContent>
      </Card>}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between"><CardTitle>الأرصدة الحالية حسب الفرع والصنف والوحدة</CardTitle><Button variant="outline" onClick={() => void refresh()} disabled={loading}>تحديث البيانات</Button></CardHeader>
        <CardContent className="overflow-x-auto">
          {loading ? <p className="p-4 text-sm text-gray-500">جارٍ تحميل البيانات...</p> : data.balances.length === 0 ? <p className="p-4 text-sm text-gray-500">لا توجد أرصدة افتتاحية أو حركات توريد مسجلة حتى الآن. لم تتم إضافة أرصدة افتراضية.</p> : (
            <table className="w-full text-sm"><thead><tr className="border-b bg-gray-50"><th className="p-3">الفرع</th><th className="p-3">الصنف</th><th className="p-3">الوحدة</th><th className="p-3">الرصيد المتاح</th></tr></thead>
              <tbody>{data.balances.map(row => <tr key={row.id} className="border-b"><td className="p-3">{row.branch}</td><td className="p-3 font-semibold">{row.itemName}</td><td className="p-3">{row.unit}</td><td className="p-3 font-bold">{row.quantityOnHand}</td></tr>)}</tbody></table>
          )}
        </CardContent>
      </Card>

      </>}

      {activeTab === "requests" && <Card>
        <CardHeader><CardTitle>سجل طلبات المخزون</CardTitle></CardHeader>
        <CardContent className="space-y-3 overflow-x-auto">
          {data.canReceiveRequests && <label className="block max-w-md space-y-1 text-sm"><span>اسم المستلم عند إثبات الاستلام</span><Input value={recipientName} onChange={e => setRecipientName(e.target.value)} placeholder="اسم الشخص الذي استلم المواد" /></label>}
          {data.requests.length === 0 ? <p className="p-4 text-sm text-gray-500">لا توجد طلبات مسجلة.</p> : (
            <table className="w-full text-sm"><thead><tr className="border-b bg-gray-50"><th className="p-3">رقم الطلب</th><th className="p-3">الفرع</th><th className="p-3">الصنف</th><th className="p-3">المطلوبة / المعتمدة</th><th className="p-3">المشروع</th><th className="p-3">الحالة</th><th className="p-3">بيانات الاستلام</th><th className="p-3">تاريخ الطلب</th>{(data.canDecideRequests || data.canReceiveRequests) && <th className="p-3">الإجراء</th>}</tr></thead>
              <tbody>{data.requests.map(row => <tr key={row.id} className="border-b"><td className="p-3 font-mono">{row.requestNumber}</td><td className="p-3">{row.branch}</td><td className="p-3">{row.itemName} ({row.unit})</td><td className="p-3">{row.requestedQuantity} / {row.approvedQuantity ?? "—"}{data.canDecideRequests && row.status === "PENDING" && <Input className="mt-1 w-24" type="number" min={1} max={row.requestedQuantity} step={1} aria-label="الكمية المعتمدة" value={approvedQuantities[row.id] ?? String(row.requestedQuantity)} onChange={e => setApprovedQuantities(current => ({ ...current, [row.id]: e.target.value }))} />}</td><td className="p-3">{row.projectNumber || "—"} {row.projectName || ""}</td><td className="p-3">{row.status === "PENDING" ? "قيد المراجعة" : row.status === "APPROVED" ? "معتمد - بانتظار الاستلام" : row.status === "REJECTED" ? "مرفوض" : row.status === "RECEIVED" ? "تم الاستلام" : row.status}</td><td className="p-3">{row.recipientName ? <span>{row.recipientName}<br />{row.receivedAt ? new Date(row.receivedAt).toLocaleDateString("ar-YE") : ""}</span> : "—"}</td><td className="p-3">{new Date(row.requestedAt).toLocaleDateString("ar-YE")}</td>{(data.canDecideRequests || data.canReceiveRequests) && <td className="p-3"><div className="flex flex-wrap gap-2">{data.canDecideRequests && <><Button size="sm" onClick={() => void decideRequest(row.id, "APPROVE", row.requestedQuantity)} disabled={row.status !== "PENDING"}>اعتماد</Button><Button size="sm" variant="outline" onClick={() => void decideRequest(row.id, "REJECT")} disabled={row.status !== "PENDING"}>رفض</Button></>}{data.canReceiveRequests && <Button size="sm" variant="outline" onClick={() => void receiveRequest(row.id)} disabled={row.status !== "APPROVED"}>إثبات الاستلام</Button>}</div></td>}</tr>)}</tbody></table>
          )}
        </CardContent>
      </Card>

      </>}

      {activeTab === "projects" && <Card>
        <CardHeader><CardTitle>المواد المصروفة في المشاريع</CardTitle></CardHeader>
        <CardContent className="space-y-3 overflow-x-auto">
          <label className="block max-w-md space-y-1 text-sm"><span>تصفية حسب المشروع أو الصنف أو رقم الحركة</span><Input value={movementSearch} onChange={e => setMovementSearch(e.target.value)} placeholder="ابحث في حركات الصرف..." /></label>
          {data.movements.filter(row => [row.projectNumber, row.projectName, row.itemName, row.movementNumber].some(value => String(value || "").toLocaleLowerCase().includes(movementSearch.trim().toLocaleLowerCase()))).filter(row => /ISSUE|صرف|إصدار/i.test(row.movementType)).length === 0 ? <p className="p-4 text-sm text-gray-500">لا توجد حركات مرحلة. سيظهر التوريد والصرف والإرجاع والتسويات هنا بعد تنفيذها واعتمادها.</p> : (
            <table className="w-full text-sm"><thead><tr className="border-b bg-gray-50"><th className="p-3">رقم الحركة</th><th className="p-3">التاريخ</th><th className="p-3">النوع</th><th className="p-3">الصنف</th><th className="p-3">الكمية</th><th className="p-3">قبل</th><th className="p-3">بعد</th><th className="p-3">الفرع</th></tr></thead>
              <tbody>{data.movements.filter(row => [row.projectNumber, row.projectName, row.itemName, row.movementNumber].some(value => String(value || "").toLocaleLowerCase().includes(movementSearch.trim().toLocaleLowerCase()))).filter(row => /ISSUE|صرف|إصدار/i.test(row.movementType)).map(row => <tr key={row.id} className="border-b"><td className="p-3 font-mono">{row.movementNumber}</td><td className="p-3">{new Date(row.movementDate).toLocaleDateString("ar-YE")}</td><td className="p-3">{row.movementType}</td><td className="p-3">{row.itemName} ({row.unit})</td><td className="p-3">{row.quantity}</td><td className="p-3">{row.balanceBefore}</td><td className="p-3">{row.balanceAfter}</td><td className="p-3">{row.branch}</td></tr>)}</tbody></table>
          )}
        </CardContent>
      </Card>}
    </div>
  )
}
