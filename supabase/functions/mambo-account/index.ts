import { createClient } from 'npm:@supabase/supabase-js@2.119.1'

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void }

const url = Deno.env.get('SUPABASE_URL')!
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const site = new URL(Deno.env.get('MAMBO_SITE_URL') || 'https://mambooj.pages.dev')
const allowedOrigins = new Set([site.origin, ...(Deno.env.get('MAMBO_AUTH_ORIGINS') || '').split(',').map(s => s.trim()).filter(Boolean)])
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const admin = createClient(url, serviceKey, options)
const publicAuth = () => createClient(url, anonKey, options)

const usernamePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{2,47}$/
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const tokenPattern = /^[a-f0-9]{64}$/
const recoveryTokenPattern = /^[a-f0-9]{40,128}$/
const accepted = { ok: true }
const passwordEncoder = new TextEncoder()
const predictablePasswords = new Set([
  '123456789012345', '1234567890123456', '12345678901234567890',
  'qwertyuiopasdfgh', 'qwertyuiopasdfghjkl', 'abcdefghijklmnopqrstuvwxyz',
  'password123456789', 'password12345678', 'iloveyou12345678',
])

type Identity = { username: string; auth_email: string; contact_email: string | null }
type Signup = { username: string; email: string }

class AccountError extends Error {
  constructor(readonly code: string, readonly status: number) { super(code) }
}

function validateNewPassword(password: string, username = '') {
  // Match the minimum enforced by Supabase Auth before consuming a recovery token.
  if (Array.from(password).length < 6 || passwordEncoder.encode(password).length > 72 ||
      !/\p{L}/u.test(password) || !/\p{Nd}/u.test(password) || !/[\p{P}\p{S}]/u.test(password)) {
    throw new AccountError('invalid_password', 400)
  }
  const normalized = password.trim().normalize('NFKC').toLowerCase()
  if (normalized === username.toLowerCase() || predictablePasswords.has(normalized) || /^(.{1,4})\1+$/su.test(normalized)) {
    throw new AccountError('weak_password', 400)
  }
}

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await admin.rpc(name, args)
  if (error) throw new Error(name)
  return data as T
}

function directory(username: string | null, email: string | null) {
  return rpc<Identity[]>('mambo_account_directory', { p_username: username, p_email: email })
}

async function signedInUser(authorization: string | null, errorCode: string) {
  const token = authorization?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) throw new AccountError(errorCode, 401)
  const { data, error } = await publicAuth().auth.getUser(token)
  if (error || !data.user) throw new AccountError(errorCode, 401)
  return data.user
}

const bytesToHex = (bytes: Uint8Array) => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')
const newEmailToken = () => bytesToHex(crypto.getRandomValues(new Uint8Array(32)))
async function digest(value: string) {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))))
}

async function throttle(scope: string, subject: string, window: number, limit: number) {
  const allowed = await rpc<boolean>('mambo_account_throttle', {
    p_scope: scope, p_subject: await digest(subject), p_window: window, p_limit: limit,
  })
  if (!allowed) throw new AccountError('rate_limited', 429)
}

async function verifyCaptcha(token: unknown, origin: string | null, action: string) {
  const secret = Deno.env.get('MAMBO_TURNSTILE_SECRET')
  if (!secret) throw new AccountError('unavailable', 503)
  if (typeof token !== 'string' || !token || token.length > 2048) {
    throw new AccountError('captcha_failed', 400)
  }
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret, response: token }),
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error('turnstile_verify')
  const result = await response.json()
  if (!result.success || result.action !== action || typeof result.hostname !== 'string' ||
    ![...allowedOrigins].some(allowed => {
      const host = URL.parse(allowed)?.hostname
      return host === result.hostname && (!origin || allowed === origin)
    })) {
    throw new AccountError('captcha_failed', 400)
  }
}

const visitLifetime = 24 * 60 * 60 * 1000

async function visitKey() {
  const secret = Deno.env.get('MAMBO_TURNSTILE_SECRET')
  if (!secret) throw new AccountError('unavailable', 503)
  return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
}

