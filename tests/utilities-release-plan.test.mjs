import assert from 'node:assert/strict'
import { test } from 'node:test'
import { planRelease } from '../scripts/plan-utilities-release.mjs'

test('only a higher version on a main push opens the production release paths', () => {
  assert.deepEqual(planRelease({ event: 'push', current: '1.2.10', previous: '1.2.9' }), {
    publish: true, build: true, version: '1.2.10', packageVersion: '1.2.10.0',
  })
  for (const previous of ['1.2.10', '1.3.0', undefined]) {
    assert.equal(planRelease({ event: 'push', current: '1.2.10', previous }).build, false)
  }
  for (const event of ['pull_request', 'workflow_dispatch']) {
    assert.equal(planRelease({ event, current: '1.2.10', previous: '1.2.9' }).build, false)
  }
  assert.throws(() => planRelease({ event: 'push', current: '1.2.10-beta', previous: '1.2.9' }))
  assert.equal(planRelease({ event: 'push', current: '1.2.10', previous: '1.2.9', priorVersions: ['1.2.10'] }).publish, false)
})

test('the dry run builds with the real version and cannot request a production release', () => {
  for (const event of ['workflow_dispatch', 'push']) {
    assert.deepEqual(planRelease({ event, current: '1.2.5', previous: '1.2.4', dryRun: true }), {
      publish: false, build: true, version: '1.2.5', packageVersion: '1.2.5.0',
    })
  }
})
