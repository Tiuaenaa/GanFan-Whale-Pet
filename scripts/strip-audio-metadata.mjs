// Strip identifying metadata from the bundled audio without touching samples.
//
// - MP3: remove ID3v2 (leading) and ID3v1 (trailing) tags.
// - WAV: remove LIST/INFO, bext, iXML, XMP and id3 chunks, keep fmt/data.
//
// Run after replacing an asset: `node scripts/strip-audio-metadata.mjs`
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ASSET_DIR = path.join(ROOT, 'src', 'assets')

function syncsafe(buf, offset) {
  return ((buf[offset] & 0x7f) << 21) | ((buf[offset + 1] & 0x7f) << 14) |
    ((buf[offset + 2] & 0x7f) << 7) | (buf[offset + 3] & 0x7f)
}

function stripMp3(buf) {
  let start = 0
  let end = buf.length
  if (buf.length >= 10 && buf.subarray(0, 3).toString('latin1') === 'ID3') {
    const flags = buf[5]
    const size = syncsafe(buf, 6)
    start = 10 + size + ((flags & 0x10) ? 10 : 0)
    if (start > end) start = 0
  }
  if (end - start >= 128 && buf.subarray(end - 128, end - 125).toString('latin1') === 'TAG') {
    end -= 128
  }
  return start === 0 && end === buf.length ? buf : buf.subarray(start, end)
}

const WAV_DROP = new Set(['LIST', 'bext', 'iXML', 'XMP ', 'axml', 'id3 ', 'ID3 '])

function stripWav(buf) {
  if (buf.length < 12 || buf.subarray(0, 4).toString('latin1') !== 'RIFF' ||
      buf.subarray(8, 12).toString('latin1') !== 'WAVE') return buf
  const chunks = []
  let offset = 12
  let changed = false
  while (offset + 8 <= buf.length) {
    const id = buf.subarray(offset, offset + 4).toString('latin1')
    const size = buf.readUInt32LE(offset + 4)
    const bodyEnd = offset + 8 + size
    if (bodyEnd > buf.length) break
    if (!WAV_DROP.has(id)) {
      chunks.push(buf.subarray(offset, Math.min(buf.length, bodyEnd + (size & 1))))
    } else {
      changed = true
    }
    offset = bodyEnd + (size & 1)
  }
  if (!changed) return buf
  const body = Buffer.concat(chunks)
  const header = Buffer.alloc(12)
  header.write('RIFF', 0, 'latin1')
  header.writeUInt32LE(4 + body.length, 4)
  header.write('WAVE', 8, 'latin1')
  return Buffer.concat([header, body])
}

if (!fs.existsSync(ASSET_DIR)) {
  console.error('asset folder not found: ' + ASSET_DIR)
  process.exit(1)
}

let changedCount = 0
for (const name of fs.readdirSync(ASSET_DIR)) {
  const ext = path.extname(name).toLowerCase()
  if (ext !== '.mp3' && ext !== '.wav') continue
  const file = path.join(ASSET_DIR, name)
  const before = fs.readFileSync(file)
  const after = ext === '.mp3' ? stripMp3(before) : stripWav(before)
  if (after.length !== before.length) {
    fs.writeFileSync(file, after)
    changedCount += 1
    console.log(`cleaned ${name}: ${before.length} -> ${after.length} bytes`)
  }
}
console.log(changedCount ? `done, ${changedCount} file(s) changed` : 'nothing to clean')