function visitPayload(claim: string, origin: string | null) {
  return new TextEncoder().encode(`mambo-visit-v1:${origin ?? site.origin}:${claim}`)
}

async function createVisitProof(origin: string | null) {
  const claim = `${Date.now() + visitLifetime}.${crypto.randomUUID()}`
  const signature = await crypto.subtle.sign('HMAC', await visitKey(), visitPayload(claim, origin))
  return `${claim}.${bytesToHex(new Uint8Array(signature))}`
}

async function createAccount(username: string, password: string, email: string) {
  const { error } = await admin.auth.admin.createUser({
    email: 'a' + crypto.randomUUID().replaceAll('-', '') + '@accounts.mambo.invalid',
    password,
    email_confirm: true,
    user_metadata: { display_name: username },
    app_metadata: { mambo_login: { username, email, method: 'email' } },
  })
  if (error) {
    if ((await directory(username, null)).length) throw new AccountError('username_taken', 409)
    if ((await directory(null, email)).length) throw new AccountError('email_taken', 409)
    throw new AccountError('activation_failed', 422)
  }
  return accepted
}

function mailer() {
  const from = Deno.env.get('MAMBO_MAIL_FROM')
  const key = Deno.env.get('MAMBO_RESEND_API_KEY')
  if (!from || !key) throw new AccountError('mail_unavailable', 503)
  return async (recipient: string, subject: string, message: string) => {
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({ from, to: [recipient], subject, text: message }),
      signal: AbortSignal.timeout(9000),
    }).catch(() => {
      console.error('MamboOJ could not reach mail provider')
      throw new AccountError('mail_unavailable', 503)
    })
    if (!result.ok) {
      console.error('MamboOJ mail provider HTTP status', result.status)
      throw new AccountError('mail_unavailable', 503)
    }
  }
}

function emailLink(action: string, token: string) {
  const link = new URL(site)
  link.hash = '/account/' + action + '?token=' + encodeURIComponent(token)
  return link.toString()
}

async function saveEmailLink(userId: string, token: string, email: string | null) {
  const status = await rpc<string>('mambo_account_email_link', {
    p_user: userId, p_digest: await digest(token), p_email: email,
  })
  if (status === 'ok') return
  if (status === 'email_taken' || status === 'email_already_linked') throw new AccountError(status, 409)
  if (status === 'invalid_link') throw new AccountError('email_link_invalid', 400)
  if (status === 'invalid_input') throw new AccountError(status, 400)
  throw new AccountError('unavailable', 503)
}

