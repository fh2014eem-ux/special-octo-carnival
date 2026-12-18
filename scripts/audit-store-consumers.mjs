import { readdir, readFile } from "node:fs/promises"
import { join, relative } from "node:path"

const root = process.cwd()
const roots = ["app", "components", "hooks", "lib"]
const excluded = new Set(["node_modules", ".next", ".git", "source-extracted"])
const hits = []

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
      if (/\buseStore\s*\(/.test(line) || /from\s+["\'][^"\']*store-context["\']/.test(line)) {
        hits.push({ file: relative(root, absolute).replaceAll("\\", "/"), line: index + 1, text: line.trim().slice(0, 220) })
      }
    })
  }
}

for (const directory of roots) await walk(join(root, directory))
hits.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)
console.log(`Store consumer references found: ${hits.length}`)
for (const hit of hits) console.log(`${hit.file}:${hit.line}: ${hit.text}`)