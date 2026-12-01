import { createClient } from 'npm:@supabase/supabase-js@2.119.1'

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void }

const url = Deno.env.get('SUPABASE_URL')!
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const site = new URL(Deno.env.get('MAMBO_SITE_URL') || 'https://mambooj.io.vn')
const allowedOrigins = new Set([site.origin, 'https://mambooj.io.vn', 'https://mambooj.pages.dev', ...(Deno.env.get('MAMBO_AUTH_ORIGINS') || '').split(',').map(s => s.trim()).filter(Boolean)])
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const admin = createClient(url, serviceKey, options)
const publicAuth = () => createClient(url, anonKey, options)

const usernamePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{2,47}$/
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const internalEmail = /@accounts\.mambo\.invalid$/i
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

const bearerToken = (authorization: string | null) => authorization?.match(/^Bearer (\S+)$/i)?.[1]

async function signedInUser(authorization: string | null, errorCode: string) {
  const token = bearerToken(authorization)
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

type Activation = { username: string; email: string; user_id: string | null }

async function activate(token: string, password: string) {
  const [activation] = await rpc<Activation[]>('mambo_consume_account_activation', {
    p_digest: await digest(token),
  })
  if (!activation) throw new AccountError('invalid_link', 400)

  const { username, email, user_id } = activation
  const result = user_id
    ? await admin.auth.admin.updateUserById(user_id, { password, email_confirm: true })
    : await admin.auth.admin.createUser({
      email: 'a' + crypto.randomUUID().replaceAll('-', '') + '@accounts.mambo.invalid',
      password,
      // Ownership of the contact address was proven by consuming the challenge.
      email_confirm: true,
      user_metadata: { display_name: username },
      app_metadata: { mambo_login: { username, email, method: 'shared_email' } },
    })
  if (result.error || !result.data.user) {
    console.error('MamboOJ account activation failed', result.error?.code ?? result.error?.status)
    throw new AccountError('activation_failed', 422)
  }
  return accepted
}

async function sendMail(recipient: string, subject: string, textContent: string) {
  const key = Deno.env.get('MAMBO_BREVO_API_KEY')
  if (!key) throw new AccountError('mail_unavailable', 503)
  const result = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': key },
    body: JSON.stringify({
      sender: { name: 'MamboOJ', email: 'noreply@mambooj.io.vn' },
      to: [{ email: recipient }],
      subject,
      textContent,
    }),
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

async function limitMail(ip: string, email: string, account: string) {
  await throttle('mail_ip', ip || 'unknown', 600, 12)
  if (account) await throttle('mail_account', account.toLowerCase(), 600, 5)
  await throttle('mail_address', email, 600, 5)
  await throttle('mail_global', '*', 3600, 100)
}

async function sendAccountEmail(action: string, username: string, email: string) {
  if (action === 'signup' || action === 'resend-confirmation') {
    const token = newEmailToken()
    const issued = await rpc<boolean>('mambo_issue_account_activation', {
      p_username: username, p_email: email, p_digest: await digest(token),
      p_resend: action === 'resend-confirmation',
    })
    if (issued) await sendMail(email, 'Xác nhận đăng ký MamboOJ', [
      'Xác nhận địa chỉ email cho tên đăng nhập ' + username + ':',
      emailLink('activate', token),
      'Liên kết có hiệu lực trong 30 phút và chỉ dùng một lần. Nếu bạn không gửi yêu cầu này, hãy bỏ qua email.',
    ].join('\n\n'))
    return
  }

  const identities = (await directory(username || null, email))
    .filter(identity => identity.contact_email === email)
  if (action === 'forgot-username') {
    if (identities.length) await sendMail(email, 'Tên đăng nhập MamboOJ',
      'Các tên đăng nhập đã xác nhận địa chỉ email này:\n\n' +
      identities.map(identity => identity.username).join('\n'))
    return
  }

  const [identity] = identities
  if (!identity) return
  const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email: identity.auth_email })
  if (error || !data.properties?.hashed_token) throw new Error('generate_recovery_link')
  await sendMail(email, 'Đặt lại mật khẩu MamboOJ', [
    'Bạn đã yêu cầu đặt lại mật khẩu cho tài khoản ' + identity.username + '.',
    'Đặt mật khẩu mới tại ' + emailLink('reset', data.properties.hashed_token),
    'Liên kết chỉ dùng một lần. Nếu bạn không gửi yêu cầu này, hãy bỏ qua email.',
  ].join('\n\n'))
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
  if (status === 'email_already_linked') throw new AccountError(status, 409)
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
    if (email.length > 254 || !emailPattern.test(email) || internalEmail.test(email)) throw new AccountError('invalid_input', 400)
    await verifyCaptcha(body.captcha, origin, action)
    await limitMail(ip, email, user.id)
    const linkToken = newEmailToken()
    await saveEmailLink(user.id, linkToken, email)
    await sendMail(email, 'Xác nhận email tài khoản MamboOJ', [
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
    if (!usernamePattern.test(identifier) || !password || passwordEncoder.encode(password).length > 4096) {
      throw new AccountError('invalid_login', 401)
    }
    await verifyCaptcha(body.captcha, origin, action)
    await throttle('login_ip', ip || 'unknown', 300, 30)
    await throttle('login_global', '*', 300, 300)
    await throttle('login_username', identifier.toLowerCase(), 300, 12)
    const [identity] = await directory(identifier, null)
    const { data, error } = await publicAuth().auth.signInWithPassword({
      email: identity?.auth_email || 'unknown@accounts.mambo.invalid', password,
    })
    if (error?.status === 429) throw new AccountError('rate_limited', 429)
    if (error || !identity || !data.session) throw new AccountError('invalid_login', 401)
    return { access_token: data.session.access_token, refresh_token: data.session.refresh_token }
  }

  if (action === 'change-password') {
    const user = await signedInUser(authorization, 'account_signin')
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : ''
    if (!user.email || !currentPassword || passwordEncoder.encode(currentPassword).length > 4096) {
      throw new AccountError('invalid_login', 401)
    }
    validateNewPassword(password)
    await verifyCaptcha(body.captcha, origin, action)
    await throttle('password_change_ip', ip || 'unknown', 600, 20)
    await throttle('password_change_user', user.id, 600, 5)
    const client = publicAuth()
    const { data, error } = await client.auth.signInWithPassword({ email: user.email, password: currentPassword })
    if (error?.status === 429) throw new AccountError('rate_limited', 429)
    if (error || !data.session || data.user?.id !== user.id) throw new AccountError('invalid_login', 401)
    try {
      const updated = await client.auth.updateUser({ password, current_password: currentPassword })
      if (updated.error) throw new AccountError('password_change_failed', 422)
    } finally {
      await client.auth.signOut({ scope: 'local' })
    }
    return accepted
  }

  if (action === 'signup' || action === 'resend-confirmation' ||
      action === 'forgot-password' || action === 'forgot-username') {
    if (email.length > 254 || !emailPattern.test(email) || internalEmail.test(email)) throw new AccountError('invalid_input', 400)
    if (action !== 'forgot-username' && !usernamePattern.test(username)) throw new AccountError('invalid_input', 400)
    if ((action === 'signup' || action === 'resend-confirmation') &&
        (username.length > 32 || username.toLowerCase().startsWith('mambo-legacy-'))) {
      throw new AccountError('invalid_input', 400)
    }
    await verifyCaptcha(body.captcha, origin, action)
    const account = action === 'forgot-username' ? '' : username
    await limitMail(ip, email, account)
    EdgeRuntime.waitUntil(sendAccountEmail(action, account, email)
      .catch(() => console.error('MamboOJ account email failed')))
    return accepted
  }

  if (action === 'activation-link-status') {
    if (!tokenPattern.test(token)) return { available: false }
    await throttle('activation_check_ip', ip || 'unknown', 60, 30)
    const available = await rpc<boolean>('mambo_activation_link_available', { p_digest: await digest(token) })
    return { available }
  }

  if (action !== 'activate' && action !== 'reset') throw new AccountError('invalid_input', 400)
  if (!(action === 'activate' ? tokenPattern : recoveryTokenPattern).test(token)) throw new AccountError('invalid_link', 400)
  validateNewPassword(password)
  await throttle('finish_ip', ip || 'unknown', 300, 20)
  await throttle('finish_global', '*', 300, 150)
  await throttle('finish_token', token, 300, 8)
  if (action === 'activate') return activate(token, password)

  const client = publicAuth()
  const { error: tokenError, data } = await client.auth.verifyOtp({ token_hash: token, type: 'recovery' })
  if (tokenError || !data.session) throw new AccountError('invalid_link', 400)
  const { error: updateError } = await client.auth.updateUser({ password })
  if (!updateError) await client.auth.signOut({ scope: 'local' })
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
    const trustedIp = request.headers.get('cf-connecting-ip')?.trim()
    const submitIp = fields.action === 'submit' ? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() : ''
    const ip = trustedIp || submitIp || ''
    return json(await handle(fields, origin, request.headers.get('Authorization'), ip))
  } catch (error) {
    if (error instanceof AccountError) return json({ error: error.code }, error.status)
    console.error('MamboOJ account processing failed', error instanceof Error ? error.name : 'unknown')
    return json({ error: 'unavailable' }, 503)
  }
})
