// Regenerate the README screenshot from the real widget.
//
//   npm run screenshot
//   npm run screenshot -- docs/screenshot.png
//
// The app starts in test mode, clicks the pet once, saves the window and quits.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const electron = require('electron')
const out = path.resolve(root, process.argv[2] || 'docs/screenshot.png')

const child = spawn(electron, ['.'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    DSHPET_TEST: '1',
    // Never read the maintainer's real account or DSH logs while taking a doc shot.
    DSHPET_DATA_DIR: path.join(root, '.screenshot-data'),
    DSHW_NO_MIGRATE: '1',
    DSHPET_NO_DSH: '1',
    DSHPET_SCREENSHOT: out,
  },
})
child.on('exit', (code) => process.exit(code ?? 0))
