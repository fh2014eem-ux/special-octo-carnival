"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { useAuth } from "@/lib/auth-context"
import { NAV_ITEMS } from "@/lib/nav"
import { LoginScreen } from "@/components/login-screen"
import { SYSTEM_NAME, OFFICIAL_NAME } from "@/lib/data/constants"
import { IntakeNotificationBell } from "@/components/intake-notification-bell"
import { cn } from "@/lib/utils"

import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Input } from "@/components/ui/input"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import { ShieldCheck, Menu, LogOut, ClipboardList, FilePlus2, Inbox as InboxIcon, ChevronDown, ChevronUp, Send, Search } from "lucide-react"


function SidebarScrollArea({ children, className }: { children: React.ReactNode; className?: string }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [atBottom, setAtBottom] = useState(false)

  function moveSidebar() {
    const viewport = rootRef.current?.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')
    if (!viewport) return
    const nextAtBottom = !atBottom
    viewport.scrollTo({ top: nextAtBottom ? viewport.scrollHeight : 0, behavior: "smooth" })
    setAtBottom(nextAtBottom)
  }

  return (
    <div className="relative min-h-0 flex-1">
      <ScrollArea ref={rootRef} className={cn("h-full", className)}>
        {children}
      </ScrollArea>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={moveSidebar}
        aria-label={atBottom ? "العودة إلى أعلى القائمة" : "الانتقال إلى أسفل القائمة"}
        title={atBottom ? "العودة إلى أعلى القائمة" : "الانتقال إلى أسفل القائمة"}
        className="absolute left-1 top-1/2 z-40 size-8 -translate-y-1/2 rounded-full border-sidebar-border bg-sidebar/95 text-sidebar-foreground shadow-md hover:bg-sidebar-accent"
      >
        {atBottom ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
      </Button>
    </div>
  )
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  const { isAdmin, currentUser } = useAuth()
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const query = searchQuery.trim().toLocaleLowerCase("ar")
  const matches = (label: string) => label.toLocaleLowerCase("ar").includes(query)

  const intakeItems = [
    { href: "/intake/operations", label: "استقبال العمليات" },
    { href: "/intake/field-administration", label: "استقبال التوعية الميدانية" },
    { href: "/intake/box-opening-minutes", label: "استقبال محاضر فتح الصناديق" },
    { href: "/intake/inventory", label: "استقبال إدارة المخزون" },
    { href: "/intake/monitoring", label: "استقبال المتابعة الميدانية والرقابة" },
  ]
  const operationItems = [
    { href: "/operations/new", label: "إدخال عملية" },
    { href: "/operations", label: "سجل العمليات" },
    { href: "/referrals/inbox", label: "صندوق الإحالات الواردة" },
  ]

  useEffect(() => {
    if (pathname.startsWith("/intake")) setExpandedGroup("intake")
    else if (pathname.startsWith("/operations") || pathname.startsWith("/referrals")) setExpandedGroup("operations")
  }, [pathname])

  useEffect(() => {
    if (!query) return
    if ("الاستقبال المركزي".includes(query) || intakeItems.some(item => matches(item.label))) setExpandedGroup("intake")
    else if ("إدارة العمليات".includes(query) || operationItems.some(item => matches(item.label))) setExpandedGroup("operations")
  }, [searchQuery])

  const dashboard = NAV_ITEMS.find(item => item.href === "/")
  const DashboardIcon = dashboard?.icon
  const items = NAV_ITEMS
    .filter((item) => !item.adminOnly || isAdmin)
    .filter((item) => !item.managerOnly || isAdmin || currentUser?.role === "مسؤول شكاوى وامتثال")
    .filter((item) => item.href !== "/")
    .filter((item) => !query || matches(item.label))

  const nestedLinkClass = (active: boolean) => cn(
    "flex items-center gap-2 rounded-md px-3 py-2 text-xs transition-colors",
    active
      ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
      : "text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
  )
  const groupClass = (active: boolean) => cn(
    "flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors",
    active
      ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
      : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
  )
  const toggleGroup = (group: string) => setExpandedGroup(current => current === group ? null : group)
  const visibleIntakeItems = intakeItems.filter(item => !query || matches("الاستقبال المركزي") || matches(item.label))
  const visibleOperationItems = operationItems.filter(item => !query || matches("إدارة العمليات") || matches(item.label))

  return (
    <div className="flex flex-col gap-3 px-3">
      <div className="relative">
        <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-sidebar-foreground/60" />
        <Input
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="ابحث عن قسم أو صفحة..."
          aria-label="البحث في أقسام النظام"
          className="h-10 rounded-lg border-sidebar-border bg-sidebar-accent/60 pr-9 text-sm text-sidebar-foreground placeholder:text-sidebar-foreground/60 focus-visible:border-sidebar-ring focus-visible:ring-sidebar-ring/40"
        />
        {query && (
          <button type="button" onClick={() => setSearchQuery("")} className="absolute left-2 top-1/2 -translate-y-1/2 rounded px-1 text-xs text-sidebar-foreground/75 hover:bg-sidebar-accent" aria-label="مسح البحث">
            مسح
          </button>
        )}
      </div>

      <nav className="flex flex-col gap-2" aria-label="الأقسام الرئيسية للنظام">
        {dashboard && DashboardIcon && (!query || matches(dashboard.label)) && (
          <Link href="/" onClick={onNavigate} className={cn(
            "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors",
            pathname === "/" ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm" : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
          )}>
            <DashboardIcon className="size-[1.15rem] shrink-0" />
            <span>{dashboard.label}</span>
          </Link>
        )}

        {(!query || "الاستقبال المركزي".includes(query) || intakeItems.some(item => matches(item.label))) && (
          <section className="space-y-1" onMouseEnter={() => setExpandedGroup("intake")} onMouseLeave={() => setExpandedGroup(pathname.startsWith("/intake") ? "intake" : null)} onFocusCapture={() => setExpandedGroup("intake")}>
            <div className="flex items-center gap-1">
              <Link href="/intake" onClick={onNavigate} className={groupClass(pathname.startsWith("/intake"))}>
                <InboxIcon className="size-[1.15rem] shrink-0" />
                <span className="truncate">الاستقبال المركزي</span>
              </Link>
              <Button type="button" variant="ghost" size="icon" className="size-9 shrink-0 rounded-md text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" aria-label="عرض صفحات الاستقبال المركزي" aria-expanded={expandedGroup === "intake"} onClick={() => toggleGroup("intake")}>
                {expandedGroup === "intake" ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
              </Button>
            </div>
            {expandedGroup === "intake" && (
              <div className="mr-7 flex flex-col gap-1 border-r border-sidebar-border pr-3">
                {visibleIntakeItems.map(item => (
                  <Link key={item.href} href={item.href} onClick={onNavigate} className={nestedLinkClass(pathname === item.href || (item.href === "/intake/field-administration" && pathname === "/intake/awareness-reports"))}>
                    {item.label}
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {(!query || "إدارة العمليات".includes(query) || operationItems.some(item => matches(item.label))) && (
          <section className="space-y-1" onMouseEnter={() => setExpandedGroup("operations")} onMouseLeave={() => setExpandedGroup(pathname.startsWith("/operations") || pathname.startsWith("/referrals") ? "operations" : null)} onFocusCapture={() => setExpandedGroup("operations")}>
            <div className="flex items-center gap-1">
              <Link href="/operations" onClick={onNavigate} className={groupClass(pathname.startsWith("/operations") || pathname.startsWith("/referrals"))}>
                <ClipboardList className="size-[1.15rem] shrink-0" />
                <span className="truncate">إدارة العمليات</span>
              </Link>
              <Button type="button" variant="ghost" size="icon" className="size-9 shrink-0 rounded-md text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" aria-label="عرض صفحات إدارة العمليات" aria-expanded={expandedGroup === "operations"} onClick={() => toggleGroup("operations")}>
                {expandedGroup === "operations" ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
              </Button>
            </div>
            {expandedGroup === "operations" && (
              <div className="mr-7 flex flex-col gap-1 border-r border-sidebar-border pr-3">
                {visibleOperationItems.map(item => (
                  <Link key={item.href} href={item.href} onClick={onNavigate} className={nestedLinkClass(pathname === item.href || (item.href === "/operations" && pathname.startsWith("/operations/") && pathname !== "/operations/new"))}>
                    {item.label}
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/")
          const Icon = item.icon
          return (
            <Link key={item.href} href={item.href} onClick={onNavigate} className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
              active ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm" : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            )}>
              <Icon className="size-[1.15rem] shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}

function SidebarHeader() {
  return (
    <div className="flex items-center gap-3 border-b border-sidebar-border px-5 py-4">
      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground">
        <ShieldCheck className="size-5" />
      </div>

      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-sidebar-foreground">
          {SYSTEM_NAME}
        </p>

        <p className="truncate text-xs text-muted-foreground">
          {OFFICIAL_NAME}
        </p>
      </div>
    </div>
  )
}

function UserMenu() {
  const { currentUser, logout } = useAuth()

  if (!currentUser) return null

  const initials = currentUser.username.slice(0, 2).toUpperCase()

  return (
    <div className="flex items-center gap-2">
      <Avatar className="size-9">
        <AvatarFallback className="bg-primary/10 font-semibold text-primary">
          {initials}
        </AvatarFallback>
      </Avatar>
      <div className="hidden text-right sm:block">
        <p className="text-sm font-semibold leading-tight">{currentUser.username}</p>
        <p className="text-xs leading-tight text-muted-foreground">{currentUser.branch}</p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9 gap-2 border-destructive/30 px-3 text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={() => { void logout() }}
        aria-label="تسجيل الخروج"
        title="تسجيل الخروج"
      >
        <LogOut className="size-4" />
        <span className="hidden sm:inline">تسجيل الخروج</span>
      </Button>
    </div>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { ready, currentUser, branchName } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (!currentUser) return <LoginScreen />

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="fixed inset-y-0 right-0 z-30 hidden w-72 flex-col border-l border-sidebar-border bg-sidebar lg:flex">
        <SidebarHeader />
        <SidebarScrollArea className="py-4">
          <NavLinks />
        </SidebarScrollArea>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:mr-72">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-card/80 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="lg:hidden"
                    aria-label="القائمة"
                  >
                    <Menu className="size-5" />
                  </Button>
                }
              />
              <SheetContent side="right" className="w-72 p-0">
                <SheetTitle className="sr-only">القائمة الرئيسية</SheetTitle>
                <SidebarHeader />
                <SidebarScrollArea className="h-[calc(100vh-4.5rem)] py-4">
                  <NavLinks onNavigate={() => setMobileOpen(false)} />
                </SidebarScrollArea>
              </SheetContent>
            </Sheet>

            <div>
              <p className="text-sm font-semibold sm:text-base">{branchName}</p>
              <p className="text-xs text-muted-foreground">
                مرحبًا بك في نظام الشكاوى
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2"><IntakeNotificationBell /><UserMenu /></div>
        </header>

        <main className="chm-workspace flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  )
}
