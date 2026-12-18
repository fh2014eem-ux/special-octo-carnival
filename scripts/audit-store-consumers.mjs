import { readdir, readFile } from "node:fs/promises"
import { join, relative } from "node:path"

const root = process.cwd()
const roots = ["app", "components", "hooks", "lib"]
const excluded = new Set(["node_modules", ".next", ".git", "source-extracted"])
const hits = []
const legacyTargets = [
  "@/components/components/app-shell",
  "@/components/components/login-screen",
  "@/components/components/operations/operation-form",
  "@/components/components/operations/processing-panel",
  "@/components/complaints/login-screen",
  "@/components/operations/operation-form",
]
const importHits = []
const storeImportHits = []

async function walk(directory) {
  let entries
  try { entries = await readdir(directory, { withFileTypes: true }) } catch { return }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!excluded.has(entry.name)) await walk(join(directory, entry.name))
      continue
    }
    if (!/\.(?:ts|tsx|js|jsx)$/.test(entry.name)) continue
    const absolute = join(directory, entry.name)
    const source = await readFile(absolute, "utf8")
    const lines = source.split(/\r?\n/)
    lines.forEach((line, index) => {
      const file = relative(root, absolute).replaceAll("\\", "/")
      if (/\buseStore\s*\(/.test(line) || /from\s+["\'][^"\']*store-context["\']/.test(line)) {
        hits.push({ file, line: index + 1, text: line.trim().slice(0, 220) })
      }
      if (line.includes("@/lib/store") || line.includes("@/lib/store-context") || line.includes('from "./store-context"') || line.includes('from "../lib/store')) {
        storeImportHits.push({ file, line: index + 1, text: line.trim().slice(0, 220) })
      }
      for (const target of legacyTargets) {
        if (line.includes(target)) importHits.push({ target, file, line: index + 1, text: line.trim().slice(0, 220) })
      }
    })
  }
}

for (const directory of roots) await walk(join(root, directory))
hits.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)
console.log(`Store consumer references found: ${hits.length}`)
for (const hit of hits) console.log(`${hit.file}:${hit.line}: ${hit.text}`)
console.log("Legacy component import references: " + importHits.length)
for (const hit of importHits) console.log(JSON.stringify(hit))

console.log("Store module import references: " + storeImportHits.length)
for (const hit of storeImportHits) console.log(JSON.stringify(hit))

if (hits.length > 0 || importHits.length > 0 || storeImportHits.length > 0) {
  console.error("Legacy Store/component references remain; review the audit output before proceeding.")
  process.exitCode = 1
}
