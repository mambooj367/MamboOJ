import { spawnSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repo = fileURLToPath(new URL('..', import.meta.url))
export function msixVersion(version) {
  if (typeof version !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
    throw new Error('MSIX requires a stable MAJOR.MINOR.PATCH version in desktop/release.json')
  }
  const parts = version.split('.').map(Number)
  if (!parts[0] || parts.some(value => !Number.isSafeInteger(value) || value > 65535)) {
    throw new Error('MSIX major version must be 1–65535; minor and patch must be 0–65535')
  }
  return version + '.0'
}

function run(command, args) {
  const result = spawnSync(command, args, { cwd: repo, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(command + ' failed (' + result.status + ')')
}

export function prepareLayout() {
  const version = msixVersion(JSON.parse(readFileSync(resolve(repo, 'desktop/release.json'))).version)
  const root = resolve(repo, 'build/msix')
  const layout = resolve(root, 'layout')
  // Clean only the generated MSIX workspace. Portable outputs live in dist/downloads.
  rmSync(root, { recursive: true, force: true })
  mkdirSync(resolve(layout, 'Assets'), { recursive: true })
  const template = readFileSync(resolve(repo, 'desktop/msix/AppxManifest.xml'), 'utf8')
  if (template.split('@VERSION@').length !== 2) throw new Error('Invalid manifest version placeholder')
  writeFileSync(resolve(layout, 'AppxManifest.xml'), template.replace('@VERSION@', version))
  for (const name of readdirSync(resolve(repo,'desktop/msix/Assets')).filter(name=>name.endsWith('.png'))) {
    const source = resolve(repo, 'desktop/msix/Assets', name)
    const image = readFileSync(source)
    if (image.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
        image.readUInt32BE(16) !== image.readUInt32BE(20)) {
      throw new Error('Invalid PNG asset: ' + name)
    }
    copyFileSync(source, resolve(layout, 'Assets', name))
  }
  cpSync(resolve(repo,'branding/store-listing'),resolve(root,'store-listing'),{recursive:true})
  run(process.execPath, ['scripts/package-utilities.mjs', '--store'])
  copyFileSync(resolve(repo, 'desktop/dist/NOTICES.txt'), resolve(layout, 'app/NOTICES.txt'))
  return root
}

function main() {
  const args = process.argv.slice(2)
  if (args.length > 1 || args.some(arg => arg !== '--prepare')) throw new Error('Use --prepare to stage without MakeAppx')
  if (!args.includes('--prepare') && process.platform !== 'win32') {
    throw new Error('package:msix needs Windows and Windows SDK. Use the Build MamboOJ Utilities MSIX workflow.')
  }
  const root = prepareLayout()
  if (args.includes('--prepare')) {
    console.log('Staged Store build at ' + resolve(root, 'layout'))
    return
  }
  run('powershell.exe', ['-NoProfile', '-NonInteractive', '-File', resolve(repo, 'scripts/pack-msix.ps1')])
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main()
