import { spawnSync } from 'node:child_process'
import { mkdirSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {verifyWindowsIcon} from './verify-windows-icon.mjs'

const repo = fileURLToPath(new URL('..', import.meta.url))
const store = process.argv.includes('--store')
if (process.argv.slice(2).some(argument => argument !== '--store')) throw new Error('Unknown packaging argument')
const downloads = store ? resolve(repo, 'build', 'msix', 'layout', 'app') : resolve(repo, 'dist', 'downloads')
const executable = resolve(downloads, 'MamboOJ-Utilities-win-x64.exe')
mkdirSync(downloads, { recursive: true })
const key = store ? '' : (process.env.MAMBO_UPDATE_PUBLIC_KEY ?? '').trim()
if (key && (Buffer.from(key, 'base64').length !== 32 || Buffer.from(key, 'base64').toString('base64') !== key)) {
  throw new Error('MAMBO_UPDATE_PUBLIC_KEY must be a Base64 raw Ed25519 public key')
}
const linking = '-s -w -H=windowsgui' + (store ? ' -X=main.distributionChannel=store' : '') + (key ? ' -X=main.updatePublicKey=' + key : '')
const env = { ...process.env, GOOS: 'windows', GOARCH: 'amd64', CGO_ENABLED: '0' }
delete env.MAMBO_UPDATE_SIGNING_KEY
// Generate resources on the build host, then cross-compile the Windows executable.
// The pinned build-only tool never becomes an application runtime dependency.
const toolEnv={...process.env}
for(const name of ['GOOS','GOARCH','CGO_ENABLED','MAMBO_UPDATE_SIGNING_KEY'])delete toolEnv[name]
const resources=spawnSync('go',['run','-mod=readonly','github.com/akavel/rsrc','-arch','amd64',
  '-ico',resolve(repo,'desktop/resources/app.ico'),'-o',resolve(repo,'desktop/rsrc_windows_amd64.syso')],{
  cwd:resolve(repo,'desktop/tools/rsrc'),env:toolEnv,stdio:'inherit',
})
if(resources.error)throw resources.error
if(resources.status!==0)process.exit(resources.status??1)
const build = spawnSync('go', ['build', '-buildvcs=false', '-trimpath', '-ldflags=' + linking, '-o', executable, '.'], {
  cwd: resolve(repo, 'desktop'),
  env,
  stdio: 'inherit',
})
if (build.error) throw build.error
if (build.status !== 0) process.exit(build.status ?? 1)
verifyWindowsIcon(executable)
if (!store && statSync(executable).size > 25 * 1024 * 1024) {
  throw new Error('Windows executable exceeds the Cloudflare Pages asset limit of 25 MiB.')
}
