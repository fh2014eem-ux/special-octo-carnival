param(
  [switch]$SkipInstall
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

$Artifacts = Join-Path $ProjectRoot "artifacts"
New-Item -ItemType Directory -Path $Artifacts -Force | Out-Null
$LogPath = Join-Path $Artifacts ("local-validation-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".log")
Start-Transcript -Path $LogPath -Append | Out-Null

function Invoke-Step {
  param(
    [Parameter(Mandatory = $true)][string]$Name,
    [Parameter(Mandatory = $true)][scriptblock]$Action
  )
  Write-Host ""
  Write-Host ("===== " + $Name + " =====") -ForegroundColor Cyan
  & $Action
  if ($LASTEXITCODE -ne 0) {
    throw ($Name + " failed with exit code " + $LASTEXITCODE)
  }
}

try {
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js غير مثبت أو غير موجود في PATH."
  }
  if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
    throw "pnpm غير موجود في PATH. فعّل Corepack ثم أعد فتح Terminal."
  }

  $NodeVersionText = (node --version).Trim().TrimStart("v")
  $NodeVersion = [version]$NodeVersionText
  if ($NodeVersion -lt [version]"20.9.0") {
    throw ("يتطلب المشروع Node.js 20.9 أو أحدث. الإصدار الحالي: " + $NodeVersionText)
  }

  $PnpmVersion = (pnpm --version).Trim()
  if ($PnpmVersion -ne "12.3.4") {
    throw ("إصدار pnpm المطلوب 12.3.4، والإصدار الحالي " + $PnpmVersion + ". استخدم Corepack لتفعيل الإصدار المحدد في package.json.")
  }

  if (-not (Test-Path (Join-Path $ProjectRoot ".env.local"))) {
    throw "ملف .env.local غير موجود. انسخ .env.example إلى .env.local وأدخل اتصال قاعدة PostgreSQL المحلية التجريبية ومفاتيح المصادقة."
  }

  $DatabaseLine = Get-Content (Join-Path $ProjectRoot ".env.local") |
    Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } |
    Select-Object -First 1
  if (-not $DatabaseLine) {
    throw "DATABASE_URL غير موجود في .env.local."
  }
  $DatabaseValue = ($DatabaseLine -replace '^\s*DATABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'")
  $env:DATABASE_URL = $DatabaseValue
  $DatabaseUri = [uri]$DatabaseValue
  if ($DatabaseUri.Host -notin @("localhost", "127.0.0.1", "::1")) {
    throw "أوقف الفحص حفاظاً على البيانات: DATABASE_URL يجب أن يشير إلى PostgreSQL محلي فقط، وليس Neon أو قاعدة الإنتاج."
  }

  $PrismaDatabaseLine = Get-Content (Join-Path $ProjectRoot ".env.local") |
    Where-Object { $_ -match '^\s*PRISMA_DATABASE_URL\s*=' } |
    Select-Object -First 1
  if (-not $PrismaDatabaseLine) {
    throw "PRISMA_DATABASE_URL غير موجود في .env.local."
  }
  $PrismaDatabaseValue = ($PrismaDatabaseLine -replace '^\s*PRISMA_DATABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'")
  $env:PRISMA_DATABASE_URL = $PrismaDatabaseValue
  $PrismaDatabaseUri = [uri]$PrismaDatabaseValue
  if ($PrismaDatabaseUri.Host -notin @("localhost", "127.0.0.1", "::1")) {
    throw "أوقف الفحص حفاظاً على البيانات: PRISMA_DATABASE_URL يجب أن يشير إلى PostgreSQL محلي فقط، وليس Neon أو قاعدة الإنتاج."
  }

  Write-Host ("Node.js: " + $NodeVersionText)
  Write-Host ("pnpm: " + $PnpmVersion)
  Write-Host "قاعدة البيانات: محلية فقط (لم يتم تشغيل أي migration)."

  if (-not $SkipInstall) {
    Invoke-Step "تثبيت الاعتماديات دون تغيير ملف القفل" { pnpm install --frozen-lockfile }
  }

  Invoke-Step "التحقق من مخطط Prisma" { pnpm exec prisma validate }
  Invoke-Step "توليد Prisma Client" { pnpm run db:generate }
  Invoke-Step "فحص TypeScript" { pnpm run typecheck }
  Invoke-Step "الفحص الساكن للمشروع" { pnpm exec node scripts/verify-project.mjs }
  Invoke-Step "بناء Next.js للإنتاج" { pnpm run build }

  Write-Host ""
  Write-Host "نجحت جميع فحوصات النسخة المحلية." -ForegroundColor Green
  Write-Host ("سجل الفحص: " + $LogPath)
  Write-Host "لم يتم تشغيل db:migrate أو db:deploy أو db:push، ولم تُرسل أي بيانات إلى Neon."
}
catch {
  Write-Error $_
  Write-Host ("سجل الفحص: " + $LogPath)
  exit 1
}
finally {
  Stop-Transcript | Out-Null
}
