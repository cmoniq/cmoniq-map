import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { dirname, extname, join, resolve } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const THIS_DIR = dirname(fileURLToPath(import.meta.url))
// Works both from src/test and compiled dist/test
const PKG_ROOT = THIS_DIR.endsWith(join("dist", "test")) ? resolve(THIS_DIR, "../..") : resolve(THIS_DIR, "..")

const PICTURE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".ico", ".bmp", ".avif"])

const FORBIDDEN_RUNTIME_PATTERNS: readonly (readonly [string, RegExp])[] = [
  ["node:fs import", /from\s+["'](?:node:)?fs(?:\/promises)?["']/],
  ["node:http/https/net import", /from\s+["'](?:node:)?(?:http|https|http2|net|tls|dgram|dns)["']/],
  ["node:child_process import", /from\s+["'](?:node:)?child_process["']/],
  ["cmon-logging import", /@cmoniq\/cmoniq-logging/],
  ["fetch call", /\bfetch\s*\(/],
  ["XMLHttpRequest", /\bXMLHttpRequest\b/],
  ["WebSocket", /\bWebSocket\b/],
  ["console logging", /\bconsole\.(?:log|info|warn|error|debug|trace)\s*\(/],
]

function walkFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist" || entry.name === ".tsc-cache") continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walkFiles(full, out)
    else out.push(full)
  }
  return out
}

test("package holds zero picture files", () => {
  const files = walkFiles(PKG_ROOT)
  const pictures = files.filter((file) => PICTURE_EXTENSIONS.has(extname(file).toLowerCase()))
  assert.deepEqual(pictures, [], `package must hold no picture files, found: ${pictures.join(", ")}`)
})

test("runtime source opens no network connection, opens no file, and writes no log", () => {
  const srcFiles = walkFiles(join(PKG_ROOT, "src")).filter((file) => file.endsWith(".ts"))
  assert.ok(srcFiles.length > 0)
  for (const file of srcFiles) {
    const text = readFileSync(file, "utf8")
    for (const [label, pattern] of FORBIDDEN_RUNTIME_PATTERNS) {
      assert.equal(pattern.test(text), false, `${file} must not contain ${label}`)
    }
  }
})

test("package.json sets a repository address and declares zero runtime dependencies", () => {
  const manifest = JSON.parse(readFileSync(join(PKG_ROOT, "package.json"), "utf8"))
  const repoUrl = typeof manifest.repository === "string" ? manifest.repository : manifest.repository?.url
  assert.equal(typeof repoUrl, "string")
  assert.ok(repoUrl.trim().length > 0, "package.json must declare repository url")
  assert.deepEqual(manifest.dependencies ?? {}, {})
})
