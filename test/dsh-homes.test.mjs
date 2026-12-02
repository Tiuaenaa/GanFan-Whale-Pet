import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {
  detectDshHomes,
  isDshHome,
  readSavedDshHome,
  saveDshHome,
} from '../src/lib/dsh-homes.mjs'

function tempRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ganfan-dsh-test-'))
}

function makeDshHome(dir) {
  fs.mkdirSync(path.join(dir, 'sessions'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'storages'), { recursive: true })
  return dir
}

test('isDshHome requires sessions and storages', () => {
  const root = tempRoot()
  const good = makeDshHome(path.join(root, 'good'))
  const noStorages = path.join(root, 'no-storages')
  fs.mkdirSync(path.join(noStorages, 'sessions'), { recursive: true })
  assert.equal(isDshHome(good), true)
  assert.equal(isDshHome(noStorages), false)
  assert.equal(isDshHome(path.join(root, 'missing')), false)
})

test('environment override wins and other homes are still listed', () => {
  const root = tempRoot()
  const appData = path.join(root, 'AppData')
  const home = path.join(root, 'home')
  const envHome = makeDshHome(path.join(root, 'portable', 'data'))
  const appHome = makeDshHome(path.join(appData, 'DeepSeekHarness'))
  const dotHome = makeDshHome(path.join(home, '.dsh'))

  const homes = detectDshHomes({
    appData,
    home,
    env: { DSHW_DSH_HOME: envHome },
  })
  assert.equal(homes[0], envHome)
  assert.ok(homes.includes(appHome))
  assert.ok(homes.includes(dotHome))
})

test('shallow appData scan finds a portable data folder', () => {
  const root = tempRoot()
  const appData = path.join(root, 'AppData')
  const home = path.join(root, 'home')
  const portable = makeDshHome(path.join(appData, 'Some Custom DSH Folder'))
  const unrelated = path.join(appData, 'Not DSH')
  fs.mkdirSync(path.join(unrelated, 'sessions'), { recursive: true })

  const homes = detectDshHomes({ appData, home, env: {} })
  assert.deepEqual(homes, [portable])
})

test('duplicate paths are returned once', () => {
  const root = tempRoot()
  const appData = path.join(root, 'AppData')
  const home = path.join(root, 'home')
  const dsh = makeDshHome(path.join(home, '.dsh'))
  const homes = detectDshHomes({ appData, home, env: { DSH_HOME: dsh } })
  assert.equal(homes.filter((p) => p === dsh).length, 1)
})

test('saved DSH home can be persisted and read back', () => {
  const root = tempRoot()
  const userData = path.join(root, 'userData')
  const dsh = makeDshHome(path.join(root, 'chosen'))
  assert.equal(readSavedDshHome(userData), '')
  assert.equal(saveDshHome(userData, dsh), dsh)
  assert.equal(readSavedDshHome(userData), dsh)
  assert.throws(() => saveDshHome(userData, path.join(root, 'missing')))
})
