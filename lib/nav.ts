import type { LucideIcon } from "lucide-react"
import {
  LayoutDashboard,
  BarChart3,
  MapPin,
  Inbox,
  Microscope,
  ListChecks,
  Boxes,
  Users,
  Settings,
  BellRing,
} from "lucide-react"

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  adminOnly?: boolean
  managerOnly?: boolean
}

/** Main system modules only. Sub-pages are owned by their collapsible parent in AppShell. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "لوحة التحكم", icon: LayoutDashboard },
  { href: "/field-activities", label: "الإدارة الميدانية", icon: MapPin },
  { href: "/complaint-boxes", label: "صناديق الشكاوى ومحاضر الفتح", icon: Inbox },
  { href: "/reports", label: "الإحصائيات والتقارير", icon: BarChart3 },
  { href: "/corrective-actions", label: "التحليل والإجراءات التصحيحية", icon: Microscope },
  { href: "/monitoring", label: "إدارة المتابعة والتقييم", icon: ListChecks },
  { href: "/inventory", label: "إدارة المخزون", icon: Boxes },
  { href: "/alerts", label: "إدارة التنبيهات", icon: BellRing },
  { href: "/users", label: "المستخدمين والصلاحيات", icon: Users, managerOnly: true },
  { href: "/settings", label: "إعدادات النظام", icon: Settings, adminOnly: true },
]
