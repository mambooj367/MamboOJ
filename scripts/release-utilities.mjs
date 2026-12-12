import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const origin = 'https://mambooj.io.vn'
const exe = 'MamboOJ-Utilities-win-x64.exe'
const linux = 'MamboOJ-Utilities-linux-x64.tar.gz'
const repo = fileURLToPath(new URL('..', import.meta.url))
const dist = join(repo, 'dist')
const download = join(dist, 'downloads', exe)
const manifest = 'latest.json'
const scopes = { manifest: 'MamboOJ Utilities manifest v1\0', exe: 'MamboOJ Utilities EXE SHA-256 v1\0' }
const spki = Buffer.from('302a300506032b6570032100', 'hex')
const maxManifest = 64 * 1024
const maxExecutable = 25 * 1024 * 1024
const versionPattern = /^(0|[1-9][0-9]{0,8})\.(0|[1-9][0-9]{0,8})\.(0|[1-9][0-9]{0,8})$/

function checkedKey(value) {
  const bytes = Buffer.from(value ?? '', 'base64')
  if (bytes.length !== 32 || bytes.toString('base64') !== value) throw new Error('Expected a Base64 raw Ed25519 public key')
  return createPublicKey({ key: Buffer.concat([spki, bytes]), type: 'spki', format: 'der' })
}

function message(scope, bytes) {
  return Buffer.concat([Buffer.from(scopes[scope]), bytes])
}

function publicBytes(key) {
  return key.export({ type: 'spki', format: 'der' }).subarray(spki.length)
}

function verifySignature(key, scope, bytes, signature) {
  return verify(null, message(scope, bytes), key, Buffer.from(signature ?? '', 'base64'))
}

function executableURL(version) {
  if (!versionPattern.test(version)) throw new Error('Expected a stable SemVer version (X.Y.Z)')
  return origin + '/updates/' + version + '/' + exe
}

function verifyManifest(wire, key) {
  if (wire.length > maxManifest) throw new Error('Manifest is too large')
  const wrapper = JSON.parse(wire)
  const payload = Buffer.from(wrapper.payload ?? '', 'base64')
  if (!verifySignature(key, 'manifest', payload, wrapper.signature)) throw new Error('Invalid published manifest signature')
  const release = JSON.parse(payload)
  if (release.url !== executableURL(release.version) || !Number.isSafeInteger(release.size) ||
      release.size < 1 || release.size > maxExecutable || !/^[a-f0-9]{64}$/.test(release.sha256) ||
      !verifySignature(key, 'exe', Buffer.from(release.sha256, 'hex'), release.binarySignature)) {
    throw new Error('Invalid published release metadata')
  }
  return release
}

async function responseBytes(response, limit) {
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.byteLength
    if (size > limit) throw new Error('Update response exceeds its size limit')
    chunks.push(Buffer.from(chunk))
  }
  return Buffer.concat(chunks)
}

async function get(url) {
  const request = address => fetch(address, { redirect: 'error', signal: AbortSignal.timeout(60000), cache: 'no-store' })
  const response = await request(url)
  if (response.status !== 403 || !['restore', 'restore-linux'].includes(command)) return response

  // Production deployment from run 48197695689. Never use a pinned snapshot
  // to decide whether to sign a release or to restore a different version.
  const { version } = JSON.parse(await readFile(join(repo, 'desktop', 'release.json')))
  if (version !== '1.2.5') return response
  await response.body?.cancel()
  console.log('Restoring Utilities 1.2.5 from its Cloudflare Pages deployment')
  return request('https://73a1f1ff.mambooj.pages.dev' + new URL(url).pathname)
}

async function published(key, allowAbsent = false) {
  const response = await get(origin + '/updates/' + manifest)
  const missing = response.status === 404 || (response.ok && response.headers.get('content-type')?.startsWith('text/html'))
  if (missing && allowAbsent) {
    await response.body?.cancel()
    return null
  }
  if (!response.ok) throw new Error('Cannot read the official manifest (HTTP ' + response.status + ')')
  const wire = await responseBytes(response, maxManifest)
  return { wire, release: verifyManifest(wire, key) }
}

function digest(bytes) {
  return createHash('sha256').update(bytes).digest()
}

function versionCompare(left, right) {
  const old = right.split('.').map(Number)
  return left.split('.').map(Number).reduce((order, value, index) => order || Math.sign(value - old[index]), 0)
}

async function writeBundle(wire, binary, release) {
  const asset = join(dist, 'updates', release.version, exe)
  await mkdir(join(dist, 'updates', release.version), { recursive: true })
  await mkdir(join(dist, 'downloads'), { recursive: true })
  await writeFile(asset, binary)
  await writeFile(download, binary)
  await writeFile(join(dist, 'updates', manifest), wire)
}

async function restore({ wire, release }) {
  const response = await get(release.url)
  if (!response.ok) throw new Error('Cannot restore the official executable (HTTP ' + response.status + ')')
  const binary = await responseBytes(response, release.size)
  if (binary.length !== release.size || digest(binary).toString('hex') !== release.sha256) {
    throw new Error('The official executable failed SHA-256 verification')
  }
  await writeBundle(wire, binary, release)
  console.log('Kept signed desktop release ' + release.version)
}

