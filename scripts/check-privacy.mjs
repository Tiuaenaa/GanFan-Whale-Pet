// Fail the build if anything that looks like a personal path, account or
// secret is about to be committed. Run: `npm run check:privacy`.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SELF = path.resolve(fileURLToPath(import.meta.url))
const SKIP_DIRS = new Set(['.git', 'node_modules', 'release', 'dist', '.tools', 'test-data', 'coverage'])
const SKIP_FILES = new Set(['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock'])
const TEXT_EXT = new Set([
  '.md', '.txt', '.js', '.mjs', '.cjs', '.json', '.yml', '.yaml', '.html', '.css',
  '.gitignore', '.gitattributes', '.editorconfig', '.yml',
])

const EMAIL_ALLOW = new Set([
  'example.com',
  'users.noreply.github.com',
  'noreply.github.com',
])

const RULES = [
  {
    name: 'Windows user path',
    re: /[A-Za-z]:\\Users\\[^\\\s"'`]+/g,
    hint: '改用 %USERPROFILE% / app.getPath(...)',
  },
  {
    name: 'macOS / Linux home path',
    re: /(?:\/Users\/|\/home\/)[A-Za-z0-9._-]+/g,
    hint: '改用 ~ / os.homedir()',
  },
  {
    name: 'private DSH data path',
    re: /DeepSeekHarnessData/gi,
    hint: '不要写死 DSH 数据目录，用 detectDshHomes()',
  },
  {
    name: 'email address',
    re: /[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g,
    allow: (m) => EMAIL_ALLOW.has(m[1].toLowerCase()),
    hint: '去掉个人邮箱；用 GitHub noreply 地址',
  },
  {
    name: 'API key',
    re: /\bsk-[A-Za-z0-9_-]{20,}/g,
    hint: '不要把 API Key 写进仓库',
  },
  {
    name: 'GitHub token',
    re: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/g,
    hint: '撤销并移除 token',
  },
  {
    name: 'AWS access key',
    re: /\bAKIA[0-9A-Z]{16}\b/g,
    hint: '撤销并移除 access key',
  },
  {
    name: 'Slack token',
    re: /\bxox[baprs]-[A-Za-z0-9-]{10,}/g,
    hint: '撤销并移除 token',
  },
  {
    name: 'private key block',
    re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g,
    hint: '移除私钥',
  },
]

const BAD_FILES = new Set([
  'credentials.bin',
  '.credentials.yaml',
  '.dshw-api.json',
  '.dshw-usage.json',
  '.dshw-turn.json',
  '.dshw-size.json',
  '.dshw-bubble.json',
  '.dshw-codex.json',
  'dsh-home.txt',
])

function walk(dir) {
  const files = []
  let entries
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch (err) { return files }
  for (const entry of entries) {
    if (entry.name.startsWith('.') && entry.name !== '.github' && entry.name !== '.gitignore' &&
        entry.name !== '.gitattributes' && entry.name !== '.editorconfig') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue
      files.push(...walk(full))
    } else if (entry.isFile()) {
      if (SKIP_FILES.has(entry.name)) continue
      files.push(full)
    }
  }
  return files
}

function pngTextChunks(buf) {
  const bad = []
  if (buf.length < 8) return bad
  let i = 8
  while (i + 12 <= buf.length) {
    const len = buf.readUInt32BE(i)
    if (len > buf.length) break
    const type = buf.subarray(i + 4, i + 8).toString('latin1')
    if (type === 'tEXt' || type === 'zTXt' || type === 'iTXt' || type === 'eXIf') bad.push(type)
    i += 12 + len
    if (type === 'IEND') break
  }
  return bad
}

function icoPngTextChunks(buf) {
  const bad = []
  if (buf.length < 6 || buf.readUInt16LE(2) !== 1) return bad
  const count = buf.readUInt16LE(4)
  for (let n = 0; n < count; n++) {
    const entry = 6 + n * 16
    if (entry + 16 > buf.length) break
    const size = buf.readUInt32LE(entry + 8)
    const offset = buf.readUInt32LE(entry + 12)
    if (offset + size > buf.length) continue
    const data = buf.subarray(offset, offset + size)
    if (data.subarray(0, 4).toString('latin1') !== '\x89PNG') continue
    bad.push(...pngTextChunks(data))
  }
  return bad
}

function wavMetadataChunks(buf) {
  const bad = []
  if (buf.length < 12 || buf.subarray(0, 4).toString('latin1') !== 'RIFF') return bad
  let i = 12
  while (i + 8 <= buf.length) {
    const id = buf.subarray(i, i + 4).toString('latin1')
    const size = buf.readUInt32LE(i + 4)
    if (['LIST', 'bext', 'iXML', 'XMP ', 'axml', 'id3 ', 'ID3 '].includes(id)) bad.push(id)
    i += 8 + size + (size & 1)
    if (i <= 0) break
  }
  return bad
}

const problems = []
const files = walk(ROOT)
for (const file of files) {
  if (file === SELF) continue
  const base = path.basename(file)
  const rel = path.relative(ROOT, file)
  if (BAD_FILES.has(base)) {
    problems.push(`${rel}: 不该提交的私人数据文件`)
    continue
  }
  const ext = path.extname(file).toLowerCase()

  if (ext === '.mp3' || ext === '.wav' || ext === '.png' || ext === '.ico') {
    const buf = fs.readFileSync(file)
    if (ext === '.mp3') {
      if (buf.subarray(0, 3).toString('latin1') === 'ID3') problems.push(`${rel}: MP3 含 ID3 标签`)
      const text = buf.toString('latin1')
      if (/Bilibili|XCoder/i.test(text)) problems.push(`${rel}: MP3 含编码器/来源字符串`)
    } else if (ext === '.wav') {
      const bad = wavMetadataChunks(buf)
      if (bad.length) problems.push(`${rel}: WAV 含元数据块 ${bad.join(', ')}`)
    } else if (ext === '.ico') {
      const bad = icoPngTextChunks(buf)
      if (bad.length) problems.push(`${rel}: ICO 内嵌 PNG 含文本元数据块 ${bad.join(', ')}`)
    } else {
      const bad = pngTextChunks(buf)
      if (bad.length) problems.push(`${rel}: PNG 含文本元数据块 ${bad.join(', ')}`)
    }
    continue
  }

  const isText = TEXT_EXT.has(ext) ||
    base === '.gitignore' || base === '.gitattributes' || base === '.editorconfig'
  if (!isText) continue
  let text
  try { text = fs.readFileSync(file, 'utf8') } catch (err) { continue }
  for (const rule of RULES) {
    rule.re.lastIndex = 0
    let m
    while ((m = rule.re.exec(text))) {
      if (rule.allow && rule.allow(m)) continue
      const line = text.slice(0, m.index).split(/\r?\n/).length
      const sample = m[0].replace(/\s+/g, ' ').slice(0, 120)
      problems.push(`${rel}:${line}: ${rule.name} -> ${sample}（${rule.hint}）`)
      if (m[0].length === 0) break
    }
  }
}

if (problems.length) {
  console.error('隐私检查未通过：\n')
  for (const p of problems) console.error('  ' + p)
  console.error(`\n共 ${problems.length} 处，请处理后再提交。`)
  process.exit(1)
}
console.log(`隐私检查通过：扫描了 ${files.length} 个文件，没有发现个人路径、邮箱或密钥。`)
