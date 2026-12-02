import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { msixVersion } from '../scripts/package-msix.mjs'

test('Store versions map stable SemVer to four fields with reserved revision zero', () => {
  assert.equal(msixVersion('1.1.0'), '1.1.0.0')
  assert.equal(msixVersion('65535.65535.65535'), '65535.65535.65535.0')
  for (const version of ['0.1.0', '1.2.3.4', '01.2.3', '1.2.3-beta', '1.2.3+build', '1.65536.0', '', null]) {
    assert.throws(() => msixVersion(version))
  }
})

test('manifest retains the reserved Store identity and minimal desktop capability', () => {
  const template = readFileSync(new URL('../desktop/msix/AppxManifest.xml', import.meta.url), 'utf8')
  assert.match(template, /Name="MamboOJ\.MamboOJUtilities"/)
  assert.match(template, /Publisher="CN=BC27F56D-AC7D-47CB-8316-EAC4B2031834"/)
  assert.match(template, /<PublisherDisplayName>MamboOJ<\/PublisherDisplayName>/)
  assert.match(template, /EntryPoint="Windows.FullTrustApplication"/)
  assert.match(template, /TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0"/)
  assert.deepEqual([...template.matchAll(/<\w+:Capability Name="([^"]+)"/g)].map(match => match[1]), ['runFullTrust'])
  const metadata = JSON.parse(readFileSync(new URL('../desktop/release.json', import.meta.url)))
  assert.ok(template.replace('@VERSION@', msixVersion(metadata.version)).includes(metadata.version + '.0'))
})
