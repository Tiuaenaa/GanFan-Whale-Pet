import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('host shim serves the page, brand config and widget routes', async () => {
  process.env.DSHPET_PORT = '0'
  process.env.DSHPET_NO_DSH = '1'
  const { startHost } = await import('../src/host-shim.mjs')
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ganfan-host-'))
  const credentials = {
    map: {},
    resolve(key) { return this.map[key] ? { value: this.map[key] } : null },
    set(key, value) { this.map[key] = value },
    delete(key) { delete this.map[key] },
  }
  const indexHtml = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8')
  const host = await startHost({
    dataDir,
    packageRoot: path.join(ROOT, 'src'),
    credentials,
    indexHtml,
    dshHome: '',
    log: () => {},
  })

  try {
    const get = async (p) => {
      const res = await fetch(`http://127.0.0.1:${host.port}${p}`)
      return { status: res.status, text: await res.text() }
    }

    const index = await get('/')
    assert.equal(index.status, 200)
    assert.match(index.text, /\/branding\.js/)
    assert.match(index.text, /\/deskpet-overlay\.js/)
    assert.match(index.text, /\/dsh-whale\/widget\.js/)

    const brand = await get('/branding.js')
    assert.equal(brand.status, 200)
    assert.match(brand.text, /__PET_BRAND__/)

    const widget = await get('/dsh-whale/widget.js')
    assert.equal(widget.status, 200)
    assert.ok(widget.text.length > 1000)

    const image = await get('/dsh-whale/image.png')
    assert.equal(image.status, 200)
  } finally {
    await host.close()
    delete process.env.DSHPET_PORT
    delete process.env.DSHPET_NO_DSH
  }
})
