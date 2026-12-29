"use client"

import { useRef, useState } from "react"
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

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import { ShieldCheck, Menu, LogOut, ClipboardList, FilePlus2, Inbox as InboxIcon, ChevronDown, ChevronUp } from "lucide-react"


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

  const dashboard = NAV_ITEMS.find(item => item.href === "/")
  const DashboardIcon = dashboard?.icon
  const items = NAV_ITEMS
    .filter((item) => !item.adminOnly || isAdmin)
    .filter((item) => !item.managerOnly || isAdmin || currentUser?.role === "مسؤول شكاوى وامتثال")
    .filter((item) => !["/", "/operations/new", "/operations"].includes(item.href))
  const firstModuleHrefs = ["/field-activities", "/complaint-boxes", "/reports"]
  const firstModuleItems = firstModuleHrefs
    .map(href => items.find(item => item.href === href))
    .filter((item): item is (typeof items)[number] => Boolean(item))
  const remainingItems = items.filter(item => !firstModuleItems.includes(item))
  const operationsActive = pathname.startsWith("/operations")
  const intakeActive = pathname.startsWith("/intake")

  const nestedLinkClass = (active: boolean) => cn(
    "flex items-center gap-2 rounded-md px-3 py-2 text-xs transition-colors",
    active
      ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
      : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
  )

  return (
    <nav className="flex flex-col gap-2 px-3">
      {/* 1. لوحة التحكم */}
      {dashboard && DashboardIcon && (
        <Link
          href="/"
          onClick={onNavigate}
          className={cn(
            "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors",
            pathname === "/"
              ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
              : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
          )}
        >
          <DashboardIcon className="size-[1.15rem] shrink-0" />
          <span>{dashboard.label}</span>
        </Link>
      )}

      {/* 2. الاستقبال المركزي: محور مستقل عن إدارة العمليات */}
      <section className="space-y-1">
        <Link
          href="/intake"
          onClick={onNavigate}
          className={cn(
            "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors",
            intakeActive
              ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
              : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
          )}
        >
          <InboxIcon className="size-[1.15rem] shrink-0" />
          <span>الاستقبال المركزي</span>
        </Link>
        <div className="mr-7 flex flex-col gap-1 border-r border-sidebar-border pr-3">
          <Link href="/intake/operations" onClick={onNavigate} className={nestedLinkClass(pathname === "/intake/operations")}>استقبال العمليات</Link>
          <Link href="/intake/field-administration" onClick={onNavigate} className={nestedLinkClass(pathname === "/intake/field-administration" || pathname === "/intake/awareness-reports")}>استقبال التوعية الميدانية</Link>
          <Link href="/intake/box-opening-minutes" onClick={onNavigate} className={nestedLinkClass(pathname === "/intake/box-opening-minutes")}>استقبال محاضر فتح الصناديق</Link>
          <Link href="/intake/inventory" onClick={onNavigate} className={nestedLinkClass(pathname === "/intake/inventory")}>استقبال إدارة المخزون</Link>
          <Link href="/intake/monitoring" onClick={onNavigate} className={nestedLinkClass(pathname === "/intake/monitoring")}>استقبال المتابعة والتقييم</Link>
        </div>
      </section>

      {/* 3. إدارة العمليات: إدخال عملية وسجل العمليات فقط */}
      <section className="space-y-1">
        <div className={cn(
          "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold",
          operationsActive ? "text-sidebar-primary" : "text-sidebar-foreground",
        )}>
          <ClipboardList className="size-[1.15rem] shrink-0" />
          <span>إدارة العمليات</span>
        </div>
        <div className="mr-7 flex flex-col gap-1 border-r border-sidebar-border pr-3">
          <Link href="/operations/new" onClick={onNavigate} className={nestedLinkClass(pathname === "/operations/new")}>
            <FilePlus2 className="size-4" /> إدخال عملية
          </Link>
          <Link href="/operations" onClick={onNavigate} className={nestedLinkClass(pathname === "/operations" || (operationsActive && pathname !== "/operations/new"))}>
            <ClipboardList className="size-4" /> سجل العمليات
          </Link>
        </div>
      </section>

      {/* 4. بقية المحاور، مع إبقاء وظائفها الحالية */}
      {[...firstModuleItems, ...remainingItems].map((item) => {
        const active = pathname === item.href || pathname.startsWith(item.href + "/")
        const Icon = item.icon

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
              active
                ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
                : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            )}
          >
            <Icon className="size-[1.15rem] shrink-0" />
            <span className="truncate">{item.label}</span>
          </Link>
        )
      })}
    </nav>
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

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  )
}
