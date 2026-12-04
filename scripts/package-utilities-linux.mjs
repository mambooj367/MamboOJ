import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.platform !== 'linux' || process.arch !== 'x64') {
  throw new Error('Build the Linux x64 archive on a Linux x64 host.')
}

const repo = fileURLToPath(new URL('..', import.meta.url))
const desktop = join(repo, 'desktop')
const downloads = join(repo, 'dist', 'downloads')
const name = 'MamboOJ-Utilities-linux-x64'
const archive = name + '.tar.gz'
const temp = mkdtempSync(join(tmpdir(), 'mambooj-utilities-'))
const folder = join(temp, name)
const env = { ...process.env, GOOS: 'linux', GOARCH: 'amd64', CGO_ENABLED: '1' }
delete env.MAMBO_UPDATE_SIGNING_KEY

try {
  mkdirSync(folder)
  execFileSync('go', ['build', '-mod=readonly', '-buildvcs=false', '-trimpath', '-tags=webkitgtk',
    '-ldflags=-s -w', '-o', join(folder, 'mambooj-utilities'), '.'], {
    cwd: desktop, env, stdio: 'inherit',
  })
  copyFileSync(join(desktop, 'dist', 'NOTICES.txt'), join(folder, 'NOTICES.txt'))
  copyFileSync(join(repo, 'docs', 'UTILITIES-LINUX.md'), join(folder, 'README.md'))
  execFileSync('tar', ['-czf', join(temp, archive), '-C', temp, name], { stdio: 'inherit' })
  const bytes = readFileSync(join(temp, archive))
  if (bytes.length > 25 * 1024 * 1024) {
    throw new Error('The Linux archive exceeds the Cloudflare Pages asset limit of 25 MiB.')
  }

  const sha256 = createHash('sha256').update(bytes).digest('hex')
  mkdirSync(downloads, { recursive: true })
  writeFileSync(join(downloads, archive), bytes)
  writeFileSync(join(downloads, archive + '.sha256'), sha256 + '  ' + archive + '\n')
  console.log('Packaged Linux x64 Utilities at dist/downloads/' + archive)
} finally {
  rmSync(temp, { force: true, recursive: true })
}
