import { spawnSync } from 'node:child_process'
import { mkdirSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = fileURLToPath(new URL('..', import.meta.url))
const downloads = resolve(repo, 'dist', 'downloads')
const executable = resolve(downloads, 'MamboOJ-Utilities-win-x64.exe')
mkdirSync(downloads, { recursive: true })
const build = spawnSync('go', ['build', '-buildvcs=false', '-trimpath', '-ldflags=-s -w -H=windowsgui', '-o', executable, '.'], {
  cwd: resolve(repo, 'desktop'),
  env: { ...process.env, GOOS: 'windows', GOARCH: 'amd64', CGO_ENABLED: '0' },
  stdio: 'inherit',
})
if (build.error) throw build.error
if (build.status !== 0) process.exit(build.status ?? 1)
if (statSync(executable).size > 25 * 1024 * 1024) {
  throw new Error('Windows executable exceeds the Cloudflare Pages asset limit of 25 MiB.')
}
