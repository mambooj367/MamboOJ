import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { msixVersion } from './package-msix.mjs'

const releaseFile = 'desktop/release.json'

export function compareVersions(left, right) {
  const a = msixVersion(left).split('.').map(Number)
  const b = msixVersion(right).split('.').map(Number)
  return a.reduce((order, field, index) => order || Math.sign(field - b[index]), 0)
}

export function planRelease({ event, current, previous, priorVersions = [], dryRun }) {
  const packageVersion = msixVersion(current)
  const publish = !dryRun && event === 'push' && previous != null &&
    compareVersions(current, previous) > 0 && priorVersions.every(version => compareVersions(current, version) > 0)
  return { publish, build: dryRun || publish, version: current, packageVersion }
}

function main() {
  const { GITHUB_EVENT_NAME, GITHUB_EVENT_PATH, GITHUB_OUTPUT, GITHUB_REF, GITHUB_SHA, MAMBO_DRY_RUN } = process.env
  if (GITHUB_REF !== 'refs/heads/main') throw new Error('Plan Utilities releases on main only.')
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
  if (git('rev-parse', 'HEAD') !== GITHUB_SHA) throw new Error('Release checkout differs from the workflow commit.')

  const current = JSON.parse(readFileSync(releaseFile)).version
  const dryRun = MAMBO_DRY_RUN === 'true'
  let previous
  let priorVersions = []
  if (GITHUB_EVENT_NAME === 'push') {
    const { before } = JSON.parse(readFileSync(GITHUB_EVENT_PATH))
    if (typeof before !== 'string' || !/^[0-9a-f]{40}$/.test(before) || /^0+$/.test(before)) {
      throw new Error('The push is missing its previous main commit.')
    }
    previous = JSON.parse(git('show', before + ':' + releaseFile)).version
    if (!dryRun && compareVersions(current, previous) > 0) {
      // A revert followed by a new bump must not reuse an earlier main version.
      const commits = git('log', '--first-parent', '--format=%H', before, '--', releaseFile)
      priorVersions = commits.split('\n').map(commit => JSON.parse(git('show', commit + ':' + releaseFile)).version)
    }
  }
  const result = planRelease({ event: GITHUB_EVENT_NAME, current, previous, priorVersions, dryRun })
  console.log(previous ? `Utilities on main: ${previous} → ${current}` : `Utilities on main: ${current}`)
  console.log(result.publish ? 'New version on main.' : result.build ? 'Dry run.' : 'No release for this event.')
  appendFileSync(GITHUB_OUTPUT, Object.entries(result).map(([key, value]) => `${key}=${value}\n`).join(''))
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main()