async function restoreLinux() {
  const base = origin + '/downloads/' + linux
  const checksum = await get(base + '.sha256')
  if (!checksum.ok) throw new Error('Cannot read the published Linux checksum (HTTP ' + checksum.status + ')')
  const record = (await responseBytes(checksum, 256)).toString('ascii').trim()
  const [hash, filename] = record.split(/\s+/)
  if (!/^[a-f0-9]{64}$/.test(hash) || filename !== linux || record !== hash + '  ' + linux) {
    throw new Error('Invalid published Linux checksum record')
  }
  const response = await get(base)
  if (!response.ok) throw new Error('Cannot restore the published Linux archive (HTTP ' + response.status + ')')
  const bytes = await responseBytes(response, maxExecutable)
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b || digest(bytes).toString('hex') !== hash) {
    throw new Error('The published Linux archive failed verification')
  }
  await mkdir(join(dist, 'downloads'), { recursive: true })
  await writeFile(join(dist, 'downloads', linux), bytes)
  await writeFile(join(dist, 'downloads', linux + '.sha256'), record + '\n')
  console.log('Kept the published Linux archive')
}

async function signRelease(key, prior) {
  const metadata = await readFile(join(repo, 'desktop', 'release.json'))
  const source = JSON.parse(metadata)
  const url = executableURL(source.version)
  if (prior && versionCompare(source.version, prior.release.version) <= 0) {
    throw new Error('Bump desktop/release.json above the published version before signing')
  }
  const validLog = entries => Array.isArray(entries) && entries.length > 0 &&
    entries.every(entry => typeof entry === 'string' && entry.trim())
  if (!validLog(source.changelog?.vi) || !validLog(source.changelog?.en)) {
    throw new Error('Add changelog entries in Vietnamese and English')
  }
  const privateEncoded = process.env.MAMBO_UPDATE_SIGNING_KEY
  if (!privateEncoded) throw new Error('MAMBO_UPDATE_SIGNING_KEY is required for signing')
  const privateKey = createPrivateKey({ key: Buffer.from(privateEncoded, 'base64'), type: 'pkcs8', format: 'der' })
  if (privateKey.asymmetricKeyType !== 'ed25519' || !publicBytes(createPublicKey(privateKey)).equals(publicBytes(key))) {
    throw new Error('Signing key does not match the trusted public key')
  }

  const binary = await readFile(download)
  const offset = binary.length >= 64 ? binary.readUInt32LE(60) : 0
  if (binary.length > maxExecutable || offset < 64 || offset+6 > binary.length ||
      binary.readUInt16LE(0) !== 0x5a4d || binary.readUInt32LE(offset) !== 0x4550 ||
      binary.readUInt16LE(offset+4) !== 0x8664) {
    throw new Error('Build the Windows x64 executable before signing')
  }
  if (!binary.includes(Buffer.from(publicBytes(key).toString('base64'))) || !binary.includes(metadata)) {
    throw new Error('Rebuild the executable with this release metadata and public key before signing')
  }
  const sha256 = digest(binary)
  const release = {
    version: source.version, url, sha256: sha256.toString('hex'), size: binary.length,
    releasedAt: new Date().toISOString(), changelog: source.changelog,
    binarySignature: sign(null, message('exe', sha256), privateKey).toString('base64'),
  }
  const payload = Buffer.from(JSON.stringify(release))
  const wire = Buffer.from(JSON.stringify({
    payload: payload.toString('base64'),
    signature: sign(null, message('manifest', payload), privateKey).toString('base64'),
  }) + '\n')
  verifyManifest(wire, key)
  await writeBundle(wire, binary, release)
  console.log('Prepared signed desktop release ' + release.version)
}

async function keygen(path) {
  if (!path) throw new Error('Choose a new private directory outside the repository')
  const directory = resolve(path)
  await mkdir(directory, { mode: 0o700 })
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  await writeFile(join(directory, 'public.base64'), publicBytes(publicKey).toString('base64') + '\n', { flag: 'wx' })
  await writeFile(join(directory, 'private.base64'), privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64') + '\n',
    { flag: 'wx', mode: 0o600 })
  console.log('Created public.base64 and private.base64 in the specified directory.')
}

const [command, argument] = process.argv.slice(2)
if (command === 'keygen') {
  await keygen(argument)
} else if (command === 'restore-linux') {
  await restoreLinux()
} else {
  const key = checkedKey(process.env.MAMBO_UPDATE_PUBLIC_KEY)
  if (command === 'restore') await restore(await published(key))
  else if (command === 'sign') await signRelease(key, null)
  else if (command === 'release') await signRelease(key, await published(key, argument === '--first-release'))
  else if (command === 'publish-new') {
    const live = await published(key)
    const { version } = JSON.parse(await readFile(join(repo, 'desktop', 'release.json')))
    executableURL(version)
    if (versionCompare(version, live.release.version) <= 0) {
      await restore(live)
      await restoreLinux()
      console.log('Version already released or superseded; kept the currently published downloads.')
    } else {
      await signRelease(key, live)
    }
  } else throw new Error('Use keygen, sign, release, restore, restore-linux or publish-new')
}