async function handle(body: Record<string, unknown>, origin: string | null, authorization: string | null, ip: string) {
  const action = body.action
  if (action === 'visit') {
    await verifyCaptcha(body.captcha, origin, action)
    return { ok: true, visitProof: await createVisitProof(origin) }
  }
  if (action === 'submit') {
    const user = await signedInUser(authorization, 'submit_signin')
    if (ip) await throttle('submit_ip', ip, 60, 120)
    await verifyCaptcha(body.captcha, origin, action)
    const submitted = await admin.rpc('mambo_submit_verified', {
      p_user: user.id, p_slug: body.p_slug, p_language: body.p_language,
      p_source: body.p_source, p_request: body.p_request, p_contest: body.p_contest ?? null,
    })
    if (submitted.error) {
      if (submitted.error.code === 'P0001' || submitted.error.code === '42501') {
        return { submitError: submitted.error.message }
      }
      throw new AccountError('unavailable', 503)
    }
    // The previous database version returned a bare UUID, so keep working if
    // this function is deployed before the 031 migration is applied.
    const outcome = submitted.data as
      string | { id?: string; error?: string; retry_after?: number; kind?: string } | null
    if (typeof outcome === 'string') {
      if (!outcome) throw new AccountError('unavailable', 503)
      return { id: outcome }
    }
    if (!outcome || typeof outcome !== 'object') throw new AccountError('unavailable', 503)
    if (outcome.error) {
      return { submitError: outcome.error, retryAfter: outcome.retry_after ?? 0, submitKind: outcome.kind ?? '' }
    }
    if (!outcome.id) throw new AccountError('unavailable', 503)
    return { id: outcome.id }
  }
  const username = typeof body.username === 'string' ? body.username.trim() : ''
  // Older clients sent the login identifier as username.
  const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : username
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const token = typeof body.token === 'string' ? body.token : ''

  if (action === 'link-email') {
    const user = await signedInUser(authorization, 'account_signin')
    if (email.length > 254 || !emailPattern.test(email)) throw new AccountError('invalid_input', 400)
    const send = mailer()
    await throttle('email_link_user', user.id, 600, 4)
    await throttle('mail_global', '*', 3600, 40)
    await throttle('mail_address', email, 600, 4)
    const linkToken = newEmailToken()
    await saveEmailLink(user.id, linkToken, email)
    await send(email, 'Xác nhận email tài khoản MamboOJ', [
      'Xác nhận email cho tài khoản MamboOJ tại ' + emailLink('confirm-email', linkToken),
      'Hãy đăng nhập bằng chính tài khoản đã yêu cầu liên kết email.',
      'Liên kết có hiệu lực trong 30 phút. Nếu bạn không gửi yêu cầu này, hãy bỏ qua email.',
    ].join('\n\n'))
    return accepted
  }

  if (action === 'confirm-email') {
    const user = await signedInUser(authorization, 'account_signin')
    if (!tokenPattern.test(token)) throw new AccountError('email_link_invalid', 400)
    await throttle('email_link_finish', user.id, 300, 8)
    await saveEmailLink(user.id, token, null)
    return accepted
  }

  if (action === 'login') {
    const byEmail = identifier.includes('@')
    const validIdentifier = byEmail ? identifier.length <= 254 && emailPattern.test(identifier) : usernamePattern.test(identifier)
    if (!validIdentifier || !password || passwordEncoder.encode(password).length > 4096) {
      throw new AccountError('invalid_login', 401)
    }
    await verifyCaptcha(body.captcha, origin, action)
    await throttle('login_global', '*', 300, 300)
    const identities = byEmail ? await directory(null, identifier.toLowerCase()) : await directory(identifier, null)
    const identity = identities.length === 1 ? identities[0] : null
    await throttle('login_username', (identity?.username ?? identifier).toLowerCase(), 300, 12)
    const { data, error } = await publicAuth().auth.signInWithPassword({
      email: identity?.auth_email || 'unknown@accounts.mambo.invalid', password,
    })
    if (error?.status === 429) throw new AccountError('rate_limited', 429)
    if (error || !identity || !data.session) throw new AccountError('invalid_login', 401)
    return { access_token: data.session.access_token, refresh_token: data.session.refresh_token }
  }

  if (action === 'signup') {
    if (!usernamePattern.test(username) || username.length > 32 || username.toLowerCase().startsWith('mambo-legacy-')) {
      throw new AccountError('invalid_input', 400)
    }
    if (email.length > 254 || !emailPattern.test(email)) throw new AccountError('invalid_input', 400)
    const send = mailer()
    await verifyCaptcha(body.captcha, origin, action)
    await throttle('signup_username', username.toLowerCase(), 600, 4)
    await throttle('mail_global', '*', 3600, 40)
    await throttle('mail_address', email, 600, 4)
    if ((await directory(username, null)).length) throw new AccountError('username_taken', 409)
    if ((await directory(null, email)).length) return accepted

    const signupToken = newEmailToken()
    await rpc('mambo_signup_challenge', {
      p_digest: await digest(signupToken), p_username: username, p_email: email,
    })
    await send(email, 'Xác nhận email MamboOJ', [
      'Bạn đã yêu cầu đăng ký tài khoản MamboOJ với tên đăng nhập ' + username + '.',
      'Xác nhận email và đặt mật khẩu tại ' + emailLink('activate', signupToken),
      'Liên kết có hiệu lực trong 30 phút. Nếu bạn không gửi yêu cầu này, hãy bỏ qua email.',
    ].join('\n\n'))
    return accepted
  }

  if (action === 'forgot-password' || action === 'forgot-username') {
    if (email.length > 254 || !emailPattern.test(email)) throw new AccountError('invalid_input', 400)
    if (action === 'forgot-password' && username && !usernamePattern.test(username)) {
      throw new AccountError('invalid_input', 400)
    }
    await verifyCaptcha(body.captcha, origin, action)
    const send = mailer()
    await throttle('mail_global', '*', 3600, 40)
    await throttle('mail_address', email, 600, 4)

    EdgeRuntime.waitUntil((async () => {
      const identities = await directory(action === 'forgot-password' && username ? username : null, email)
      if (action === 'forgot-username') {
        if (identities.length) {
          await send(email, 'Tên đăng nhập MamboOJ', 'Các tên đăng nhập dùng địa chỉ email này:\n\n' +
            identities.map(identity => identity.username).join('\n'))
        }
        return
      }
      if (identities.length !== 1) return
      const [identity] = identities
      const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email: identity.auth_email })
      if (error || !data.properties?.hashed_token) throw new Error('generate_recovery_link')
      await send(email, 'Đặt lại mật khẩu MamboOJ', [
        'Bạn đã yêu cầu đặt lại mật khẩu cho tài khoản ' + identity.username + '.',
        'Đặt mật khẩu mới tại ' + emailLink('reset', data.properties.hashed_token),
        'Nếu bạn không gửi yêu cầu này, hãy bỏ qua email.',
      ].join('\n\n'))
    })().catch(() => console.error('MamboOJ recovery email failed')))
    return accepted
  }

  if (action !== 'activate' && action !== 'reset') throw new AccountError('invalid_input', 400)
  if (!(action === 'activate' ? tokenPattern : recoveryTokenPattern).test(token)) throw new AccountError('invalid_link', 400)
  validateNewPassword(password)
  await throttle('finish_global', '*', 300, 150)
  await throttle('finish_token', token, 300, 8)

  if (action === 'activate') {
    const [signup] = await rpc<Signup[]>('mambo_signup_challenge', {
      p_digest: await digest(token), p_username: null, p_email: null,
    })
    if (!signup) throw new AccountError('invalid_link', 400)
    validateNewPassword(password, signup.username)
    return createAccount(signup.username, password, signup.email)
  }

  const client = publicAuth()
  const { error: tokenError, data } = await client.auth.verifyOtp({ token_hash: token, type: 'recovery' })
  if (tokenError || !data.session) throw new AccountError('invalid_link', 400)
  const { error: updateError } = await client.auth.updateUser({ password })
  await client.auth.signOut()
  if (updateError) throw new AccountError('reset_failed', 422)
  return accepted
}

Deno.serve(async request => {
  const origin = request.headers.get('Origin')
  const headers = new Headers({
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info',
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  })
  if (origin && allowedOrigins.has(origin)) headers.set('Access-Control-Allow-Origin', origin)
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers })
  if (origin && !allowedOrigins.has(origin)) return json({ error: 'origin_denied' }, 403)
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (request.method !== 'POST') return json({ error: 'invalid_method' }, 405)
  try {
    const raw = await request.text()
    if (raw.length > 400 * 1024) return json({ error: 'invalid_input' }, 400)
    let body: unknown
    try { body = JSON.parse(raw) } catch { return json({ error: 'invalid_input' }, 400) }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'invalid_input' }, 400)
    const fields = body as Record<string, unknown>
    if (raw.length > 8192 && fields.action !== 'submit') return json({ error: 'invalid_input' }, 400)
    const ip = request.headers.get('cf-connecting-ip')?.trim() ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || ''
    return json(await handle(fields, origin, request.headers.get('Authorization'), ip))
  } catch (error) {
    if (error instanceof AccountError) return json({ error: error.code }, error.status)
    console.error('MamboOJ account processing failed', error instanceof Error ? error.name : 'unknown')
    return json({ error: 'unavailable' }, 503)
  }
})
